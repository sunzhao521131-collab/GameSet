#!/usr/bin/env bash
# setup-earshot.sh — install earshot, a tool that renders game sound effects from code, from the cloned source.
#
# earshot (tools/earshot) ships no audio files: its catalogue of 922 designs is numbers learned from public-domain
# recordings, and a sound exists only once it is rendered (tools/scripts/earshot-run.sh does that). The tool declares
# Python 3.10-3.12 and its CI tests on 3.12; the system Python is 3.14, so this script installs a project-local
# CPython 3.12 with uv. Everything it downloads or writes lives under tools/_toolchain/earshot: the interpreter,
# the venv and uv's wheel cache. The user PATH and profile are left untouched, so removing that folder removes the
# tool.
#
# Usage: tools/scripts/setup-earshot.sh                       (run from anywhere)
#        tools/scripts/setup-earshot.sh all                 everything, the models included
#
# The argument lists the extras to install (pyproject.toml). The default is mcp (the MCP server), measure (loudness,
# peaks and envelope of a file: `earshot measure`) and images (the pictures of `earshot gallery` and `earshot
# sheet`). Making sounds needs no extra. listen adds torch and two listening models (about 1.1 GB, downloaded by the
# first command that uses them) for describe, match, rank, critique, timeline, sheet and `make --listen`; sheet is
# built on the models, so images alone does not make it work. huggingface.co did not answer from this network but
# hf-mirror.com did, so a command that uses the models needs HF_ENDPOINT=https://hf-mirror.com in its environment.
#
# Mirrors: wheels come from pypi.tuna.tsinghua.edu.cn (when this was written a 12 MB wheel took 2 s there and had
# not finished in 3 min from files.pythonhosted.org); the Python build comes from GitHub releases.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ROOT_WIN="$(cygpath -m "$ROOT")"
TC="$ROOT/tools/_toolchain/earshot"
TC_WIN="$ROOT_WIN/tools/_toolchain/earshot"
SRC_WIN="$ROOT_WIN/tools/earshot"
VENV_WIN="$TC_WIN/venv"
PY=3.12                              # the newest Python earshot tests on (.github/workflows/fast-tests.yml)
EXTRAS="${1:-mcp,measure,images}"

# Everything stays inside the project: uv's managed Pythons, its cache and the venv.
export UV_PYTHON_INSTALL_DIR="$TC_WIN/python"
export UV_CACHE_DIR="$TC_WIN/uv-cache"
export UV_DEFAULT_INDEX="https://pypi.tuna.tsinghua.edu.cn/simple"

step() { printf '\n=== %s ===\n' "$*"; }
die() { echo "setup-earshot: $*" >&2; exit 1; }

command -v uv >/dev/null || die "uv is not on PATH (https://docs.astral.sh/uv/)"
[ -f "$SRC_WIN/pyproject.toml" ] || die "tools/earshot is missing; clone it first:
  git clone https://github.com/Leonxlnx/earshot tools/earshot"

cd "$ROOT"

step "1/3 CPython $PY, project-local"
uv python install "$PY"
PYEXE="$(uv python find "$PY")"
echo "$PYEXE"

step "2/3 venv in tools/_toolchain/earshot/venv"
if [ ! -x "$TC/venv/Scripts/python.exe" ]; then
  uv venv --python "$PYEXE" "$VENV_WIN"
fi
"$TC/venv/Scripts/python.exe" --version

step "3/3 earshot[$EXTRAS] from tools/earshot ($(git -C "$ROOT/tools/earshot" describe --tags --always))"
uv pip install --python "$VENV_WIN/Scripts/python.exe" "$SRC_WIN[$EXTRAS]"
# Building a source tree writes build/ and earshot.egg-info/ into it. Both are git-ignored upstream, so this removes
# only what is ignored and tools/earshot stays the untouched checkout to read and to update with git pull.
git -C "$ROOT/tools/earshot" clean -fdXq -- build earshot.egg-info

step "check: one sound (the first one is slow: numba compiles the synthesis loops once and keeps them)"
"$ROOT/tools/scripts/earshot-run.sh" --version
mkdir -p "$TC/smoke"
"$ROOT/tools/scripts/earshot-run.sh" make "a coin pickup" -o "$TC_WIN/smoke/coin.wav"
ls -la "$TC/smoke"
command -v ffmpeg >/dev/null || echo "ffmpeg is not on PATH: wav and flac work, ogg, webm, m4a and mp3 do not"
