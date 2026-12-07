# Handoff — 2026-12-07

## Current work

Removed the Homebrew dependency from PR #2 (`macos-arm64`) for `nvd123-YT/MK8-Mac`. The previous green CI was not valid evidence for the user's locked-down Mac because `scripts/setup-macos.py`, `toolchain/host.py`, README and the DMG instructions required Homebrew. Acknowledged that gap to the user.

## Implementation pushed

- `scripts/setup-macos.py`: SHA-256-pinned standalone ARM64 micromamba 2.10.0-0 bootstraps a private conda-forge environment in `MK8_NATIVE_TOOLS/macos-env`; dependencies include Python 3.12, .NET 10.0.401, SDL3 3.4.18, shaderc 2026.3, LGPL FFmpeg 8.1.2, Vulkan loader/headers 1.4.357.0, MoltenVK 1.4.2, pkgconf, zstd, CMake and Ninja.
- `scripts/setup-macos.sh`: uses Apple's existing `python3`; no Homebrew command. Command Line Tools remain required; no admin access/full Xcode should be required.
- `scripts/downloads.py`: chunked SHA-256 implementation remains compatible with system Python 3.9.
- `toolchain/host.py`: macOS prefix now resolves the private toolchain; pkg-config uses its binary and package metadata paths.
- `toolchain/native.py`: native subprocess environment prepends private toolchain bin, sets .NET root and pkg-config paths.
- `scripts/setup-import-tool.py`: .NET 10 SDK/runtime uses `lib/dotnet`; upstream .NET runtime third-party notices are bundled in `licenses/third-party/dotnet/THIRD-PARTY-NOTICES.TXT`.
- `tests/test_tool_setup.py`: no-Homebrew setup, private dotnet root/license, private compiler PATH coverage.
- README/guide/release/third-party/technical docs updated in English and Brazilian Portuguese; PR body updated.

## Recent commits

- `7924953` private micromamba setup
- `5ca6432` macOS setup wrapper uses system Python
- `49be9f9` Python 3.9-compatible SHA verification
- `f46a65b` private macOS native linker prefix
- `4e10fb5`, `a7d4ffb` private .NET layout and licenses
- `728cd01`, `95a3145`, `e708537`, `d78f397` user-facing English/Portuguese docs
- `aee3183` bundled .NET runtime notices
- `fb38940`, `dce8d5d` private zstd and pkg-config
- `9fce3fa`, `ea7a7a2`, `0d80ce0` private CMake/Ninja, PATH propagation and regression test
- `d006f06`, `6a57c94`, `1f8e46b`, `07e62ed`, `11f42a3` final documentation/test changes

## CI

- Earlier consolidated run `47825228631` was cancelled while new commits were being pushed; do not count it as a pass.
- A new latest-head run should be visible under Actions after the final documentation commits. Check the current `macos-arm64` branch ref and all jobs, then inspect logs and iterate failures.
- PR #2 remains open and unmerged.
- Hosted macOS CI exercises `scripts/setup-macos.py` on `macos-26`. It is not a substitute for physical validation on the user's Mac.
