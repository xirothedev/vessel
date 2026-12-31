#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
repo=$(cd "$(dirname "$0")/.." && pwd)
export HOME="$root/home" VESSEL_INSTALL_DIR="$root/bin" VESSEL_RELEASE_KEY="$root/fixture.pem"
export VESSEL_RELEASE_BASE="file://$root/release" VESSEL_VERSION=v1.2.3
unset XDG_CONFIG_HOME VESSEL_AUTO_UPDATE VESSEL_DRY_RUN
mkdir -p "$root/release" "$HOME/.codex" "$HOME/.cursor"
cd "$root/release"
case $(uname -m) in x86_64) arch=amd64 ;; *) arch=arm64 ;; esac
platform=$(uname -s | tr '[:upper:]' '[:lower:]')-$arch
cp "${1:?absolute path to CLI}" "vessel-$platform"
cp "$repo"/apps/cli/vessel-*.py .
cp "$repo/scripts/bootstrap-cli.sh" vessel-update
printf '#!/bin/sh\nexit 0\n' >"vessel-mcp-$platform"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$root/key" 2>/dev/null
openssl pkey -in "$root/key" -pubout -out "$VESSEL_RELEASE_KEY"
sign() {
  openssl dgst -sha256 -sign "$root/key" -out SHA256SUMS.txt.sig SHA256SUMS.txt
}
manifest() {
  { echo '# v1.2.3'; shasum -a 256 vessel-*; } >SHA256SUMS.txt
  sign
}
reject() {
  local expected=$1 status=0
  shift
  "$@" >"$root/failure" 2>&1 || status=$?
  [[ $status == "$expected" ]]
}
manifest
bash vessel-update --dry-run | grep -q verified
[[ ! -e $VESSEL_INSTALL_DIR ]]
reject 1 bash vessel-update --version v1.2.4
mv SHA256SUMS.txt.sig "$root/sig"
reject 1 bash vessel-update
mv "$root/sig" SHA256SUMS.txt.sig
printf 'bad signature' >>SHA256SUMS.txt
reject 1 bash vessel-update
grep '  vessel-' SHA256SUMS.txt | grep -v 'vessel-mcp-' >"$root/partial"
{ echo '# v1.2.3'; cat "$root/partial"; } >SHA256SUMS.txt
sign
reject 1 bash vessel-update
manifest
bash vessel-update
v=$VESSEL_INSTALL_DIR/vessel
"$v" update --json | grep -q installed
printf 'changed' >>"vessel-mcp-$platform"
reject 6 "$v" update --json
! grep -q changed "$VESSEL_INSTALL_DIR/vessel-mcp"
manifest
# A failed second rename must restore the previous executable.
mkdir "$root/tools"
cat >"$root/tools/mv" <<'WRAP'
#!/bin/bash
if [[ $2 == */.vessel-update/vessel-mcp ]]; then exit 1; fi
exec /bin/mv "$@"
WRAP
chmod +x "$root/tools/mv"
printf 'new' >>"vessel-$platform"
manifest
reject 6 env PATH="$root/tools:$PATH" "$v" update --json
! cmp -s "$v" "vessel-$platform"
cp "$v" "vessel-$platform"
manifest
export VESSEL_MCP_API_KEY=$(openssl rand -hex 20)
export OPENAI_API_KEY=$(openssl rand -hex 20)
printf 'model = "existing"\n' >"$HOME/.codex/config.toml"
echo '{"keep":true}' >"$HOME/.claude.json"
echo 'broken' >"$HOME/.cursor/mcp.json"
reject 5 "$v" setup --json
[[ $(cat "$HOME/.claude.json") == '{"keep":true}' ]]
rm "$HOME/.cursor/mcp.json"
reject 2 "$v" setup --agent unknown --json
"$v" setup --json >"$root/setup"
"$v" setup --json >"$root/second"
python3 - "$root" <<'PY'
import json, os, sys, tomllib
from pathlib import Path
root=Path(sys.argv[1])
home=root/'home'
for file,status in [('setup','configured'),('second','unchanged')]:
    agents=json.loads((root/file).read_text())['agents']
    assert len(agents)==6 and all(a['status']==status for a in agents)
assert json.loads((home/'.claude.json').read_text())['keep']
assert tomllib.loads((home/'.codex/config.toml').read_text())['model']=='existing'
assert len(list(home.rglob('*.vessel-backup-*')))==2
for file in [*home.rglob('*'),root/'setup',root/'second']:
    if file.is_file():
        assert file.stat().st_mode & 0o077 == 0
        for key in ['OPENAI_API_KEY','VESSEL_MCP_API_KEY']:
            assert os.environ[key] not in file.read_text()
PY
export HOME="$root/remote" VESSEL_PUBLIC_ORIGIN=https://docs.example.org
"$v" setup --agent codex --mode hosted --json | grep -q configured
grep -q 'https://docs.example.org/mcp' "$HOME/.codex/config.toml"
reject 5 "$v" setup --agent codex --json
# Force a write error after two successful writes by making a later parent a regular file.
export HOME="$root/rollback"
mkdir "$HOME"
touch "$HOME/.config"
echo '{}' >"$HOME/.claude.json"
reject 5 "$v" setup --json
grep -q rolled_back "$root/failure"
[[ $(cat "$HOME/.claude.json") == '{}' && ! -e $HOME/.codex/config.toml ]]
# Observe a signed replacement on the next operation, never by running the fixture MCP.
VESSEL_AUTO_UPDATE=1 "$v" help --json >/dev/null
for _ in {1..100}; do
  if cmp -s "$VESSEL_INSTALL_DIR/vessel-mcp" "vessel-mcp-$platform" && [[ ! -d $VESSEL_INSTALL_DIR/.vessel-update ]]; then break; fi
  sleep 0.1
done
cmp -s "$VESSEL_INSTALL_DIR/vessel-mcp" "vessel-mcp-$platform"
echo 'Setup, signed bootstrap, manual update and rollback checks passed'
