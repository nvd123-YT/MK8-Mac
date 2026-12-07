# v1.0 version bump

- User requested the public version/tag to be exactly `v1.0`.
- Rust/Cargo requires a three-component package version, so Cargo/Tauri/workspace lock metadata is `1.0.0`; generated filenames also retain `1.0.0`.
- All three release packagers accept `v1.0` as the explicit public-tag alias for internal SemVer `1.0.0`.
- Updated bilingual README/status/roadmap/release instructions and added bilingual `docs/releases/1.0.0.md` release notes.
- Added regression coverage that checks the short public tag and normal full SemVer tag.
- Did not create or push the tag: the hosted Apple Silicon build and DMG artifact still need to pass verification.
