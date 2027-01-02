#!/usr/bin/env bash
# Also shipped as vessel-update. The release key must be provisioned independently.
set -euo pipefail
umask 077
fail() { printf 'vessel: %s\n' "$1" >&2; exit 1; }
version=${VESSEL_VERSION:-latest}
dir=${VESSEL_INSTALL_DIR:-"$HOME/.local/bin"}
dry=${VESSEL_DRY_RUN:-0}
background=0
setup=1
agents=''
mode=local
channel=${VESSEL_CHANNEL:-stable}
while (($#)); do
  case $1 in
    --version) version=${2:?}; shift 2 ;;
    --install-dir) dir=${2:?}; shift 2 ;;
    --dry-run) dry=1; shift ;;
    --background) background=1; setup=0; shift ;;
    --update) setup=0; shift ;;
    --agents) agents=${2:?}; shift 2 ;;
    --mode) mode=${2:?}; shift 2 ;;
    --help|-h)
      echo 'Usage: bootstrap-cli.sh [--dry-run] [--version vX.Y.Z] [--install-dir DIR] [--agents NAME,...] [--mode local|hosted]'
      echo 'Set VESSEL_RELEASE_KEY to a trusted public PEM file. Dry run verifies all assets.'
      exit 0 ;;
    *) fail 'unknown option' ;;
  esac
