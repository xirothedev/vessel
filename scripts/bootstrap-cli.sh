#!/usr/bin/env bash
# Also shipped as vessel-update. The release key must be provisioned independently.
set -euo pipefail
umask 077
fail() { printf 'vessel: %s\n' "$1" >&2; exit 1; }
version=${VESSEL_VERSION:-latest}
dir=${VESSEL_INSTALL_DIR:-"$HOME/.local/bin"}
dry=${VESSEL_DRY_RUN:-0}
while (($#)); do
  case $1 in
    --version) version=${2:?}; shift 2 ;;
    --install-dir) dir=${2:?}; shift 2 ;;
    --dry-run) dry=1; shift ;;
    --background)
      [[ ${VESSEL_AUTO_UPDATE:-0} == 1 ]] || fail 'automatic updates disabled'
      nohup /bin/bash "$0" </dev/null >/dev/null 2>&1 &
      exit 0 ;;
    --help|-h)
      echo 'Usage: bootstrap-cli.sh [--dry-run] [--version vX.Y.Z] [--install-dir DIR]'
      echo 'Set VESSEL_RELEASE_KEY to a trusted public PEM file. Dry run verifies all assets.'
      exit 0 ;;
    *) fail 'unknown option' ;;
  esac
done
[[ $version == latest || $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'invalid release version'
[[ $dir == /* && $dir != / && /$dir/ != */../* && $dir != *$'\n'* ]] || fail 'unsafe install path'
key=${VESSEL_RELEASE_KEY:-"$HOME/.config/vessel/release.pem"}
[[ -f $key && ! -L $key ]] || fail 'set VESSEL_RELEASE_KEY to an independently trusted public key'
case $(uname -s) in Linux) os=linux ;; Darwin) os=darwin ;; *) fail 'unsupported OS' ;; esac
case $(uname -m) in x86_64|amd64) arch=amd64 ;; arm64|aarch64) arch=arm64 ;; *) fail 'unsupported architecture' ;; esac
base=https://github.com/xirothedev/vessel/releases
if [[ $version == latest ]]; then base=$base/latest/download; else base=$base/download/$version; fi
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
assets=("vessel-$os-$arch" "vessel-mcp-$os-$arch" vessel-setup.py vessel-remote.py vessel-update)
names=(vessel vessel-mcp vessel-setup.py vessel-remote.py vessel-update)
for asset in "${assets[@]}"; do
  expected=$(awk -v name="$asset" '$2==name && NF==2 {print $1}' "$tmp/SHA256SUMS.txt")
  [[ $expected =~ ^[a-f0-9]{64}$ ]] || fail 'expected one checksum per asset'
  fetch "$asset"
  actual=$(openssl dgst -sha256 <"$tmp/$asset" | awk '{print $NF}')
  [[ -s $tmp/$asset && $expected == "$actual" ]] || fail 'artifact checksum mismatch'
done
if [[ $dry == 1 ]]; then echo verified; exit 0; fi
ancestor=$dir
while [[ -n $ancestor ]]; do
  [[ ! -L $ancestor ]] || fail 'install directory cannot traverse symlinks'
  ancestor=${ancestor%/*}
done
mkdir -p "$dir"
[[ -O $dir && -w $dir ]] || fail 'use a writable user-owned install directory'
mkdir "$dir/.vessel-update" 2>/dev/null || fail 'update in progress or interrupted; inspect .vessel-update'
stage=$dir/.vessel-update
for i in "${!names[@]}"; do
  dest=${names[$i]}
  [[ ! -L $dir/$dest && ( ! -e $dir/$dest || -f $dir/$dest ) ]] || fail 'invalid install target'
  if [[ -f $dir/$dest ]]; then cp -p "$dir/$dest" "$stage/old-$dest"; fi
  install -m 0755 "$tmp/${assets[$i]}" "$stage/$dest"
done
for dest in "${names[@]}"; do
  changed+=("$dest")
  mv -f "$stage/$dest" "$dir/$dest"
done
changed=()
echo installed
echo 'Add the installation directory to PATH and run vessel setup.' >&2
