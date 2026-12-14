# Mandelbrot Explorer

Explore the Mandelbrot set with double-precision GPU rendering, tiled navigation, and three color palettes.

![Mandelbrot Explorer showing the whole set in the Ocean palette](docs/screenshots/whole-set.png)

A React and TypeScript canvas viewer backed by a headless Python EGL/OpenGL renderer. Pan across the complex plane, jump into famous regions, and follow the boundary down to zoom level 38. The backend uses Python's standard library and installed system graphics libraries—no pip dependencies.

## Features

- **Double-precision GLSL** renders 256 × 256 PNG tiles with smooth escape-time coloring.
- **Map-style navigation** supports dragging, wheel zoom, pinch gestures, double-click, and keyboard controls.
- **Four destinations**: the whole set, Seahorse Valley, Elephant Valley, and Satellite Island.
- **Three palettes**: Ocean, Ember, and Iris; detail from 256 to 2,048 iterations.
- **Responsive tile loading** uses four concurrent requests, cancellation, cached ancestor previews, and bounded browser/server caches.
- **Shareable viewports** store the center and zoom in the URL fragment.

## Screenshots

| Seahorse Valley · Ember | Elephant Valley · Iris |
| --- | --- |
| ![Seahorse Valley in the Ember palette](docs/screenshots/seahorse-valley.png) | ![Elephant Valley in the Iris palette](docs/screenshots/elephant-valley.png) |

Screenshots show the actual application and GLSL-rendered tiles using Mesa software OpenGL. See [screenshot notes](docs/SCREENSHOTS.md).

## Quick start

Requirements: Linux, Python 3.10+, Bun 1.4.5+, and GPU drivers providing surfaceless EGL and desktop OpenGL 4.0 with double-precision shaders. The backend needs access to the GPU device. macOS, Windows, and WebGL backends are not implemented.

```sh
git clone https://github.com/AbdoArafh/mandelbrot-explorer.git
cd mandelbrot-explorer
bun install --frozen-lockfile
python3 backend/server.py
```

In a second terminal:

```sh
bun run dev
```

Open the URL printed by Vite, normally **http://localhost:5173**. Vite forwards `/api` to the backend on port 8000.

The backend reports the actual renderer at startup and rejects recognized software renderers by default. For development without a GPU:

```sh
python3 backend/server.py --allow-software
```

Software rendering still requires working EGL/OpenGL system libraries and can be slower. See [setup and troubleshooting](docs/SETUP.md).

## Controls

| Action | Control |
| --- | --- |
| Pan | Drag, or focus the canvas and use arrow keys |
| Zoom toward a point | Scroll, pinch, or double-click |
| Zoom at the center | + / − buttons, or + / − keys with the canvas focused |
| Reset | Home button or Mandelbrot brand |
| Jump to a region | Destination selector |
| Change detail or colors | Detail selector or palette buttons |
| Copy the viewport URL | Share view |

Shared URLs contain the center and zoom; palette and iteration settings are not included.

## Build and serve

```sh
bun run build
python3 backend/server.py
```

Open **http://127.0.0.1:8000**. The Python server serves both `dist/` and the tile API. A frontend-only static host such as GitHub Pages cannot run the renderer. The server binds to loopback and is intended for local use; see [deployment notes](docs/SETUP.md#deployment).

## Development

```sh
bun run lint
bun run build
python3 -m py_compile backend/server.py
```

CI runs these checks. It does not exercise GPU rendering. For graphics changes, also run the application and check tile loading, navigation, destinations, and palettes on a compatible renderer.

- [Setup and troubleshooting](docs/SETUP.md)
- [Architecture and HTTP API](docs/ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md)
- [Publishing the repository](docs/PUBLISHING.md)

Zoom is capped at level 38 because coordinates use double precision. A 2,048-iteration limit means some deep regions can appear solid even when they contain finer detail.

## License

[MIT](LICENSE)