done
[[ $channel == stable || $channel == preview ]] || fail 'unknown channel'
[[ $version == latest || $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'invalid release version'
[[ $dir == /* && $dir != / && $dir != *:* && /$dir/ != */../* && $dir != *$'\n'* ]] || fail 'unsafe install path'
key=${VESSEL_RELEASE_KEY:-"$HOME/.config/vessel/release.pem"}
[[ -f $key && ! -L $key ]] || fail 'set VESSEL_RELEASE_KEY to an independently trusted public key'
case $(uname -s) in Linux) os=linux ;; Darwin) os=darwin ;; *) fail 'unsupported OS' ;; esac
case $(uname -m) in x86_64|amd64) arch=amd64 ;; arm64|aarch64) arch=arm64 ;; *) fail 'unsupported architecture' ;; esac
base=https://github.com/xirothedev/vessel/releases
if [[ $version == latest ]]; then base=$base/latest/download; else base=$base/download/$version; fi
if [[ $channel == preview && $version == latest ]]; then base=https://github.com/xirothedev/vessel/releases/download/preview; fi
base=${VESSEL_RELEASE_BASE:-$base}
fetch() {
  case $base in
    https://*) curl -q -fsL --proto '=https' --proto-redir '=https' --max-time 120 "$base/$1" -o "$tmp/$1" || fail 'release download failed' ;;
    file:///*) cp "${base#file://}/$1" "$tmp/$1" 2>/dev/null || fail 'missing local release asset' ;;
    *) fail 'release base must use HTTPS or an absolute file URL' ;;
  esac
}
tmp=$(mktemp -d)
stage=''
changed=()
cleanup() {
  local status=$?
  trap - EXIT INT TERM HUP
  if [[ -n $stage ]]; then
    for dest in "${changed[@]}"; do
      if [[ -f $stage/old-$dest ]]; then
        mv -f "$stage/old-$dest" "$dir/$dest" || fail 'rollback failed; inspect .vessel-update in install directory'
      else
        rm -f "$dir/$dest"
      fi
    done
    rm -rf "$stage"
  fi
  rm -rf "$tmp"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
fetch SHA256SUMS.txt
fetch SHA256SUMS.txt.sig
openssl dgst -sha256 -verify "$key" -signature "$tmp/SHA256SUMS.txt.sig" "$tmp/SHA256SUMS.txt" >/dev/null 2>&1 || fail 'invalid release signature'
release=$(awk 'NR==1 && $1=="#" && NF==2 {print $2}' "$tmp/SHA256SUMS.txt")
[[ $release =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'missing signed version'
[[ $version == latest || $release == "$version" ]] || fail 'release version mismatch'
assets=("vessel-$os-$arch" "vessel-mcp-$os-$arch" vessel-setup.py vessel-remote.py vessel-client.py vessel-update)
names=(vessel.native vessel-mcp.native vessel-setup.py vessel-remote.py vessel-client.py vessel-update)
checksums=()
for asset in "${assets[@]}"; do
  expected=$(awk -v name="$asset" '$2==name && NF==2 {print $1}' "$tmp/SHA256SUMS.txt")
  [[ $expected =~ ^[a-f0-9]{64}$ ]] || fail 'expected one checksum per asset'
  checksums+=("$expected")
done
cat >"$tmp/launcher" <<'SH'
#!/bin/bash
set -eu
exec python3 -I "$(dirname "$0")/vessel-client.py" "${0##*/}" "$@"
SH
matches() {
  [[ -s $1 && -f $1 && ! -L $1 && -r $1 ]] || return 1
  local digest
  digest=$(openssl dgst -sha256 <"$1" | awk '{print $NF}') || return 1
  [[ $digest == "$2" ]]
}
current() {
  local i dest
  [[ ! -e $dir/.vessel-update ]] || return 1
  for i in "${!names[@]}"; do
    dest=$dir/${names[$i]}
    [[ -x $dest ]] && matches "$dest" "${checksums[$i]}" || return 1
  done
  for dest in "$dir/vessel" "$dir/vessel-mcp"; do
    [[ -f $dest && ! -L $dest && -x $dest ]] && cmp -s "$dest" "$tmp/launcher" || return 1
  done
}
# Background checks hold .vessel-check. Recheck after taking the activation
# lock in case a manual install completed while we were downloading.
if [[ $background == 1 && $dry != 1 ]] && current; then exit 0; fi
for i in "${!assets[@]}"; do
  fetch "${assets[$i]}"
  matches "$tmp/${assets[$i]}" "${checksums[$i]}" || fail 'artifact checksum mismatch'
done
if [[ $dry == 1 ]]; then echo verified; exit 0; fi
ancestor=$dir
while [[ -n $ancestor ]]; do
  [[ ! -L $ancestor ]] || fail 'install directory cannot traverse symlinks'
  ancestor=${ancestor%/*}
done
mkdir -p "$dir"
[[ -O $dir && -w $dir ]] || fail 'use a writable user-owned install directory'
[[ ! -L $dir/.vessel-idle && ( ! -e $dir/.vessel-idle || -f $dir/.vessel-idle ) ]] || fail 'invalid idle lock'
exec 9>>"$dir/.vessel-idle"
# The parent shell retains the locked open file description through rollback.
python3 -I - "$background" <<'PY' || fail 'client active; retry after CLI and MCP exit'
import fcntl, sys
try:
    fcntl.flock(9, fcntl.LOCK_EX | (fcntl.LOCK_NB if sys.argv[1] == '0' else 0))
except BlockingIOError:
    sys.exit(1)
PY
if [[ $background == 1 ]] && current; then exit 0; fi
mkdir "$dir/.vessel-update" 2>/dev/null || fail 'update in progress or interrupted; inspect .vessel-update'
stage=$dir/.vessel-update
for i in "${!names[@]}"; do
  dest=${names[$i]}
  [[ ! -L $dir/$dest && ( ! -e $dir/$dest || -f $dir/$dest ) ]] || fail 'invalid install target'
  if [[ -f $dir/$dest ]]; then cp -p "$dir/$dest" "$stage/old-$dest"; fi
  install -m 0755 "$tmp/${assets[$i]}" "$stage/$dest"
done
for dest in vessel vessel-mcp; do
  [[ ! -L $dir/$dest && ( ! -e $dir/$dest || -f $dir/$dest ) ]] || fail 'invalid launcher'
  if [[ -f $dir/$dest ]]; then cp -p "$dir/$dest" "$stage/old-$dest"; fi
  install -m 0755 "$tmp/launcher" "$stage/$dest"
  names+=("$dest")
done
for dest in "${names[@]}"; do
  changed+=("$dest")
  mv -f "$stage/$dest" "$dir/$dest"
done
if [[ $setup == 1 ]]; then
  opts=(setup --non-interactive --json --mode "$mode")
  if [[ -n $agents ]]; then opts+=(--agents "$agents"); fi
  VESSEL_INSTALL_DIR="$dir" "$dir/vessel.native" "${opts[@]}" || fail 'setup failed; inspect selected configs'
  python3 -I - "$dir" <<'PY' || echo 'Add the installation directory to PATH manually.' >&2
import os, shlex, sys
from pathlib import Path
folder = sys.argv[1]
profile = Path.home() / ('.zprofile' if os.getenv('SHELL','').endswith('/zsh') else '.profile')
if profile.is_symlink() or (profile.exists() and not profile.is_file()):
    sys.exit('Unsafe shell profile; add installation directory manually')
line = 'export PATH=' + shlex.quote(folder) + ':"$PATH" # Vessel CLI'
if folder not in os.get_exec_path() and (not profile.exists() or line not in profile.read_text().splitlines()):
    with profile.open('a') as out:
        out.write('\n' + line + '\n')
PY
fi
changed=()
echo installed
