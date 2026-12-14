# Screenshots

The gallery captures the actual React interface at 1440 × 1000, using PNG tiles produced by the project's unmodified GLSL shader through Mesa llvmpipe software OpenGL. Tiles were rendered in advance and supplied to the browser for capture because this session could not bind the backend HTTP listener. These are application screenshots, not generated illustrations or hardware performance measurements.

| File | Destination | Palette | Iterations | Zoom |
| --- | --- | --- | --- | --- |
| `screenshots/whole-set.png` | The whole set | Ocean | 512 | 1.5 |
| `screenshots/seahorse-valley.png` | Seahorse Valley | Ember | 1,024 | 11 |
| `screenshots/elephant-valley.png` | Elephant Valley | Iris | 1,024 | 9 |

To refresh the screenshots, run the application with a working backend, select these destinations and palette settings, and wait until the footer finishes reporting tile rendering. Capture the full viewport with controls visible. Software OpenGL is supported with `--allow-software`.
