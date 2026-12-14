# Publishing the repository

Repository name: `mandelbrot-explorer`

Description: Interactive Mandelbrot explorer with double-precision GPU rendering, tiled navigation, and three color palettes.

The repository is prepared for public publication under `AbdoArafh/mandelbrot-explorer`. This preparation session could not create the remote: GitHub CLI network access was denied by the environment's automatic approval policy, and the local `.git` directory was mounted read-only.

From a normal terminal with Git, GitHub CLI, Bun, and Python available, run:

```sh
gh auth status
# If authentication needs repair:
# gh auth login --hostname github.com
bash scripts/publish.sh
```

The script verifies the selected GitHub account, runs the project checks, initializes Git, stages an explicit list of project files, creates the initial commit, and uses `gh repo create --public --source . --remote origin --push`. It then adds repository topics and prints the resulting visibility and URL.

It stops if an existing origin, commit history, staged changes, or a parent repository could cause unrelated content to be published. It does not overwrite or delete an existing GitHub repository. Review `scripts/publish.sh` before running it; the command publishes the source and documentation publicly and does not deploy the app.
