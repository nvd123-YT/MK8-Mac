"""Install and verify the Apple Silicon macOS build dependencies."""
import argparse
import os
import platform
from pathlib import Path
import shutil
import subprocess
import sys

from downloads import fetch

ROOT = Path(__file__).resolve().parents[1]
TOOLS = Path(os.environ.get("MK8_NATIVE_TOOLS") or ROOT / "local/native-tools")
SDK = TOOLS / "macos-sdk"
VMA_PACKAGE = "mingw-w64-ucrt-x86_64-vulkan-memory-allocator-3.4.0-1-any.pkg.tar.zst"
VMA_SHA256 = "44c81162337915afecda3185f66fd98268a54454580b2717080c9dfef57fe781"
VMA_URL = "https://repo.msys2.org/mingw/ucrt64/" + VMA_PACKAGE

MICROMAMBA_URL = (
    "https://github.com/mamba-org/micromamba-releases/releases/download/"
    "2.10.0-0/micromamba-osx-arm64"
)
MICROMAMBA_SHA256 = "c547639f5caf742236641c362746abb4a3505774753ecd08fe341643670c4c01"
MACOS_ENV = TOOLS / "macos-env"
DOTNET = MACOS_ENV / "lib/dotnet"
MICROMAMBA = TOOLS / "bin/micromamba"
MICROMAMBA_ROOT = TOOLS / "micromamba-root"
CONDA_PACKAGES = (
    "python=3.12",
    "dotnet-sdk=10.0.401",
    "sdl3=3.4.18",
    "shaderc=2026.3",
    "ffmpeg=8.1.2=*_lgpl_*",
    "libvulkan-loader=1.4.357.0",
    "libvulkan-headers=1.4.357.0",
    "moltenvk=1.4.2",
    "pkgconf",
    "zstd",
    "cmake",
    "ninja",
)
PKG_CONFIG_PACKAGES = ("sdl3", "shaderc", "libavformat", "libavcodec", "libavutil", "libswscale")


def tool_environment():
    """Build commands use only the private user-space prefix created by micromamba."""
    env = dict(os.environ)
    env["MK8_NATIVE_TOOLS"] = str(TOOLS)
    env["MK8_MACOS_PREFIX"] = str(MACOS_ENV)
    env["DOTNET_ROOT"] = str(DOTNET)
    env["MAMBA_ROOT_PREFIX"] = str(MICROMAMBA_ROOT)
    env["PATH"] = os.pathsep.join((str(MACOS_ENV / "bin"), str(DOTNET), env.get("PATH", "")))
    paths = [MACOS_ENV / "lib/pkgconfig", MACOS_ENV / "share/pkgconfig"]
    if env.get("PKG_CONFIG_PATH"):
        paths.append(Path(env["PKG_CONFIG_PATH"]))
    env["PKG_CONFIG_PATH"] = os.pathsep.join(map(str, paths))
    env["DOTNET_CLI_TELEMETRY_OPTOUT"] = "1"
    env["DOTNET_SKIP_FIRST_TIME_EXPERIENCE"] = "1"
    env["DOTNET_NOLOGO"] = "1"
    return env


def ensure_micromamba():
    """Download the pinned standalone ARM64 executable; install nothing system-wide."""
    MICROMAMBA.parent.mkdir(parents=True, exist_ok=True)
    fetch(MICROMAMBA_URL, MICROMAMBA, sha256=MICROMAMBA_SHA256)
    MICROMAMBA.chmod(0o755)
    subprocess.run([MICROMAMBA, "--version"], check=True, capture_output=True, text=True)


def ensure_package_environment():
    """Create or repair all native dependencies under the user's writable data folder."""
    ensure_micromamba()
    TOOLS.mkdir(parents=True, exist_ok=True)
    command = [
        str(MICROMAMBA),
        "install" if (MACOS_ENV / "conda-meta").is_dir() else "create",
        "--yes", "--root-prefix", str(MICROMAMBA_ROOT),
        "--prefix", str(MACOS_ENV), "--channel", "conda-forge",
        "--strict-channel-priority", *CONDA_PACKAGES,
    ]
    print("Preparing the private Apple Silicon toolchain (no Homebrew or admin access required).", flush=True)
    subprocess.run(command, cwd=ROOT, env=tool_environment(), check=True)


