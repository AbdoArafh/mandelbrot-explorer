# Setup and deployment

## Requirements

- Linux with Python 3.10 or newer.
- Bun 1.4.5 or newer; CI uses 1.4.5 and the committed `bun.lock`.
- System `libEGL.so.1` and `libGL.so.1` libraries, surfaceless EGL support, and desktop OpenGL 4.0 with double-precision GLSL.
- Working GPU drivers and permission to access the graphics device for hardware rendering.

There is no Python virtual environment or pip installation step. The backend loads graphics libraries through `ctypes` and implements PNG encoding and HTTP serving with the standard library.

## Development

Run `bun install --frozen-lockfile`, then start `python3 backend/server.py` and `bun run dev` in separate terminals. Vite proxies `/api` to `127.0.0.1:8000`.

| Backend flag | Default | Purpose |
| --- | --- | --- |
| `--port` | `8000` | HTTP port; changing it also requires updating the Vite proxy |
| `--allow-software` | Off | Permit recognized software renderers for development |

## Troubleshooting

### Missing EGL/GL library or EGL initialization failure

Install your distribution's EGL/OpenGL runtime libraries and the appropriate GPU driver. Packages vary by distribution and GPU vendor. Headless rendering needs surfaceless EGL support; installing Python packages will not supply it.

### Software renderer rejected

The backend rejects renderer names containing `llvmpipe`, `softpipe`, `software`, or `swrast` by default. Check driver setup and device access, or explicitly use `--allow-software` for development. The footer reports the selected renderer.

### Cannot activate OpenGL 4 context / shader compilation fails

Desktop OpenGL 4.0 and double-precision shaders are required. OpenGL ES or WebGL support alone is insufficient. Inspect the backend error and verify driver capabilities.

### Renderer offline or tile requests fail

Start the backend, check its terminal output, and confirm that `http://127.0.0.1:8000/api/status` returns JSON. In development, the Vite proxy must target the same port. Solid regions near the boundary can also indicate that the iteration budget is too low; try 2,048 iterations.

### Share view cannot copy

Clipboard access depends on browser permissions and a secure context (localhost is generally allowed). Copy the address bar manually. The URL stores the viewport, but not palette or iteration settings.

### Fonts unavailable offline

The interface requests DM Sans and Instrument Serif from Google Fonts. Without internet access it uses system sans-serif and Georgia fallbacks; fractal rendering remains local.

## Deployment

Build with `bun run build`, then run the Python server. It serves `dist/` and the tile API from `127.0.0.1:8000`. `bun run preview` previews only the frontend and has no configured API proxy.

Publishing the GitHub repository shares the source and screenshots. It does not deploy a running renderer. GitHub Pages and other static hosts cannot execute this backend.

For an internet-facing installation, use a compatible Linux host with graphics access and a production reverse proxy in front of the loopback listener. TLS, authentication, rate limiting, process supervision, and resource limits are deployment responsibilities. The bundled standard-library HTTP server has no authentication or rate limits; its serialized GPU work and in-memory caches are designed for local exploration.
