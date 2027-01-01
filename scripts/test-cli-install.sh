#!/usr/bin/env bash
set -eEuo pipefail
trap 'echo "install assertion failed at line $LINENO" >&2' ERR
umask 077
# Only fixture agents may be available to setup.
export PATH=/usr/bin:/bin
for name in claude opencode agy; do
  if command -v "$name" >/dev/null; then exit 1; fi
done
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
repo=$(cd "$(dirname "$0")/.." && pwd)
export HOME="$root/home" VESSEL_INSTALL_DIR="$root/bin" VESSEL_RELEASE_KEY="$root/fixture.pem"
export VESSEL_RELEASE_BASE="file://$root/release" VESSEL_VERSION=v1.2.3
unset XDG_CONFIG_HOME VESSEL_AUTO_UPDATE VESSEL_DRY_RUN VESSEL_API_URL VESSEL_CHANNEL VESSEL_API_TOKEN VESSEL_DB_PATH VESSEL_DB_BACKEND VESSEL_ALLOWED_ROOTS VESSEL_DEPLOYMENT_PROFILE
mkdir -p "$root/release" "$HOME/.codex" "$HOME/.cursor"
cd "$root/release"
case $(uname -m) in x86_64) arch=amd64 ;; *) arch=arm64 ;; esac
platform=$(uname -s | tr '[:upper:]' '[:lower:]')-$arch
cp "${1:?absolute path to CLI}" "vessel-$platform"
cp "$repo"/apps/cli/vessel-*.py .
cp "$repo/scripts/bootstrap-cli.sh" vessel-update
printf '#!/bin/sh\ntouch "$1/active"\nread -r _ <"$1/finish"\nexit 0\n' >"vessel-mcp-$platform"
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
export VESSEL_AUTO_UPDATE=0 SHELL=/bin/bash
all=claude-code,codex,opencode,cursor,vscode-copilot,antigravity-cli
HOME="$root/first" bash vessel-update --agents cursor >"$root/initial"
grep -q configured "$root/initial"
[[ -f $root/first/.cursor/mcp.json && ! -f $root/first/.claude.json ]]
bash vessel-update >"$root/detect"
bash vessel-update >/dev/null
[[ $(grep -c 'Vessel CLI' "$HOME/.profile") == 1 ]]
v=$VESSEL_INSTALL_DIR/vessel
"$v" update --json | grep -q installed
cp "$v.native" "$root/old-cli"
cp "$VESSEL_INSTALL_DIR/vessel-mcp.native" "$root/old-mcp"
printf '# changed' >>"vessel-mcp-$platform"
reject 6 "$v" update --json
cmp "$root/old-mcp" "$VESSEL_INSTALL_DIR/vessel-mcp.native"
manifest
# A failed second rename must restore the previous executable.
mkdir "$root/tools"
cat >"$root/tools/mv" <<'WRAP'
#!/bin/bash
if [[ $2 == */.vessel-update/vessel-mcp.native ]]; then exit 1; fi
exec /bin/mv "$@"
WRAP
chmod +x "$root/tools/mv"
printf 'new' >>"vessel-$platform"
manifest
reject 6 env PATH="$root/tools:$PATH" "$v" update --json
cmp "$v.native" "$root/old-cli"
cmp "$root/old-mcp" "$VESSEL_INSTALL_DIR/vessel-mcp.native"
[[ ! -e $VESSEL_INSTALL_DIR/.vessel-update ]]
cp "$v.native" "vessel-$platform"
manifest
export VESSEL_MCP_API_KEY=$(openssl rand -hex 20)
export OPENAI_API_KEY=$(openssl rand -hex 20)
python3 -I "$repo/scripts/cli_install_checks.py" "$v" setup
printf 'model = "existing"\n' >"$HOME/.codex/config.toml"
echo '{"keep":true}' >"$HOME/.claude.json"
echo 'broken' >"$HOME/.cursor/mcp.json"
reject 5 "$v" setup --agents "$all" --json
[[ $(cat "$HOME/.claude.json") == '{"keep":true}' ]]
rm "$HOME/.cursor/mcp.json"
reject 2 "$v" setup --agent unknown --json
reject 2 "$v" setup --agents codex,codex --json
printf '#!/bin/sh\nexit 1\n' >"$root/tools/agy"
chmod 0755 "$root/tools/agy"
PATH="$root/tools:$PATH" "$v" setup --json >"$root/detected"
grep -q antigravity-cli "$root/detected"
grep -q claude-code "$root/detected"
[[ ! -f $HOME/.cursor/mcp.json ]]
chmod 0644 "$VESSEL_INSTALL_DIR/vessel-mcp"
reject 3 "$v" setup --agent cursor --json
chmod 0755 "$VESSEL_INSTALL_DIR/vessel-mcp"
"$v" setup --agents "$all" --json >"$root/setup"
"$v" setup --agents "$all" --json >"$root/second"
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
"$v" setup --agents "$all" --mode hosted --json | grep -q configured
"$v" setup --agents "$all" --mode hosted --json | grep -q unchanged
python3 -I - <<'PY'
import json, tomllib
from pathlib import Path
home=Path.home()
url='https://docs.example.org/mcp'
for path, keys, key in [
    ('.claude.json', ['mcpServers'], 'url'),
    ('.config/opencode/opencode.json', ['mcp','servers'], 'url'),
    ('.cursor/mcp.json', ['mcpServers'], 'url'),
    ('.config/Code/User/mcp.json', ['servers'], 'url'),
    ('.gemini/config/mcp_config.json', ['mcpServers'], 'serverUrl')]:
    obj=json.loads((home/path).read_text())
    for part in keys: obj=obj[part]
    assert obj['vessel'][key]==url
