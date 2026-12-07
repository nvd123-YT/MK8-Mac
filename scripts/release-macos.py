"""Build an Apple Silicon .app and drag-install DMG."""
import argparse
import json
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile

from package_guard import ForbiddenArtifact, audit_archive, audit_tree
from release import DIST, ROOT, TARGET, TAURI, VERSION, sha256, workspace_version, release_tag_matches

PAYLOAD = TARGET / "portable/launcher-source.zip"
LAUNCHER = TARGET / "portable/Launcher"
ICON = ROOT / "apps/launcher/icons/icon.png"
NOTES = ROOT / "docs/releases"
IDENTIFIER = "io.github.mk8online.launcher"


def make_icon(resources):
    iconset = resources / "AppIcon.iconset"
    iconset.mkdir(parents=True)
    sizes = (
        (16, "icon_16x16.png"),
        (32, "icon_16x16@2x.png"),
        (32, "icon_32x32.png"),
        (64, "icon_32x32@2x.png"),
        (128, "icon_128x128.png"),
        (256, "icon_128x128@2x.png"),
        (256, "icon_256x256.png"),
        (512, "icon_256x256@2x.png"),
        (512, "icon_512x512.png"),
        (1024, "icon_512x512@2x.png"),
    )
    for size, filename in sizes:
        subprocess.run(
            ["sips", "-s", "format", "png", "-z", str(size), str(size), str(ICON),
             "--out", str(iconset / filename)],
            check=True, stdout=subprocess.DEVNULL,
        )
    subprocess.run(
        ["iconutil", "-c", "icns", str(iconset), "-o", str(resources / "AppIcon.icns")],
        check=True,
    )
    shutil.rmtree(iconset)


def app_bundle(binary, destination, version):
    app = destination / "MK8-online.app"
    contents = app / "Contents"
    executable = contents / "MacOS" / "Launcher"
    resources = contents / "Resources"
    resources.mkdir(parents=True)
    executable.parent.mkdir(parents=True)
    shutil.copy2(binary, executable)
    executable.chmod(0o755)
    make_icon(resources)
    (contents / "PkgInfo").write_bytes(b"APPL????")
    (resources / "README.txt").write_text(
        "MK8-online for Apple Silicon\n\n"
        "Drag MK8-online.app into Applications, then open it. On first launch, use Install → Game files "
        "to select your own base game, 4.0.1 update and prod.keys. Choose Prepare game to compile locally.\n\n"
        "The first Tools setup downloads a private Apple Silicon toolchain into the user's data folder. "
        "Homebrew and administrator access are not required. The LunarG Vulkan SDK's KosmicKrisp driver "
        "is preferred when installed; otherwise the private MoltenVK package is used. "
        "The launcher never includes game files or keys.\n\n"
        "This automated build is ad-hoc signed and not notarized. macOS may require Control-click → Open "
        "the first time.\n",
        encoding="utf-8",
    )
    info = {
        "CFBundleDevelopmentRegion": "en",
        "CFBundleExecutable": "Launcher",
        "CFBundleIconFile": "AppIcon.icns",
        "CFBundleIdentifier": IDENTIFIER,
        "CFBundleInfoDictionaryVersion": "6.0",
        "CFBundleName": "MK8-online",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": version,
        "CFBundleVersion": version,
        "CFBundleSignature": "????",
        "CFBundleSupportedPlatforms": ["MacOSX"],
        "LSMinimumSystemVersion": "14.0",
        "LSMinimumSystemVersionByArchitecture": {"arm64": "14.0"},
        "LSApplicationCategoryType": "public.app-category.games",
        "NSHighResolutionCapable": True,
        "NSSupportsAutomaticGraphicsSwitching": True,
        "NSPrincipalClass": "NSApplication",
    }
    with (contents / "Info.plist").open("wb") as output:
        plistlib.dump(info, output, fmt=plistlib.FMT_XML, sort_keys=True)
    shutil.copyfile(ROOT / "LICENSE", resources / "LICENSE")
    subprocess.run(["codesign", "--force", "--deep", "--sign", "-", "--timestamp=none", str(app)], check=True)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)
    return app


def audit_release(app):
    try:
        audit_tree(app)
        if not PAYLOAD.is_file():
            raise ForbiddenArtifact(f"embedded source payload not found: {PAYLOAD}")
        audit_archive(PAYLOAD)
    except ForbiddenArtifact as error:
        raise SystemExit(f"Release blocked: {error}") from error


def verify_arm64_launcher(binary):
    """Use Apple's lipo command syntax: input file first, then the operation and architecture."""
    subprocess.run(["lipo", str(binary), "-verify_arch", "arm64"], check=True)


def build(tag=None, skip_package=False):
    if sys.platform != "darwin" or __import__("platform").machine().lower() not in ("arm64", "aarch64"):
        raise SystemExit("Build macOS packages on an Apple Silicon macOS runner.")
    version = workspace_version()
    if (not VERSION.fullmatch(version)
            or json.loads(TAURI.read_text(encoding="utf-8"))["version"] != version
            or (tag and not release_tag_matches(tag, version))):
        raise SystemExit("Cargo.toml, tauri.conf.json and the release tag must agree.")
    if not skip_package:
        subprocess.run([sys.executable, ROOT / "scripts/package-launcher.py"], cwd=ROOT, check=True)
    if not LAUNCHER.is_file():
        raise SystemExit(f"Packaged launcher is missing: {LAUNCHER}")
    verify_arm64_launcher(LAUNCHER)
    DIST.mkdir(parents=True, exist_ok=True)
    basename = f"MK8-online-{version}-macos-arm64"
    with tempfile.TemporaryDirectory(prefix="mk8-macos-", dir=DIST) as scratch:
        scratch = Path(scratch)
        stage = scratch / "volume"
        stage.mkdir()
        app = app_bundle(LAUNCHER, stage, version)
        audit_release(app)
        applications = stage / "Applications"
        applications.symlink_to("/Applications", target_is_directory=True)
        dmg = DIST / f"{basename}.dmg"
        pending = dmg.with_suffix(".pending.dmg")
        subprocess.run(
            ["hdiutil", "create", "-ov", "-format", "UDZO", "-volname", "MK8-online",
             "-srcfolder", str(stage), str(pending)],
            check=True,
        )
        pending.replace(dmg)
    digest = sha256(dmg)
    (DIST / f"{dmg.name}.sha256").write_text(f"{digest}  {dmg.name}\n", encoding="ascii")
    written = NOTES / f"{version}.md"
    title, body = f"MK8-online {version}", ""
    if written.is_file():
        first, _, rest = written.read_text(encoding="utf-8").partition("\n")
        if not first.startswith("# "):
            raise SystemExit(f"{written}: the first line must be '# <release title>'")
        title, body = first[2:].strip(), rest.strip() + "\n\n---\n\n"
    (DIST / "release-title.txt").write_text(title + "\n", encoding="utf-8")
    (DIST / "release-notes.md").write_text(
        body
        + "## Checksums\n\n"
        + "SHA-256 files accompany each download.\n\n"
        + "| macOS Apple Silicon | SHA-256 |\n| --- | --- |\n"
        + f"| `{dmg.name}` | `{digest}` |\n",
        encoding="utf-8",
    )
    print(f"{dmg}\n{digest}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", help="verify the package version against the release tag")
    parser.add_argument("--skip-package", action="store_true", help="reuse target/portable/Launcher")
    args = parser.parse_args()
    build(args.tag, args.skip_package)
