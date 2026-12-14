# Contributing

Issues and pull requests are welcome. For bugs, include your Linux distribution, Python and Bun versions, the renderer reported by `/api/status`, reproduction steps, and relevant backend or browser errors. For visual problems, include a screenshot and the viewport URL, palette, and iteration setting.

Follow the [setup guide](docs/SETUP.md), keep changes focused, and run:

```sh
bun install --frozen-lockfile
bun run lint
bun run build
python3 -m py_compile backend/server.py
```

For renderer or interaction changes, check destination jumps, drag and wheel navigation, keyboard controls, all palettes, and detail settings with the backend running. CI checks compilation and linting; it does not validate rendered output. Mention the renderer used in your pull request.

Keep credentials, local environment files, build output, and browser debugging artifacts out of commits. Contributions are covered by the project's [MIT license](LICENSE).
