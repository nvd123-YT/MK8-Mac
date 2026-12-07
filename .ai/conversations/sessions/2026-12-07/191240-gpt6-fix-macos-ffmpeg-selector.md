# Session — 2026-12-07 19:12 UTC

Agent: GPT-6

## Task
Diagnose the first real macOS release failure in nvd123-YT/MK8-Mac and repair the Apple Silicon dependency bootstrap.

## Evidence
- Release workflow run: https://github.com/nvd123-YT/MK8-Mac/actions/runs/47861572733
- Attempt 8 obtained a macOS ARM64 runner. Checkout, Python setup, icon normalization, Rust formatting, Clippy and Rust tests passed.
- Native setup failed in micromamba: `ffmpeg=8.1.2=*_lgpl_*` could not be solved.
- Conda-forge osx-arm64 LGPL package builds use the prefix `lgpl_`, e.g. `ffmpeg-8.1.2-lgpl_h1d9c18f_12.conda`.

## Changes
- `scripts/setup-macos.py`: changed the build selector to `ffmpeg=8.1.2=lgpl_*`.
- `tests/test_tool_setup.py`: updated regression assertion to guard the corrected license-safe selector.
- Added `.github/workflows/verify-macos.yml` to run the same reusable native macOS package job on relevant master pushes.

## Commits
- `2f503628e695e31cb64e5618b2988d8cc59a1672`
- `fbc56286d7690b43032226a97c340fde7963448f`
- `81d73d4da5cbae33eb7c58e6b588a7953f480879`

## Verification / remaining work
- The old tag-based v1.0 run remains failed at its original tagged commit; publish was skipped.
- New Apple Silicon verification run 47899575067 is queued.
- No macOS DMG or checksum has been produced. Do not mark v1.0 complete until both are generated and verified.
