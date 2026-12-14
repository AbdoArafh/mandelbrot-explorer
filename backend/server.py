"""Mandelbrot tile server using a headless EGL/OpenGL context."""
import argparse
import ctypes as C
import ctypes.util
import json
import math
import re
import struct
import threading
import zlib
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

SIZE = 256
MAX_ZOOM = 38


class Renderer:
    def __init__(self, allow_software=False):
        self.egl = C.CDLL(ctypes.util.find_library('EGL') or 'libEGL.so.1')
        self.gl = C.CDLL(ctypes.util.find_library('GL') or 'libGL.so.1')
        def egl(name, result, args):
            fn = getattr(self.egl, name)
            fn.restype, fn.argtypes = result, args
            return fn
        pointer = C.c_void_p
        integer = C.c_int
        egl('eglGetProcAddress', pointer, [C.c_char_p])
        address = self.egl.eglGetProcAddress(b'eglGetPlatformDisplayEXT')
        if not address:
            raise RuntimeError('EGL surfaceless display support is required')
        platform = C.CFUNCTYPE(pointer, C.c_uint, pointer, C.POINTER(integer))(address)
        self.display = platform(0x31DD, None, None)
        initialize = egl('eglInitialize', integer, [pointer, C.POINTER(integer), C.POINTER(integer)])
        major, minor = integer(), integer()
        if not initialize(self.display, C.byref(major), C.byref(minor)):
            raise RuntimeError('Cannot initialize EGL. Check GPU drivers and device access.')
        egl('eglBindAPI', integer, [C.c_uint])(0x30A2)
        attrs = (integer * 11)(0x3033, 1, 0x3040, 8, 0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3038)
        config, count = pointer(), integer()
        choose = egl('eglChooseConfig', integer, [pointer, C.POINTER(integer), C.POINTER(pointer), integer, C.POINTER(integer)])
        if not choose(self.display, attrs, C.byref(config), 1, C.byref(count)) or not count.value:
            raise RuntimeError('No OpenGL EGL configuration available')
        context_attrs = (integer * 5)(0x3098, 4, 0x30FB, 0, 0x3038)
        self.context = egl('eglCreateContext', pointer, [pointer, pointer, pointer, C.POINTER(integer)])(self.display, config, None, context_attrs)
        self.make_current = egl('eglMakeCurrent', integer, [pointer, pointer, pointer, pointer])
        self.bind()
        self.fn('glGetString', C.c_char_p, [C.c_uint])
        self.name = self.gl.glGetString(0x1F01).decode()
        self.software = any(word in self.name.lower() for word in ('llvmpipe', 'softpipe', 'software', 'swrast'))
        if self.software and not allow_software:
            raise RuntimeError(f'Found software renderer {self.name}. Run on a GPU-enabled host, or pass --allow-software for development.')
        self.fn('glCreateShader', C.c_uint, [C.c_uint])
        self.fn('glShaderSource', None, [C.c_uint, integer, C.POINTER(C.c_char_p), pointer])
        self.fn('glCompileShader', None, [C.c_uint])
        self.fn('glGetShaderiv', None, [C.c_uint, C.c_uint, C.POINTER(integer)])
        self.fn('glGetShaderInfoLog', None, [C.c_uint, integer, pointer, pointer])
        self.fn('glCreateProgram', C.c_uint, [])
        self.fn('glAttachShader', None, [C.c_uint, C.c_uint])
        self.fn('glLinkProgram', None, [C.c_uint])
        self.fn('glGetProgramiv', None, [C.c_uint, C.c_uint, C.POINTER(integer)])
        self.fn('glGetProgramInfoLog', None, [C.c_uint, integer, pointer, pointer])
        vertex = '#version 400\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}'
        fragment = (Path(__file__).parent / 'mandelbrot.frag').read_text()
        self.program = self.gl.glCreateProgram()
        for kind, source in ((0x8B31, vertex), (0x8B30, fragment)):
            shader = self.gl.glCreateShader(kind)
            encoded = C.c_char_p(source.encode())
            self.gl.glShaderSource(shader, 1, C.byref(encoded), None)
            self.gl.glCompileShader(shader)
            okay = integer()
            self.gl.glGetShaderiv(shader, 0x8B81, C.byref(okay))
            if not okay.value:
                log = C.create_string_buffer(8192)
                self.gl.glGetShaderInfoLog(shader, len(log), None, log)
                raise RuntimeError(log.value.decode())
            self.gl.glAttachShader(self.program, shader)
        self.gl.glLinkProgram(self.program)
        okay = integer()
        self.gl.glGetProgramiv(self.program, 0x8B82, C.byref(okay))
        if not okay.value:
            log = C.create_string_buffer(8192)
            self.gl.glGetProgramInfoLog(self.program, len(log), None, log)
            raise RuntimeError(log.value.decode())
        for name, result, args in [
            ('glUseProgram', None, [C.c_uint]), ('glGenVertexArrays', None, [integer, pointer]),
            ('glBindVertexArray', None, [C.c_uint]), ('glGenFramebuffers', None, [integer, pointer]),
            ('glBindFramebuffer', None, [C.c_uint, C.c_uint]), ('glGenRenderbuffers', None, [integer, pointer]),
            ('glBindRenderbuffer', None, [C.c_uint, C.c_uint]), ('glRenderbufferStorage', None, [C.c_uint, C.c_uint, integer, integer]),
            ('glFramebufferRenderbuffer', None, [C.c_uint]*4), ('glCheckFramebufferStatus', C.c_uint, [C.c_uint]),
            ('glViewport', None, [integer]*4), ('glGetUniformLocation', integer, [C.c_uint, C.c_char_p]),
            ('glUniform2d', None, [integer, C.c_double, C.c_double]), ('glUniform1d', None, [integer, C.c_double]),
            ('glUniform1i', None, [integer, integer]), ('glDrawArrays', None, [C.c_uint, integer, integer]),
            ('glReadPixels', None, [integer]*4+[C.c_uint, C.c_uint, pointer]),
        ]:
            self.fn(name, result, args)
        vao, framebuffer, buffer = C.c_uint(), C.c_uint(), C.c_uint()
        self.gl.glGenVertexArrays(1, C.byref(vao))
        self.gl.glBindVertexArray(vao)
        self.gl.glGenFramebuffers(1, C.byref(framebuffer))
        self.gl.glBindFramebuffer(0x8D40, framebuffer)
        self.gl.glGenRenderbuffers(1, C.byref(buffer))
        self.gl.glBindRenderbuffer(0x8D41, buffer)
        self.gl.glRenderbufferStorage(0x8D41, 0x8058, SIZE, SIZE)
        self.gl.glFramebufferRenderbuffer(0x8D40, 0x8CE0, 0x8D41, buffer)
        if self.gl.glCheckFramebufferStatus(0x8D40) != 0x8CD5:
            raise RuntimeError('Tile framebuffer incomplete')
        self.gl.glUseProgram(self.program)
        self.gl.glViewport(0, 0, SIZE, SIZE)
        self.uniforms = {key: self.gl.glGetUniformLocation(self.program, key.encode()) for key in ('origin', 'span', 'iterations', 'palette')}
        self.lock = threading.Lock()
        self.cache = OrderedDict()
        self.release()

    def fn(self, name, result, args):
        fn = getattr(self.gl, name)
        fn.restype, fn.argtypes = result, args

    def bind(self):
        if not self.make_current(self.display, None, None, self.context):
            raise RuntimeError('Cannot activate OpenGL 4 context')

    def release(self):
        self.make_current(self.display, None, None, None)

    def tile(self, z, x, y, iterations, palette):
        key = (z, x, y, iterations, palette)
        with self.lock:
            if key in self.cache:
                self.cache.move_to_end(key)
                return self.cache[key]
            self.bind()
            try:
                span = math.ldexp(4.0, -z)
                self.gl.glUniform2d(self.uniforms['origin'], -2.5 + x * span, 2.0 - y * span)
                self.gl.glUniform1d(self.uniforms['span'], span)
                self.gl.glUniform1i(self.uniforms['iterations'], iterations)
                self.gl.glUniform1i(self.uniforms['palette'], palette)
                self.gl.glDrawArrays(4, 0, 3)
                pixels = C.create_string_buffer(SIZE * SIZE * 4)
                self.gl.glReadPixels(0, 0, SIZE, SIZE, 0x1908, 0x1401, pixels)
                raw = pixels.raw
            finally:
                self.release()
            def chunk(kind, data):
                return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
            # Shader maps the first readback row to the tile's top edge.
            rows = b''.join(b'\0' + raw[i:i + SIZE * 4] for i in range(0, len(raw), SIZE * 4))
            png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 3)) + chunk(b'IEND', b'')
            self.cache[key] = png
            while len(self.cache) > 512:
                self.cache.popitem(last=False)
            return png


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--allow-software', action='store_true')
    args = parser.parse_args()
    renderer = Renderer(args.allow_software)
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            path = urlsplit(self.path).path
            if path == '/api/status':
                return self.respond(200, json.dumps({'renderer': renderer.name, 'software': renderer.software, 'maxZoom': MAX_ZOOM}).encode(), 'application/json')
            match = re.fullmatch(r'/api/tiles/(\d+)/(\d+)/(\d+)/(\d+)/(\d+)\.png', path)
            if match:
                iterations, palette, z, x, y = map(int, match.groups())
                if not (0 <= z <= MAX_ZOOM and 0 <= x < 2**z and 0 <= y < 2**z and iterations in (256, 512, 1024, 2048) and palette in (0, 1, 2)):
                    return self.respond(400, b'Invalid tile parameters', 'text/plain')
                try:
                    return self.respond(200, renderer.tile(z, x, y, iterations, palette), 'image/png', True)
                except Exception as error:
                    print(f'Tile failed: {error}', flush=True)
                    return self.respond(500, b'Tile rendering failed', 'text/plain')
            root = (Path(__file__).parent.parent / 'dist').resolve()
            target = (root / path.lstrip('/')).resolve()
            if not target.is_relative_to(root):
                return self.respond(403, b'Forbidden', 'text/plain')
            if not target.is_file():
                target = root / 'index.html'
            if target.is_file():
                import mimetypes
                return self.respond(200, target.read_bytes(), mimetypes.guess_type(target)[0] or 'application/octet-stream')
            self.respond(404, b'Run bun run dev or build the frontend.', 'text/plain')

        def respond(self, status, body, content_type, cache=False):
            self.send_response(status)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'public, max-age=86400' if cache else 'no-store')
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass
    print(f'Renderer: {renderer.name}\nListening on http://127.0.0.1:{args.port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', args.port), Handler).serve_forever()


if __name__ == '__main__':
    main()
