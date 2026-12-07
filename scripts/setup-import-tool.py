"""Build the package extractor and bundle its matching .NET runtime."""
import hashlib
import json
import os
import sys
from pathlib import Path
import shutil
import subprocess
import tempfile
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "toolchain/import-native/Program.cs"
COMPILE = ROOT / "scripts/compile-import-tool.ps1"
DEST = ROOT / "tools/mk8-import"
WINDOWS = os.name == "nt"
MACOS = sys.platform == "darwin"
DOTNET = "dotnet.exe" if WINDOWS else "dotnet"
LIBHAC_SHA256 = "bbbdba4ed64bd117e3f2631d0e33ebf9b6d6ae518d4a800a180768ce1a76a5a5"
LIBHAC_URL = "https://api.nuget.org/v3-flatcontainer/libhac/0.18.0/libhac.0.18.0.nupkg"


def dotnet_engine(dotnet):
    """Return the actual .NET installation root, not a package manager's command shim folder."""
    configured = os.environ.get("DOTNET_ROOT")
    return Path(configured).expanduser().resolve() if configured else Path(dotnet).resolve().parent


def dotnet_license(engine, name, *, macos=MACOS, windows=WINDOWS):
    """Find the .NET license files in the SDK root or the package manager's documentation folder."""
    candidates = [engine / name]
    if macos:
        prefix = engine.parent.parent
        for package in ("dotnet-sdk", "dotnet-runtime", "dotnet"):
            candidates.append(prefix / "info/licenses" / package / name)
        # Micromamba keeps each downloaded conda package, including its
        # about/license metadata, in the root-prefix package cache. Those
        # info/licenses files are not copied into the active environment.
        mamba_root = os.environ.get("MAMBA_ROOT_PREFIX")
        if mamba_root:
            package_cache = Path(mamba_root).expanduser() / "pkgs"
            for package in ("dotnet-sdk", "dotnet-runtime", "dotnet"):
                for pattern in (
                    f"{package}-*/info/licenses/{package}/{name}",
                    f"{package}-*/info/licenses/{name}",
                ):
                    candidates.extend(sorted(package_cache.glob(pattern), reverse=True))
        candidates.extend((
            prefix / "share/licenses/dotnet" / name,
            prefix / "share/doc/dotnet" / name,
        ))
        if name == "ThirdPartyNotices.txt":
            candidates.append(ROOT / "licenses/third-party/dotnet/THIRD-PARTY-NOTICES.TXT")
    elif not windows:
        candidates.append(Path("/usr/share/licenses/dotnet-host") / name)
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise ValueError(f"The .NET license file is missing: {name}")


def main():
    dll = DEST / "mk8-import.dll"
    receipt = DEST / "build-sha256.txt"
    identity = hashlib.sha256(Path(__file__).read_bytes() + SOURCE.read_bytes() + COMPILE.read_bytes()).hexdigest()
    if dll.is_file() and receipt.is_file() and receipt.read_text().split() == [
        identity, hashlib.sha256(dll.read_bytes()).hexdigest()
    ] and (DEST / "dotnet" / DOTNET).is_file():
        return
    pwsh = os.environ.get("MK8_IMPORT_PWSH") or shutil.which("pwsh")
    configured_root = os.environ.get("DOTNET_ROOT")
    dotnet = str(Path(configured_root).expanduser() / DOTNET) if configured_root else shutil.which("dotnet")
    if not dotnet or (WINDOWS and not pwsh):
        raise ValueError("A .NET 10 SDK/runtime is required (PowerShell 7 on Windows).")
    engine = dotnet_engine(dotnet)
    if not (engine / "shared/Microsoft.NETCore.App").is_dir():
        raise ValueError(f"The .NET runtime root is missing or incomplete: {engine}")
    if not (engine / DOTNET).is_file():
        raise ValueError(f"The .NET host executable is missing from the runtime root: {engine / DOTNET}")
    shared = engine / "shared/Microsoft.NETCore.App"
    runtime = max((p for p in shared.glob("10.0.*") if p.name.replace(".", "").isdigit()),
                  key=lambda p: tuple(map(int, p.name.split("."))), default=None)
    hostfxr = "hostfxr.dll" if WINDOWS else "libhostfxr.dylib" if MACOS else "libhostfxr.so"
    if runtime is None or not (engine / "host/fxr" / runtime.name / hostfxr).is_file():
        raise ValueError("The .NET 10 runtime is incomplete for this platform.")
    with tempfile.TemporaryDirectory(prefix="mk8-import-build-") as temp:
        work = Path(temp)
        package = ROOT / "local/libhac-import/libhac.0.18.0.nupkg"
        if not package.is_file():
            package = work / "libhac.nupkg"
            subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location",
                            "--proto", "=https", "--max-time", "90", "-o", str(package), LIBHAC_URL], check=True)
        if hashlib.sha256(package.read_bytes()).hexdigest() != LIBHAC_SHA256:
            raise ValueError("The LibHac package SHA-256 does not match the pinned version.")
        lib = work / "LibHac.dll"
        with ZipFile(package) as archive:
            lib.write_bytes(archive.read("lib/net7.0/LibHac.dll"))
        built = work / dll.name
        if WINDOWS:
            subprocess.run([pwsh, "-NoProfile", "-NonInteractive", "-File", COMPILE,
                            "-Source", SOURCE, "-Runtime", runtime, "-LibHac", lib, "-Output", built], check=True)
        else:
            sdk = max((engine / "sdk").glob("10.0.*/Roslyn/bincore/csc.dll"),
                      key=lambda p: tuple(map(int, p.parents[2].name.split("."))), default=None)
            refs = engine / "packs/Microsoft.NETCore.App.Ref" / runtime.name / "ref/net10.0"
            if not sdk or not refs.is_dir():
                raise ValueError("The .NET 10 SDK compiler or reference pack is missing.")
            subprocess.run([dotnet, sdk, "-nologo", "-nostdlib+", "-target:exe", "-optimize+",
                            f"-out:{built}", f"-r:{lib}", *[f"-r:{p}" for p in sorted(refs.glob("*.dll"))],
                            SOURCE], check=True)
        DEST.mkdir(parents=True, exist_ok=True)
        bundle = DEST / "dotnet"
        bundle.mkdir(exist_ok=True)
        for name in (DOTNET, "LICENSE.txt", "ThirdPartyNotices.txt"):
            source = engine / name if name == DOTNET else dotnet_license(engine, name)
            shutil.copy2(source, bundle / name)
        for folder in (runtime, engine / "host/fxr" / runtime.name):
            shutil.copytree(folder, bundle / folder.relative_to(engine), dirs_exist_ok=True)
        shutil.copyfile(lib, DEST / lib.name)
        shutil.copyfile(built, dll)
        (DEST / "mk8-import.runtimeconfig.json").write_text(json.dumps({"runtimeOptions": {
            "tfm": "net10.0", "rollForward": "Disable",
            "framework": {"name": "Microsoft.NETCore.App", "version": runtime.name}
        }}), encoding="utf-8")
        receipt.write_text(identity + "\n" + hashlib.sha256(dll.read_bytes()).hexdigest() + "\n")
    print("Package importer is ready.", flush=True)


if __name__ == "__main__":
    main()