def dotnet_root(prefix=None):
    """The conda-forge .NET 10 SDK installs its host, runtimes and SDK in lib/dotnet."""
    return Path(prefix or MACOS_ENV) / "lib/dotnet"


def python312():
    """Return the private CPython 3.12 ARM64 interpreter after checking it executes."""
    candidate = MACOS_ENV / "bin/python3.12"
    result = subprocess.run(
        [candidate, "-I", "-c",
         "import platform,struct,sys; print(sys.version_info[:2],struct.calcsize('P'),platform.machine())"],
        capture_output=True, text=True, check=True, timeout=15, env=tool_environment(),
    )
    output = result.stdout.lower()
    if "(3, 12) 8 arm64" not in output and "(3, 12) 8 aarch64" not in output:
        raise ValueError(f"Private CPython 3.12 ARM64 is unavailable: {result.stdout.strip()}")
    return candidate


def install_vma_header():
    archive = fetch(VMA_URL, TOOLS / VMA_PACKAGE, sha256=VMA_SHA256)
    decompressed = subprocess.run(
        [MACOS_ENV / "bin/zstd", "-dc", str(archive)],
        check=True, capture_output=True, env=tool_environment(),
    ).stdout
    header = subprocess.run(
        ["tar", "-xOf", "-", "ucrt64/include/vma/vk_mem_alloc.h"],
        input=decompressed, check=True, capture_output=True,
    ).stdout
    if not header.startswith(b"//") or b"Vulkan Memory Allocator" not in header[:4096]:
        raise ValueError("The verified Vulkan Memory Allocator header has an unexpected format.")
    include = SDK / "include"
    include.mkdir(parents=True, exist_ok=True)
    pending = include / "vk_mem_alloc.h.pending"
    pending.write_bytes(header)
    pending.replace(include / "vk_mem_alloc.h")


