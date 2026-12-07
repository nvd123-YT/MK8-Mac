# Decision: user-space Apple Silicon build toolchain

Date: 2026-12-07

## Context
The target user's managed Mac cannot install Homebrew or use administrator privileges. A setup requiring Homebrew cannot be run on that machine.

## Decision
Bootstrap a pinned standalone ARM64 micromamba binary and install build dependencies into a private conda-forge prefix under the app's writable native-tools data directory. Use this prefix for .NET, Python, pkg-config, CMake, Ninja, zstd, Vulkan, SDL3, shaderc and LGPL FFmpeg. Continue using Apple's Xcode Command Line Tools for clang, SDK and signing utilities.

## Rationale
No global package manager or system-wide package installation is needed. The package-manager binary is downloaded and SHA-256 checked; the environment is isolated and repeatable. This also avoids accidental dependency on tools exposed only by Homebrew PATH configuration.

## Limitations
An internet connection is needed for first setup. Physical Apple Silicon testing is still required for first-run install and game operation; hosted macOS CI does not prove those hardware paths.
