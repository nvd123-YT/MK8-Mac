"""macOS release packaging command regressions."""
import runpy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
RELEASE = runpy.run_path(str(ROOT / "scripts/release-macos.py"))


class MacOSReleaseTests(unittest.TestCase):
    def test_public_v1_0_tag_matches_required_cargo_semver(self):
        self.assertTrue(RELEASE["release_tag_matches"]("v1.0", "1.0.0"))
        self.assertTrue(RELEASE["release_tag_matches"]("v1.0.0", "1.0.0"))
        self.assertFalse(RELEASE["release_tag_matches"]("v0.7.2", "1.0.0"))

    def test_lipo_receives_the_binary_before_verify_arch_operation(self):
        binary = ROOT / "target/portable/Launcher"
        with patch.object(RELEASE["subprocess"], "run") as run:
            RELEASE["verify_arm64_launcher"](binary)
        run.assert_called_once_with(
            ["lipo", str(binary), "-verify_arch", "arm64"],
            check=True,
        )


if __name__ == "__main__":
    unittest.main()
