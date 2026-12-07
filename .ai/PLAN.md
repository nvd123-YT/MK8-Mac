# Active plan

## Current task: Prepare the v1.0 public release

- [x] Set Cargo, Tauri and the workspace lockfile to internal SemVer 1.0.0.
- [x] Keep the requested public GitHub tag exactly `v1.0`; make the Windows, Linux and macOS packagers accept this explicit alias.
- [x] Update English/Portuguese READMEs, status, roadmap and release instructions.
- [x] Add bilingual v1.0 release notes and a regression test for the short public tag.
- [ ] Verify all CI jobs on the new version commit, especially hosted Apple Silicon runner acquisition and the macOS DMG artifact.
- [ ] Do not push tag `v1.0` or publish until the macOS package has built and its DMG/checksum are verified.
- [ ] Physical Apple Silicon validation remains outstanding: first Tools setup without Homebrew/admin, launch, game preparation, Vulkan driver, gameplay, audio, controller and save checks.

The previous Homebrew-free macOS bootstrap is merged in PR #2. Hosted macOS runner acquisition remains the current infrastructure blocker.
