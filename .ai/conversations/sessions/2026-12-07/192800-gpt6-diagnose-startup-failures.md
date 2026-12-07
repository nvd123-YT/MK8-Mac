# Session — 2026-12-07 19:28 UTC

Agent: GPT-6

## Task
Explain repeated GitHub Actions startup failures for nvd123-YT/MK8-Mac.

## Findings
- Runs 47900382653, 47900447914, 47900466049, 47899847061 and dedicated macOS verification 47899575067 ended before job creation. The Actions API reports zero jobs; run log endpoint returns 404. No checkout, build or project test step ran.
- No specific infrastructure exception is exposed by the public API. Official GitHub Status currently lists Actions as operational with no incident reported on December 7, 2026; do not state that a global incident is confirmed.
- The dedicated macOS verification run is a single native macos-15 job and likewise failed before job creation, consistent with the previously observed hosted macOS runner acquisition problem.
- Two intermediate release workflow push checks failed due to a duplicate if key I introduced while editing release.yml. This was removed in commit 8244199; current workflow text has no duplicate.
- SonarCloud independently reports D Security Rating on New Code (required A); this is not the cause of startup_failure.
- Updated ci.yml at commit 89b3403 so the changes detector runs on push events too. New CI run 47900599291 is queued and has not yet created jobs; treat this as unverified, not a root-cause fix.

## Release status
- GitHub Release v1.0 remains published with zero assets.
- release.yml listens for release published/edited events and uploads into an existing release, but the earlier published event predates that listener. User must generate a new edited event to start the tag-based build.
- Do not claim a macOS DMG or successful v1.0 release until the assets and checksums are uploaded and verified.
