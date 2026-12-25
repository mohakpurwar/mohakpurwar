#!/usr/bin/env bash
# Downloads the Geist fonts (OFL) the build scripts trace into outlines.
# They land in tools/.fonts (git-ignored); nothing is installed system-wide.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .fonts
cd .fonts
fetch() { # npm package, folder name
  local tgz
  tgz=$(npm pack --silent "$1")
  rm -rf "$2" && mkdir -p "$2"
  tar -xzf "$tgz" -C "$2"
  rm -f "$tgz"
}
fetch @fontsource/geist-sans@5 geist-sans
fetch @fontsource/geist-mono@5 geist-mono
echo "Fonts ready in tools/.fonts"
