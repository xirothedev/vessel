#!/usr/bin/env bash
set -euo pipefail
# Vessel CLI/MCP bootstrap (user-side).
# Downloads release artifacts, verifies SHA256 checksums (and optional cosign signature),
# installs vessel CLI + local vessel-mcp stdio binary. Does not configure BYOK model keys.

REPO="${VESSEL_REPO:-xirothedev/vessel}"
VERSION="${VESSEL_VERSION:-latest}"
INSTALL_DIR="${VESSEL_INSTALL_DIR:-$HOME/.local/bin}"
BASE_URL="${VESSEL_RELEASE_BASE:-}"
CHECKSUMS_URL="${VESSEL_CHECKSUMS_URL:-}"
SIGNATURE_URL="${VESSEL_SIGNATURE_URL:-}"
DRY_RUN="${VESSEL_DRY_RUN:-0}"
VERIFY_SIGNATURE="${VESSEL_VERIFY_SIGNATURE:-0}"
COSIGN_IDENTITY="${VESSEL_COSIGN_IDENTITY:-}"
COSIGN_ISSUER="${VESSEL_COSIGN_ISSUER:-https://token.actions.githubusercontent.com}"

usage() {
  cat <<'USAGE'
Usage: bootstrap-cli.sh [--dry-run] [--version vX.Y.Z] [--install-dir DIR]
Env:
  VESSEL_REPO, VESSEL_VERSION, VESSEL_INSTALL_DIR
  VESSEL_RELEASE_BASE=https://.../releases/download/vX.Y.Z  (required for real install)
  VESSEL_CHECKSUMS_URL=.../SHA256SUMS.txt                    (required for real install)
  VESSEL_SIGNATURE_URL=.../SHA256SUMS.txt.sig                (optional; with cosign)
  VESSEL_VERIFY_SIGNATURE=1 VESSEL_COSIGN_IDENTITY=...       (optional cosign verification)
  VESSEL_DRY_RUN=1                                           (print plan only)
USAGE
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --version) VERSION="${2:?}"; shift 2 ;;
    --install-dir) INSTALL_DIR="${2:?}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown arg: $1" >&2; usage; exit 2 ;;
  esac
done

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "$ARCH" in x86_64|amd64) ARCH=amd64 ;; arm64|aarch64) ARCH=arm64 ;; *) echo "unsupported arch: $ARCH" >&2; exit 2 ;; esac
case "$OS" in linux|darwin) ;; *) echo "unsupported os: $OS" >&2; exit 2 ;; esac

ASSET_CLI="vessel-${OS}-${ARCH}"
ASSET_MCP="vessel-mcp-${OS}-${ARCH}"
if [ "$VERSION" = "latest" ]; then
  if [ -z "$BASE_URL" ]; then
    echo "VESSEL_RELEASE_BASE is required (or set VESSEL_VERSION to a pinned release)." >&2
    echo "Example: VESSEL_VERSION=v1.2.3 VESSEL_RELEASE_BASE=https://github.com/${REPO}/releases/download/v1.2.3 VESSEL_CHECKSUMS_URL=.../SHA256SUMS.txt bash scripts/bootstrap-cli.sh" >&2
    exit 2
  fi
else
  BASE_URL="${BASE_URL:-https://github.com/${REPO}/releases/download/${VERSION}}"
  CHECKSUMS_URL="${CHECKSUMS_URL:-${BASE_URL}/SHA256SUMS.txt}"
  SIGNATURE_URL="${SIGNATURE_URL:-${CHECKSUMS_URL}.sig}"
fi

echo "vessel bootstrap plan:"
echo "  repo=$REPO version=$VERSION os=$OS arch=$ARCH"
echo "  install_dir=$INSTALL_DIR"
echo "  cli_asset=$ASSET_CLI"
echo "  mcp_asset=$ASSET_MCP"
echo "  base_url=${BASE_URL:-<none>}"
echo "  checksums_url=${CHECKSUMS_URL:-<none>}"
echo "  signature_url=${SIGNATURE_URL:-<none>}"

if [ "$DRY_RUN" = "1" ]; then
  echo "dry-run: no download/install performed"
  exit 0
fi

[ -n "${BASE_URL}" ] || { echo "missing VESSEL_RELEASE_BASE" >&2; exit 2; }
[ -n "${CHECKSUMS_URL}" ] || { echo "missing VESSEL_CHECKSUMS_URL" >&2; exit 2; }
command -v curl >/dev/null || { echo "curl required" >&2; exit 2; }
command -v sha256sum >/dev/null || command -v shasum >/dev/null || { echo "sha256sum or shasum required" >&2; exit 2; }

TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

echo "downloading checksums..."
curl -fsSL "$CHECKSUMS_URL" -o "$TMP/SHA256SUMS.txt"
if [ "$VERIFY_SIGNATURE" = "1" ]; then
  [ -n "$SIGNATURE_URL" ] || { echo "missing VESSEL_SIGNATURE_URL for signature verification" >&2; exit 2; }
  command -v cosign >/dev/null || { echo "cosign required for signature verification" >&2; exit 2; }
  [ -n "$COSIGN_IDENTITY" ] || { echo "missing VESSEL_COSIGN_IDENTITY for keyless verification" >&2; exit 2; }
  echo "downloading signature..."
  curl -fsSL "$SIGNATURE_URL" -o "$TMP/SHA256SUMS.txt.sig"
  echo "verifying signature..."
  cosign verify-blob --signature "$TMP/SHA256SUMS.txt.sig" --certificate-identity "$COSIGN_IDENTITY" --certificate-oidc-issuer "$COSIGN_ISSUER" "$TMP/SHA256SUMS.txt"
fi

echo "downloading artifacts..."
curl -fsSL "${BASE_URL}/${ASSET_CLI}" -o "$TMP/$ASSET_CLI"
curl -fsSL "${BASE_URL}/${ASSET_MCP}" -o "$TMP/$ASSET_MCP"

echo "verifying checksums..."
cd "$TMP"
# keep only expected assets from checksum file
grep -E "  (./)?($ASSET_CLI|$ASSET_MCP)$" SHA256SUMS.txt > SHA256SUMS.filtered.txt || { echo "checksums missing expected assets" >&2; exit 2; }
if command -v sha256sum >/dev/null; then
  sha256sum -c SHA256SUMS.filtered.txt
else
  # macOS shasum fallback
  while read -r sum name; do
    name="${name#./}"
    got="$(shasum -a 256 "$name" | awk '{print $1}')"
    [ "$got" = "$sum" ] || { echo "checksum mismatch: $name" >&2; exit 2; }
    echo "$name: OK"
  done < SHA256SUMS.filtered.txt
fi

mkdir -p "$INSTALL_DIR"
install -m 0755 "$TMP/$ASSET_CLI" "$INSTALL_DIR/vessel"
install -m 0755 "$TMP/$ASSET_MCP" "$INSTALL_DIR/vessel-mcp"
echo "installed: $INSTALL_DIR/vessel"
echo "installed: $INSTALL_DIR/vessel-mcp"
echo "next: vessel setup --agent <claude-code|codex|opencode|cursor|vscode-copilot|antigravity-cli>"
echo "note: BYOK model keys remain user-side (env/keychain) and are never sent to Vessel."