assert tomllib.loads((home/'.codex/config.toml').read_text())['mcp_servers']['vessel']['url']==url
PY
grep -q 'https://docs.example.org/mcp' "$HOME/.codex/config.toml"
reject 5 "$v" setup --agent codex --json
# Force a write error after two successful writes by making a later parent a regular file.
export HOME="$root/rollback"
mkdir "$HOME"
touch "$HOME/.config"
echo '{}' >"$HOME/.claude.json"
reject 5 "$v" setup --agents "$all" --json
grep -q rolled_back "$root/failure"
[[ $(cat "$HOME/.claude.json") == '{}' && ! -e $HOME/.codex/config.toml ]]
# A signed release can stage while the fixture MCP owns a shared client lock.
export HOME="$root/home"
mkdir -p "$HOME/.config/vessel"
config=$HOME/.config/vessel/client.json
printf '{"autoUpdate":false}' >"$config"
unset VESSEL_AUTO_UPDATE
"$v" help --json >/dev/null
cmp "$root/old-mcp" "$VESSEL_INSTALL_DIR/vessel-mcp.native"
[[ ! -e $VESSEL_INSTALL_DIR/.vessel-check ]]
reject 6 env VESSEL_CHANNEL=unknown "$v" update --json
reject 6 env VESSEL_VERSION=v1.2.4 "$v" update --json
# A blocked stdin read keeps the actual CLI alive during the update attempt.
python3 -I - "$v" <<'PY'
import fcntl, os, subprocess, sys, time
from pathlib import Path
v=Path(sys.argv[1])
with (v.parent/'.vessel-idle').open() as lock, subprocess.Popen(
    [v,'composition','resolve','--stdin','--json'], stdin=subprocess.PIPE,
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env={**os.environ,'VESSEL_AUTO_UPDATE':'0','VESSEL_DB_PATH':str(Path.home()/'fixture.db')}
) as client:
    try:
        for _ in range(200):
            try:
                fcntl.flock(lock, fcntl.LOCK_EX|fcntl.LOCK_NB)
            except BlockingIOError:
                break
            fcntl.flock(lock, fcntl.LOCK_UN)
            time.sleep(0.02)
        else:
            raise AssertionError('CLI lock not held')
        result=subprocess.run([v,'update','--json'],capture_output=True,timeout=20)
        assert result.returncode==6 and client.poll() is None
    finally:
        client.communicate(b'{"dependencies":{"widget":"1"}}',timeout=10)
    assert client.returncode==0
PY
mkfifo "$root/finish"
VESSEL_AUTO_UPDATE=0 "$VESSEL_INSTALL_DIR/vessel-mcp" "$root" &
pid=$!
trap 'kill "$pid" 2>/dev/null || :; rm -rf "$root"' EXIT
for _ in {1..100}; do [[ -f $root/active ]] && break; sleep 0.05; done
[[ -f $root/active ]]
reject 6 "$v" update --json
printf '{"version":"v1.2.3","channel":"stable"}' >"$config"
"$v" help --json >/dev/null
cmp "$root/old-mcp" "$VESSEL_INSTALL_DIR/vessel-mcp.native"
python3 -I - "$VESSEL_INSTALL_DIR/.vessel-check" <<'PY'
import fcntl,sys
with open(sys.argv[1]) as lock:
    try:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:
        pass
    else:
        raise AssertionError('missing pending background check')
PY
echo done >"$root/finish"
wait "$pid"
trap 'rm -rf "$root"' EXIT
timeout 40 python3 -I "$repo/scripts/cli_install_checks.py" "$v" launches
cmp "$VESSEL_INSTALL_DIR/vessel-mcp.native" "vessel-mcp-$platform"
cmp "$v.native" "$root/old-cli"
echo 'Setup, signed bootstrap, manual update, idle cutover and rollback checks passed'
