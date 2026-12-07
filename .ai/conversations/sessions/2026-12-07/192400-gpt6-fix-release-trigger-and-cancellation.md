# Session — 2026-12-07 19:24 UTC

Agent: GPT-6

## Task
Diagnose why manually publishing GitHub Release v1.0 did not run the release pipeline and why queued master workflows remained.

## Evidence
- Release #472781671, tag v1.0, was published at 2026-12-07T19:15:56Z with an empty asset list.
- Tag ref resolves to commit 363275387b56cbfbcf9916438a4260eed11970a6, which includes the macOS LGPL FFmpeg selector fix.
- release.yml did not listen for the GitHub release event. The available newer workflow_dispatch run #47899798515 selected master, so it was not a v1.0 tag release run.
- Run #47899798515 and an old CI run remained queued at last inspection; runner/jobs API returned zero jobs for the queued dispatch.

## Changes on master
- release.yml now listens for release published and edited events, plus manual dispatch.
- Package jobs only execute when github.ref_type is tag, preventing a master dispatch from consuming package runners.
- Existing releases receive uploads with gh release upload --clobber. Assets are downloaded again and checksum manifests are verified after upload.
- Added a preflight Ubuntu job to cancel stale master CI/verification runs, wrong-ref master release dispatches, and older same-tag attempts, while preserving the current tag run.
- An intermediate duplicate if condition in windows-ffmpeg was caught and removed; final checked file has one tag condition per package job.

## Current blocker / next action
The v1.0 release was published before the release event listener existed, so the old event is not replayed. Edit and save the existing v1.0 release once to generate a new edited event. The tag-based release pipeline will then run and preflight will attempt cancellation of stale queued master jobs. No assets/DMG are published yet.