def link_tool(source, destination):
    if not source.is_file():
        raise ValueError(f"Required macOS library is missing: {source}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_symlink() and destination.resolve() == source.resolve():
        return
    if destination.exists() or destination.is_symlink():
        destination.unlink()
    destination.symlink_to(source.resolve())


def sdk_roots():
    roots = []
    if os.environ.get("VULKAN_SDK"):
        roots.append(Path(os.environ["VULKAN_SDK"]))
    roots.extend(sorted(Path.home().glob("VulkanSDK/*"), reverse=True))
    roots.append(Path("/nonexistent"))
    return tuple(dict.fromkeys(roots))


def driver_candidates(prefix):
    candidates = []
    for root in sdk_roots():
        candidates.append(root / "macOS/share/vulkan/icd.d/KosmicKrisp_icd.json")
    candidates.append(Path("/usr/local/share/vulkan/icd.d/KosmicKrisp_icd.json"))
    for name in ("KosmicKrisp_icd.json", "MoltenVK_icd.json"):
        candidates.extend((
            prefix / "share/vulkan/icd.d" / name,
            prefix / "etc/vulkan/icd.d" / name,
        ))
    for root in sdk_roots():
        candidates.append(root / "macOS/share/vulkan/icd.d/MoltenVK_icd.json")
    candidates.append(Path("/usr/local/share/vulkan/icd.d/MoltenVK_icd.json"))
    return candidates


def configure_sdk():
    prefix = MACOS_ENV
    loader_candidates = []
    for root in sdk_roots():
        loader_candidates.extend((
            root / "macOS/lib/libvulkan.1.dylib",
            root / "macOS/lib/libvulkan.dylib",
        ))
    loader_candidates.extend(sorted((prefix / "lib").glob("libvulkan*.dylib")))
    loader = next((path for path in loader_candidates if path.is_file()), None)
    if loader is None:
        raise ValueError("The private Vulkan loader is missing; rerun Tools to repair the macOS environment.")
    lib = SDK / "lib"
    lib.mkdir(parents=True, exist_ok=True)
    link_tool(loader, lib / "libvulkan.dylib")

    sdl_candidates = sorted((prefix / "lib").glob("libSDL3*.dylib"))
    sdl = next((path for path in sdl_candidates if path.name == "libSDL3.dylib"), None)
    if sdl is None:
        sdl = next(iter(sdl_candidates), None)
    if sdl is None:
        raise ValueError("The private SDL3 dylib is missing; rerun Tools to repair the macOS environment.")
    link_tool(sdl, lib / "libSDL3.dylib")

    driver = next((path for path in driver_candidates(prefix) if path.is_file()), None)
    if driver is None:
        raise ValueError(
            "No Vulkan driver ICD was found. The private MoltenVK package or the LunarG SDK's "
            "KosmicKrisp driver is required."
        )
    (SDK / "vulkan-driver.path").write_text(str(driver.resolve()) + "\n", encoding="utf-8")
    (SDK / "vulkan-driver.name").write_text(
        "KosmicKrisp" if "KosmicKrisp" in driver.name else "MoltenVK", encoding="utf-8"
    )
    (SDK / "macos-prefix.path").write_text(str(prefix.resolve()) + "\n", encoding="utf-8")


def check_dependencies():
    if sys.platform != "darwin" or platform.machine().lower() not in ("arm64", "aarch64"):
        raise ValueError("This target is native Apple Silicon only; build it on an arm64 macOS machine.")
    env = tool_environment()
    for command in ("clang", "clang++", "pkg-config", "curl", "tar", "zstd", "cmake", "ninja"):
        if not shutil.which(command, path=env["PATH"]):
            raise ValueError(f"Required command is missing: {command}")
    if not (SDK / "include/vk_mem_alloc.h").is_file():
        raise ValueError("Vulkan Memory Allocator header is missing; run Tools again.")
    if not (SDK / "lib/libvulkan.dylib").is_file() or not (SDK / "lib/libSDL3.dylib").is_file():
        raise ValueError("Vulkan loader or SDL3 is missing; run Tools again.")
    driver_file = SDK / "vulkan-driver.path"
    driver = Path(driver_file.read_text(encoding="utf-8").strip()) if driver_file.is_file() else None
    if driver is None or not driver.is_file():
        raise ValueError("Vulkan driver ICD is missing; rerun Tools and repair the private toolchain.")
    subprocess.run(
        ["pkg-config", "--print-errors", "--exists", *PKG_CONFIG_PACKAGES],
        env=env, check=True,
    )
    python312()
    engine = dotnet_root()
    dotnet = engine / "dotnet"
    if not dotnet.is_file():
        raise ValueError(f"Private .NET 10 host executable was not found: {dotnet}")
    if not (engine / "host/fxr").is_dir() or not (engine / "shared/Microsoft.NETCore.App").is_dir():
        raise ValueError(f"Private .NET runtime files were not found under {engine}.")
    runtimes = subprocess.check_output(
        [str(dotnet), "--list-runtimes"], text=True, stderr=subprocess.STDOUT, env=env
    )
    if "Microsoft.NETCore.App 10.0." not in runtimes:
        raise ValueError(".NET 10 ARM64 runtime is required in the private macOS toolchain.")
    sdk = subprocess.check_output([str(dotnet), "--version"], text=True, env=env).strip()
    if not sdk.startswith("10.0."):
        raise ValueError(f".NET 10 SDK is required; the private environment reports {sdk}.")


def setup():
    TOOLS.mkdir(parents=True, exist_ok=True)
    ensure_package_environment()
    env = tool_environment()
    check_python = python312()
    configure_sdk()
    install_vma_header()
    local_python = ROOT / "local/python/bin/python"
    if not local_python.is_file():
        subprocess.run(
            [check_python, "-I", "-m", "venv", ROOT / "local/python"],
            cwd=ROOT, env=env, check=True,
        )
    env["PATH"] = os.pathsep.join((str(ROOT / "local/python/bin"), env["PATH"]))
    subprocess.run(
        [local_python, "-I", "-m", "pip", "--isolated", "install", "--only-binary=:all:",
         "--require-hashes", "-r", ROOT / "upstream/smm2recomp/recomp/tools/requirements-gen.txt",
         "-r", ROOT / "toolchain/requirements-host.txt"],
        cwd=ROOT, env=env, check=True,
    )
    subprocess.run(
        [local_python, ROOT / "scripts/setup-import-tool.py"],
        cwd=ROOT, env=env, check=True,
    )
    check_dependencies()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.check:
        check_dependencies()
    else:
        setup()


if __name__ == "__main__":
    main()
