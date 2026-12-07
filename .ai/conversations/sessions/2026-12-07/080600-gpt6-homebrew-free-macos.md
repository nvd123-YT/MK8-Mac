# Session — 2026-12-07 — GPT-6 — Homebrew-free macOS build

## Request
User objected that Homebrew was required for macOS build tools, because their managed Mac cannot install Homebrew.

## Findings
The old first-run script directly called `brew` to install native dependencies and .NET 10. The host linker used `brew --prefix`. README and DMG text described Homebrew as required. Earlier CI green only indicated the hosted package build passed; it did not demonstrate the user could run first setup without Homebrew.

## Changes
A private, writable ARM64 package environment is now created via a standalone micromamba executable pinned by SHA-256. The conda-forge packages include Python 3.12, .NET 10, SDL3, shaderc, LGPL FFmpeg 8.1.2, Vulkan loader/headers, MoltenVK, pkgconf, zstd, CMake and Ninja. Launcher invokes a wrapper using Apple's system Python; the build linker and compiler subprocesses use the private prefix. The .NET notices are supplied from upstream. Regressions and English/PT-BR docs were added/updated.

## Required next
1. Verify current branch HEAD and most recent CI run.
2. Ensure macOS setup/install job passes and the macOS DMG package uploads.
3. Iterate any CI failures; do not claim physical Mac setup was tested.
4. Update status and roadmap once the final run passes.
5. Leave PR #2 open/unmerged.
