#!/usr/bin/env bash
# Downloads the three OFL fonts the build scripts trace into outlines.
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
fetch @fontsource-variable/archivo@5.3.1 archivo
fetch @fontsource/kalam@5.3.1 kalam
fetch @fontsource/martian-mono@5.3.1 martian-mono
echo "Fonts ready in tools/.fonts"
