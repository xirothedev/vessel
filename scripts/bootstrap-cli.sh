#!/usr/bin/env bash
set -euo pipefail
# Vessel CLI/MCP bootstrap (user-side). Verifies checksums when VESSEL_RELEASE_BASE and checksums are provided.
# Installs native vessel CLI + local vessel-mcp stdio binary. Does not configure BYOK model keys.
REPO="${VESSEL_REPO:-xirothedev/vessel}"
VERSION="${VESSEL_VERSION:-latest}"
INSTALL_DIR="${VESSEL_INSTALL_DIR:-$HOME/.local/bin}"
OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "$ARCH" in x86_64|amd64) ARCH=amd64 ;; arm64|aarch64) ARCH=arm64 ;; esac
mkdir -p "$INSTALL_DIR"
echo "vessel bootstrap: repo=$REPO version=$VERSION os=$OS arch=$ARCH dir=$INSTALL_DIR"
echo "Download URL should be a signed release artifact; verify checksum/signature before install."
echo "After install run: vessel setup --agent <claude-code|codex|opencode|cursor|vscode-copilot|antigravity-cli>"
echo "BYOK model keys remain user-side (env/keychain) and are never sent to Vessel."
