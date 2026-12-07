# Active plan

## Current task: Prepare the v1.0 public release

- [x] Set Cargo, Tauri and the workspace lockfile to internal SemVer 1.0.0.
- [x] Keep the requested public GitHub tag exactly `v1.0`; make the Windows, Linux and macOS packagers accept this explicit alias.
- [x] Update English/Portuguese READMEs, status, roadmap and release instructions.
- [x] Add bilingual v1.0 release notes and a regression test for the short public tag.
- [ ] Trigger the already-published v1.0 release via its next edited event, then verify all release jobs and the macOS DMG artifact.
- [ ] Do not push tag `v1.0` or publish until the macOS package has built and its DMG/checksum are verified.
- [ ] Physical Apple Silicon validation remains outstanding: first Tools setup without Homebrew/admin, launch, game preparation, Vulkan driver, gameplay, audio, controller and save checks.

The Homebrew-free macOS bootstrap is merged in PR #2. The LGPL FFmpeg pin is fixed. The current release gate is to trigger the manually published v1.0 release on its edited event, let preflight cancel obsolete runs, then verify the ARM64 DMG and checksum.

## Latest macOS verification result (2026-12-07)

The v1.0 release attempt finally acquired a macOS ARM64 runner (attempt 8). Rust checks passed; native setup exposed an invalid conda-forge LGPL FFmpeg build-string glob. The selector and regression assertion are fixed on master. Verification run 47899575067, using the same macOS packaging job, is queued. Keep the v1.0 release gate open until this verification produces and validates the ARM64 DMG plus checksum.

## Published v1.0 event correction (2026-12-07)

The existing v1.0 Release was published before release.yml listened for release.published; the event was not replayed. The workflow now also listens for release.edited, only runs package jobs on tag refs, uploads into a pre-existing empty release and verifies remote checksums. A release preflight cancels stale master workflow runs. Edit/save the current release once to fire edited. Keep the release gate open until the full asset set and macOS DMG/checksum are verified.
