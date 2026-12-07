#!/usr/bin/env bash
# earshot-run.sh — run earshot, the sound-effects renderer that setup-earshot.sh installs, from any directory.
#
# earshot ships no audio files: it picks a design from its catalogue (922 designs; `--sound ID` takes one by name)
# and renders a new take of it. Making a sound loads no model and downloads nothing. Hearing one does (describe,
# match, rank, critique, timeline, sheet, `make --listen`): those need the listen extra
# (tools/scripts/setup-earshot.sh all) and, where this was written, HF_ENDPOINT=https://hf-mirror.com in the
# environment, because huggingface.co did not answer.
#
# Usage:
#   tools/scripts/earshot-run.sh make "a coin pickup" -o coin.ogg                       one sound
#   tools/scripts/earshot-run.sh make --set game -o games/<id>/sounds --format ogg,mp3  a ready-made set: game (22 sounds),
#                                                                                       arcade (16), ui (17), film (17)
#   tools/scripts/earshot-run.sh make --spec sounds.json -o games/<id>/sounds           your own list; see below
#   tools/scripts/earshot-run.sh sounds --search coin                                   find designs (never list all of them)
#   tools/scripts/earshot-run.sh mcp                                                    the MCP server (20 tools)
#
# Write a request in English; earshot reads no other language (German aside).
#
# Sounds that belong together go in ONE call (a set or a spec), never one call each: the call levels them against
# each other and writes a manifest.json next to the files. --sprite sprite also lays them in one file with a map
# howler.js reads. A spec adds to a set or stands alone:
#   {"set": "game", "sounds": [{"name": "eat", "want": "a short crunchy bite", "n": 8}]}
# n takes of anything a game repeats (steps, hits, coins). The jump, land, step, hit, hurt, explosion, splash and
# door of `game` are invented from formulas and sound less real, so name a learned design where that matters
# ("sound": "door/shut", "punch/body", "explosion/near", "person/fall", "step/floorboard").
#
# Formats: wav and flac need nothing else; ogg, webm, m4a and mp3 need ffmpeg on PATH (for the web write
# "webm,mp3"). Loops as ogg, webm, wav or flac: an mp3 loop has a gap at its seam. 48 kHz stereo, --mono for one.
# Read the first line of every answer: the design, its length, `clean` or what the check found. `earshot makes no
# X; Y is only the nearest sound it has` means the file is a stand-in, not the thing.
#
# How to ask, the fields of a spec and what every line means: tools/earshot/docs/MAKE.md and
# tools/earshot/skills/earshot/SKILL.md.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TC="$ROOT/tools/_toolchain/earshot"
EXE="$TC/venv/Scripts/earshot.exe"

[ -x "$EXE" ] || { echo "earshot is not installed: tools/scripts/setup-earshot.sh" >&2; exit 1; }

# The cache root of the tool (models, embeddings, decoded audio) stays in the project, not in ~/.cache/earshot. So
# does the font cache matplotlib builds when it first draws (AppData\Local\matplotlib otherwise).
export EARSHOT_HOME="${EARSHOT_HOME:-$(cygpath -m "$TC/home")}"
export MPLCONFIGDIR="${MPLCONFIGDIR:-$EARSHOT_HOME/matplotlib}"

exec "$EXE" "$@"
