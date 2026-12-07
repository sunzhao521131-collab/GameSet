#!/usr/bin/env bash
# build-craft-anything-cli.sh — build craft-anything-cli.exe from the cloned source.
#
# The Windows nightly ships the desktop app only; the CLI/MCP server has to be built
# (`cargo install --path apps/craft-anything-cli` in the tool's README). Everything this script
# downloads or writes lives under tools/_toolchain: the Rust toolchain, the cargo home (with its
# registry cache) and the build output. The user PATH and profile are left untouched
# (rustup-init runs with --no-modify-path), so removing that folder removes the toolchain.
#
# Usage: tools/scripts/build-craft-anything-cli.sh        (run from anywhere; takes a while)
#
# Mirrors: crates come from rsproxy.cn (a crates.io mirror) and are checked against the SHA-256
# checksums in Cargo.lock, so a wrong or tampered crate fails the build rather than slipping in.
# rustup-init.exe itself comes from static.rust-lang.org and is checked against its .sha256.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ROOT_WIN="$(cygpath -m "$ROOT")"
TC="$ROOT/tools/_toolchain"
TC_WIN="$ROOT_WIN/tools/_toolchain"
SRC_WIN="$ROOT_WIN/tools/craft-anything"
DL="$ROOT/tools/_downloads/rustup-init"

export RUSTUP_HOME="$TC_WIN/rustup"
export CARGO_HOME="$TC_WIN/cargo"
export CARGO_TARGET_DIR="$TC_WIN/target"
export PATH="$(cygpath -u "$TC_WIN/cargo/bin"):$PATH"
# Leave headroom for the rest of the machine (12 threads, ~22 GB RAM).
export CARGO_BUILD_JOBS=10
# China-friendly mirrors (see the header).
export RUSTUP_DIST_SERVER="https://rsproxy.cn"
export RUSTUP_UPDATE_ROOT="https://rsproxy.cn/rustup"

VS_CMAKE="/c/Program Files/Microsoft Visual Studio/2022/Community/Common7/IDE/CommonExtensions/Microsoft/CMake"
for d in "$VS_CMAKE/CMake/bin" "$VS_CMAKE/Ninja"; do
  [ -d "$d" ] && export PATH="$d:$PATH"
done

step() { printf '\n=== %s ===\n' "$*"; }

mkdir -p "$TC" "$DL"

if [ ! -x "$CARGO_HOME/bin/rustc.exe" ] && [ ! -x "$CARGO_HOME/bin/rustc" ]; then
  step "1/4 download rustup-init.exe (official server)"
  if [ ! -s "$DL/rustup-init.exe" ]; then
    curl -L -sS -m 900 --retry 3 -o "$DL/rustup-init.exe" \
      "https://static.rust-lang.org/rustup/dist/x86_64-pc-windows-msvc/rustup-init.exe" \
      -w "rustup-init.exe: HTTP %{http_code} %{size_download} bytes in %{time_total}s\n"
    curl -L -sS -m 120 --retry 3 -o "$DL/rustup-init.exe.sha256" \
      "https://static.rust-lang.org/rustup/dist/x86_64-pc-windows-msvc/rustup-init.exe.sha256" \
      -w "rustup-init.exe.sha256: HTTP %{http_code} %{size_download} bytes\n"
  fi
  want="$(tr -d ' \r\n' < "$DL/rustup-init.exe.sha256")"
  got="$(sha256sum "$DL/rustup-init.exe" | cut -d' ' -f1)"
  if [ "$want" != "$got" ]; then
    echo "rustup-init.exe checksum mismatch: want $want got $got" >&2
    exit 1
  fi
  echo "rustup-init.exe sha256 ok: $got"

  step "2/4 install a project-local Rust toolchain (stable, msvc, minimal profile)"
  "$DL/rustup-init.exe" -y --no-modify-path --profile minimal \
    --default-host x86_64-pc-windows-msvc \
    --default-toolchain stable-x86_64-pc-windows-msvc
else
  step "1-2/4 toolchain already present"
fi

step "toolchain"
rustc --version
cargo --version
cmake --version | head -1 || echo "cmake not on PATH (aws-lc-sys needs it)"

step "3/4 cargo mirror settings (project-local cargo home only)"
cat > "$TC/cargo/config.toml" <<'TOML'
[source.crates-io]
replace-with = "rsproxy-sparse"

[source.rsproxy-sparse]
registry = "sparse+https://rsproxy.cn/index/"

[net]
# The workspace pins storytold/craft-libs at a git rev; fetch it with the system git.
git-fetch-with-cli = true
TOML
cat "$TC/cargo/config.toml"

step "4/4 build craft-anything-cli (release, locked)"
cargo build --release --locked -p craft-anything-cli --manifest-path "$SRC_WIN/Cargo.toml"

mkdir -p "$ROOT/tools/craft-anything-cli"
cp "$TC/target/release/craft-anything-cli.exe" "$ROOT/tools/craft-anything-cli/craft-anything-cli.exe"
step "done"
"$ROOT/tools/craft-anything-cli/craft-anything-cli.exe" --version
ls -la "$ROOT/tools/craft-anything-cli/"
