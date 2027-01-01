#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "$(id -u)" -eq 0 ]]; then
  echo "Run as the non-root Codespaces user." >&2
  exit 1
fi
root=/workspaces/.vg-perchance-poc
mkdir -p "$root/profile" "$root/link"
chmod 700 "$root" "$root/profile" "$root/link"
printf 'Select this dedicated directory in Perchance Choose folder: %s\n' "$root/link"
exec google-chrome --user-data-dir="$root/profile" --no-first-run 'https://perchance.org/virtual-girlfriend-remote-test#edit'
