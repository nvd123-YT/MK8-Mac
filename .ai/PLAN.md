# Active plan

## Current task: Homebrew-free macOS build setup

- [x] Remove Homebrew calls from macOS first-run setup.
- [x] Bootstrap pinned standalone ARM64 micromamba and a private conda-forge toolchain below the user-writable native-tools directory.
- [x] Pin .NET 10, CPython 3.12, SDL3, shaderc, LGPL FFmpeg, Vulkan loader/headers, MoltenVK, pkgconf, zstd, CMake and Ninja.
- [x] Use private pkg-config, zstd and linker paths.
- [x] Propagate the private toolchain PATH and .NET paths to native compiler subprocesses.
- [x] Add regressions for no-Homebrew setup, .NET layout/licenses and private compiler environment.
- [x] Update English/Portuguese installer instructions, dependency notices and technical logs.
- [ ] Inspect the current PR CI run on the final head commit and fix any remaining failures.
- [ ] After CI passes, update current status/roadmap pages with the exact commit and test evidence.
- [ ] Physical Apple Silicon validation remains outstanding: first Tools setup without Homebrew/admin, launch, game preparation, Vulkan driver, gameplay, audio, controller and save checks.

Do not merge PR #2 unless explicitly requested.
