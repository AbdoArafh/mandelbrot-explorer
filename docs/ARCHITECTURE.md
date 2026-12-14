# Architecture and API

## Rendering flow

1. React tracks viewport center, fractional zoom, iteration budget, and palette.
2. The canvas calculates visible tiles at `ceil(zoom)` and requests tiles closest to the center first, with four concurrent workers.
3. Python validates each request and checks its 512-entry LRU cache of PNGs.
4. A cache miss acquires the renderer lock, binds the EGL context, draws a full-screen triangle into a 256 × 256 RGBA framebuffer, and reads back pixels.
5. Python encodes the pixels as PNG using `struct` and `zlib`; the browser decodes and draws the tile.

The browser retains up to 384 decoded tiles. While zooming, it can draw a cached ancestor until the higher-resolution tile arrives. View changes abort obsolete downloads. GPU access is serialized because requests share one OpenGL context.

## Source map

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | View state, gestures, tile queue/cache, and controls |
| `src/App.css` | Overlay layout and responsive styling |
| `src/index.css` | Global styles and fonts |
| `backend/server.py` | EGL/OpenGL setup, PNG encoding, HTTP routes, static serving |
| `backend/mandelbrot.frag` | Double-precision iteration, interior checks, and coloring |
| `vite.config.ts` | React integration and development API proxy |

## Coordinates

The normalized world spans `[0, 1]` on each axis. A normalized center `(x, y)` maps to `Re = 4x − 2.5` and `Im = 2 − 4y`. At integer zoom `z`, the world has `2^z` tiles per side, each 256 pixels wide. Fractional zoom scales these tiles on the canvas.

The URL fragment is `#x,y,zoom`, with coordinates clamped to `[0, 1]` and zoom clamped to `[0, 38]`. It excludes palette and iteration settings.

## HTTP API

### `GET /api/status`

Returns the OpenGL renderer string, software-renderer detection result, and maximum zoom. Example (renderer varies by host):

```json
{
  "renderer": "llvmpipe (LLVM 21.1.8, 256 bits)",
  "software": true,
  "maxZoom": 38
}
```

### `GET /api/tiles/{iterations}/{palette}/{z}/{x}/{y}.png`

Returns a 256 × 256 RGBA PNG.

| Parameter | Accepted values |
| --- | --- |
| `iterations` | `256`, `512`, `1024`, `2048` |
| `palette` | `0` Ocean, `1` Ember, `2` Iris |
| `z` | Integer from `0` to `38` |
| `x`, `y` | Integers from `0` to `2^z − 1` |

```sh
curl http://127.0.0.1:8000/api/status
curl http://127.0.0.1:8000/api/tiles/512/0/0/0/0.png -o tile.png
```

Valid tiles include `Cache-Control: public, max-age=86400`. A matching tile route with unsupported values returns `400`; rendering failures return `500` while the backend logs details. Other responses use `Cache-Control: no-store`. Unmatched paths fall through to static serving and the frontend fallback rather than a structured API error.

## Limits

This is a Linux EGL implementation. Double precision and a maximum iteration budget of 2,048 limit useful exploration depth. Renderer detection checks known software-renderer names, not comprehensive hardware capability or performance. The bundled HTTP server is intended for local use.
