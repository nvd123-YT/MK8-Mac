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


## v1.0 version decision and current release gate

- User requested the public release version/tag to be exactly `v1.0`.
- Cargo package versions require three-component SemVer; set Cargo/Tauri/workspace lock package metadata to `1.0.0`, while documenting and accepting public Git tag `v1.0` as the equivalent alias.
- Updated Windows, Linux and macOS release packagers to accept that one short-tag alias. Generated package filenames retain `1.0.0` so their compiled metadata and filenames remain SemVer-consistent.
- Updated bilingual READMEs, status/roadmap/release instructions and added `docs/releases/1.0.0.md` bilingual release notes.
- PR #2 is merged as `7fa28a06da9880143a3bafa399735db26ba04b3f`. Follow-up commit `64a004b736fac4869e3bafa297195bd4381adecf` changes the hosted macOS runner from `macos-26` to `macos-15` (Apple Silicon ARM64).
- The macOS hosted runner has repeatedly remained queued before any steps start. Do not claim a DMG is built or push `v1.0` until a successful macOS build and `macos-packages` artifact are verified.
- The requested v1.0 tag is intentionally not created in this version-bump change. Current public release list was empty at the time of inspection.

## 2026-12-07 — First real Apple Silicon release build and dependency-pin repair

- Release run #2 (`47861572733`, tag `v1.0`, attempt 8) did obtain a native macOS ARM64 runner. Checkout, Python setup, icon normalization, Rust toolchain, formatting, Clippy and Rust tests passed. The first failed step was `Fetch pinned source and prepare Apple Silicon dependencies`.
- Exact failure: micromamba could not solve `ffmpeg=8.1.2=*_lgpl_*`. Actual conda-forge Apple Silicon LGPL package build strings start with `lgpl_` (for example `ffmpeg-8.1.2-lgpl_h1d9c18f_12.conda`); the previous selector required `_lgpl_` as a middle substring and could not match.
- Fixed `scripts/setup-macos.py` to select `ffmpeg=8.1.2=lgpl_*`; updated `tests/test_tool_setup.py` to assert the license-safe selector.
- Commits on `master`: `2f503628e695e31cb64e5618b2988d8cc59a1672` (setup), `fbc56286d7690b43032226a97c340fde7963448f` (regression), `81d73d4da5cbae33eb7c58e6b588a7953f480879` (verification workflow).
- Added `.github/workflows/verify-macos.yml`; it calls the same reusable macOS package job on relevant pushes to master and supports manual dispatch.
- Latest verification run `47899575067` is queued. The original tag-based v1.0 release run is failed on its old tagged commit; publish was skipped. No macOS DMG is available, so v1.0 is not ready to publish.

## 2026-12-07 — Published v1.0 release trigger and stale-run cleanup

- Confirmed GitHub Release #472781671 (v1.0) was published at 2026-12-07 19:15:56 UTC with no assets. The tag resolves to commit 363275387b56cbfbcf9916438a4260eed11970a6, which includes the corrected LGPL FFmpeg selector.
- release.yml previously listened for tag pushes and workflow_dispatch, but not the GitHub release.published event. The user-created release page therefore did not trigger a run.
- A manual release workflow run 47899798515 was dispatched against master, not tag v1.0; its ref is a branch and cannot publish the v1.0 release. It remained queued in the latest inspected API state.
- Updated release workflow on master to trigger on release: [published, edited] and workflow_dispatch; all package jobs now require github.ref_type == tag. A branch-selected workflow_dispatch therefore skips release builds instead of consuming runners without publishing.
- Updated publish logic: if the release already exists, upload assets with gh release upload --clobber (instead of trying to download nonexistent assets), then download the attached assets and verify all SHA-256 manifests.
- Added a Linux preflight job with actions: write. When the correct tag workflow starts, it cancels obsolete queued master CI/verification runs, the incorrect master release dispatch, and any older same-tag attempt while preserving the current tag run.
- The v1.0 release was published before the new release.edited listener was on the default branch; GitHub does not replay the earlier published event. To trigger the fixed pipeline now, edit and save the existing v1.0 release once. Its edited event uses the tag ref and the preflight will clean up stale queued workflows.
- No release assets or macOS DMG have yet been uploaded. Do not mark v1.0 complete until all expected assets and checksums are present and verified.

## 2026-12-07 — Actions startup-failure diagnosis

- Inspected CI runs 47900382653, 47900447914, 47900466049, 47899847061 and macOS verification 47899575067. Each startup-failure run has zero jobs; run-log download returns 404 because no job log exists. This confirms failure before checkout/build/test steps. The API evidence does not expose the underlying runner-host error.
- GitHub's official status page currently reports Actions operational and no public incident on 2026-12-07. Do not claim a declared global Actions incident; characterize the affected runs as per-run workflow/hosted-runner startup failures pending GitHub-side detail.
- The dedicated macOS verification uses a single native macos-15 job; it also ended startup_failure without a job record, consistent with the earlier ARM hosted-runner provisioning problem.
- Two intermediate checks named .github/workflows/release.yml failed while I was editing the workflow because the Windows FFmpeg job briefly had duplicate if YAML keys. Removed the duplicate in commit 8244199; current release workflow has one tag condition per package job.
- SonarCloud's independent check on these commits reports D Security Rating on New Code (required A). This is a separate Quality Gate failure, not an Actions startup failure.
- Updated .github/workflows/ci.yml in 89b3403 to run the inexpensive changes detector on pushes as well as PRs; new CI run 47900599291 is queued and has not yet created a job record, so this change is not verified as a startup fix.
- The v1.0 Release remains published with no assets. The release workflow now listens for published/edited events and handles uploads into an existing release; the current existing release still needs a fresh edit event after the workflow update. Do not claim a successful v1.0 run or DMG.
