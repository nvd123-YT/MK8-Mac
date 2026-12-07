"""Verify FFmpeg inputs before reusing an artifact cache."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "scripts/build-ffmpeg.py"
SPEC = importlib.util.spec_from_file_location("build_ffmpeg", SCRIPT)
FFMPEG = importlib.util.module_from_spec(SPEC)
with patch.object(sys, "path", sys.path.copy()):
    SPEC.loader.exec_module(FFMPEG)


class BuildFfmpegTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.output = root / "ffmpeg"
        self.source = root / "prebuilt-ffmpeg"
        self.output.mkdir()
        self.source.mkdir()
        self.manifest = self.output / "manifest.json"
        paths = patch.multiple(FFMPEG, OUTPUT=self.output, SOURCE=self.source)
        paths.start()
        self.addCleanup(paths.stop)
        for name in (*FFMPEG.DLLS, *FFMPEG.NOTICES):
            (self.output / name).write_bytes(name.encode("ascii"))
        (self.source / FFMPEG.SCRIPT.name).write_bytes(FFMPEG.SCRIPT.read_bytes().replace(b"\r\n", b"\n"))
        (self.source / FFMPEG.SOURCE_ARCHIVE).write_bytes(b"source archive fixture")
        self.manifest.write_text(json.dumps({
            "script": FFMPEG.script_digest(),
            "source_sha256": FFMPEG.sha256(self.source / FFMPEG.SOURCE_ARCHIVE),
            "files": {name: FFMPEG.sha256(self.output / name) for name in FFMPEG.DLLS},
        }), encoding="utf-8")

    def test_complete_cache_skips_the_build(self):
        with (
            patch.object(sys, "argv", [str(SCRIPT), "--require-source"]),
            patch.object(subprocess, "run", side_effect=AssertionError("unexpected FFmpeg build")),
        ):
            FFMPEG.main()

    def test_ci_requires_both_source_files(self):
        for name in (FFMPEG.SOURCE_ARCHIVE, FFMPEG.SCRIPT.name):
            with self.subTest(name=name):
                path = self.source / name
                contents = path.read_bytes()
                path.unlink()
                self.assertFalse(FFMPEG.current(require_source=True))
                self.assertTrue(FFMPEG.current())
                path.write_bytes(b"bad cache entry")
                self.assertFalse(FFMPEG.current(require_source=True))
                path.write_bytes(contents)

    def test_cli_rebuilds_when_the_source_archive_is_missing(self):
        (self.source / FFMPEG.SOURCE_ARCHIVE).unlink()
        with (
            patch.object(sys, "argv", [str(SCRIPT), "--require-source"]),
            patch.object(subprocess, "run", side_effect=RuntimeError("start build")) as run,
            self.assertRaisesRegex(RuntimeError, "start build"),
        ):
            FFMPEG.main()
        run.assert_called_once()

    def test_nasm_download_has_hash_checked_mirrors(self):
        script = (SCRIPT.parent / "build-ffmpeg.sh").read_text(encoding="utf-8")
        self.assertIn("1412a1c760bbd05db026b6c0d1657affd6631cd0a63cddb6f73cc6d4aa616148", script)
        self.assertIn("mirror.sobukus.de/files/src/nasm/nasm-2.16.03.tar.xz", script)
        self.assertIn("sources.voidlinux.org/nasm-2.16.03/nasm-2.16.03.tar.xz", script)
        self.assertIn('echo "$sha  $file.part" | sha256sum -c --quiet', script)

    def test_zig_download_uses_pinned_checksum_and_community_mirrors(self):
        script = (SCRIPT.parent / "build-ffmpeg.sh").read_text(encoding="utf-8")
        self.assertIn("1cbe9df9f27e6b78d14ccbca43b6703a404ef79ef1c463de901d7f088d4e2026", script)
        self.assertIn("pkg.hexops.org/zig/zig-x86_64-linux-0.17.0.tar.xz", script)
        self.assertIn("zig.linus.dev/zig/zig-x86_64-linux-0.17.0.tar.xz", script)
        self.assertIn("zigmirror.hryx.net/zig/zig-x86_64-linux-0.17.0.tar.xz", script)
        self.assertIn('echo "$sha  $file.part" | sha256sum -c --quiet', script)

    def test_download_helper_tries_primary_before_fallback_mirrors(self):
        script = (SCRIPT.parent / "build-ffmpeg.sh").read_text(encoding="utf-8")
        self.assertIn('local primary="$1" sha="$2" file="$3" url', script)
        self.assertIn('for url in "$primary" "$@"; do', script)
        self.assertIn('echo "$sha  $file.part" | sha256sum -c --quiet', script)

    def test_ffmpeg_source_download_has_checksum_verified_mirrors(self):
        script = (SCRIPT.parent / "build-ffmpeg.sh").read_text(encoding="utf-8")
        self.assertIn("8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e", script)
        self.assertIn("fossies.org/linux/misc/ffmpeg-9.0.2.tar.xz", script)
        self.assertIn("mirrors.omnios.org/ffmpeg/ffmpeg-9.0.2.tar.xz", script)
        self.assertIn("mirror.csclub.uwaterloo.ca/slackware/slackware64-current/source/l/ffmpeg/ffmpeg-9.0.2.tar.xz", script)
        self.assertIn('echo "$sha  $file.part" | sha256sum -c --quiet', script)

    def test_changed_dll_or_bad_manifest_invalidates_the_cache(self):
        path = self.output / FFMPEG.DLLS[0]
        contents = path.read_bytes()
        path.write_bytes(b"corrupt")
        self.assertFalse(FFMPEG.current(require_source=True))
        path.write_bytes(contents)
        self.manifest.write_text("{", encoding="utf-8")
        self.assertFalse(FFMPEG.current(require_source=True))
