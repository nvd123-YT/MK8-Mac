# Project path reference

- `apps/launcher/src/setup.rs`: launcher tool-setup steps and child process supervision.
- `apps/launcher/src/installer_macos.rs`: macOS launcher/package integration.
- `scripts/setup-macos.sh`: first-run macOS setup wrapper.
- `scripts/setup-macos.py`: pinned, user-space Apple Silicon toolchain bootstrap.
- `scripts/downloads.py`: downloads and SHA-256 validation.
- `scripts/setup-import-tool.py`: .NET 10 package importer build and runtime bundle.
- `scripts/release-macos.py`: app and DMG packaging.
- `toolchain/host.py`: host runtime compilation and macOS pkg-config/link flags.
- `toolchain/native.py`: native compiler setup and subprocess environment.
- `tests/test_tool_setup.py`: setup, license and private PATH regressions.
- `.github/workflows/macos.yml`: macOS ARM64 CI/package workflow.
- User-facing docs: `README.md`, `README.pt-BR.md`, `docs/en/GUIDE.md`, `docs/pt-BR/GUIDE.md`.
- Status/technical docs: `docs/en/STATUS.md`, `docs/pt-BR/STATUS.md`, `docs/en/log/launcher-install.md`, `docs/pt-BR/log/launcher-install.md`.
