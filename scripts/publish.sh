#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
repository='AbdoArafh/mandelbrot-explorer'
description='Interactive Mandelbrot explorer with double-precision GPU rendering, tiled navigation, and three color palettes.'

command -v gh >/dev/null || { echo 'Install GitHub CLI first.' >&2; exit 1; }
gh auth status
if [[ "$(gh api user --jq .login)" != 'AbdoArafh' ]]; then
  echo 'Select the AbdoArafh GitHub account before publishing.' >&2
  exit 1
fi

# Refuse to publish a parent repository or replace an existing remote.
if git rev-parse --show-toplevel >/dev/null 2>&1; then
  if [[ "$(git rev-parse --show-toplevel)" != "$(pwd -P)" ]]; then
    echo 'This folder belongs to a parent Git repository; stopping.' >&2
    exit 1
  fi
  if git remote get-url origin >/dev/null 2>&1; then
    echo 'An origin remote already exists; inspect it before publishing.' >&2
    exit 1
  fi
  if ! git diff --cached --quiet; then
    echo 'Existing staged changes found; review them before publishing.' >&2
    exit 1
  fi
  if git rev-parse --verify HEAD >/dev/null 2>&1; then
    echo 'Existing commit history found; review it before public publication.' >&2
    exit 1
  fi
fi

bun install --frozen-lockfile
bun run lint
bun run build
python3 -m py_compile backend/server.py

git init -b main
# Stage only the reviewed project files.
git add -- .github .gitignore .oxlintrc.json README.md LICENSE CONTRIBUTING.md \
  backend/server.py backend/mandelbrot.frag docs scripts/publish.sh \
  bun.lock package.json index.html src tsconfig.json tsconfig.app.json \
  tsconfig.node.json vite.config.ts
git commit -m 'Publish Mandelbrot Explorer with documentation and screenshots'
gh repo create "$repository" --public --description "$description" --source . --remote origin --push
gh repo edit "$repository" --add-topic mandelbrot --add-topic fractals \
  --add-topic opengl --add-topic python --add-topic react --add-topic typescript

gh repo view "$repository" --json url,isPrivate,description
