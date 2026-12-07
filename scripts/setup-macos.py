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
BREW_PACKAGES = (
    "sdl3",
    "shaderc",
    "ffmpeg",
    "molten-vk",
    "vulkan-loader",
    "vulkan-headers",
    "pkgconf",
    "zstd",
    "python@3.12",
    "dotnet",
)
PKG_CONFIG_PACKAGES = ("sdl3", "shaderc", "libavformat", "libavcodec", "libavutil", "libswscale")
BREW_FORMULAE = ("sdl3", "shaderc", "ffmpeg", "vulkan-loader", "molten-vk")


def brew():
    configured = os.environ.get("MK8_BREW")
    candidates = [configured, shutil.which("brew"), "/opt/homebrew/bin/brew", "/usr/local/bin/brew"]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    raise ValueError("Homebrew is required. Install Homebrew, reopen the launcher, then run Tools again.")


def brew_prefix():
    return Path(subprocess.check_output([brew(), "--prefix"], text=True).strip())


def dotnet_root(prefix=None):
    """Homebrew's command shim is in bin; the SDK/runtime live under opt/dotnet/libexec."""
    return (prefix or brew_prefix()) / "opt/dotnet/libexec"


def python312():
    candidates = [
        Path(shutil.which("python3.12") or "/nonexistent"),
        brew_prefix() / "opt/python@3.12/bin/python3.12",
        brew_prefix() / "bin/python3.12",
    ]
    for candidate in candidates:
        try:
            result = subprocess.run(
                [candidate, "-I", "-c", "import sys,struct; print(sys.version_info[:2],struct.calcsize('P'))"],
                capture_output=True, text=True, check=True, timeout=10,
            )
            if "(3, 12) 8" in result.stdout:
                return candidate
        except (OSError, subprocess.SubprocessError):
            pass
    raise ValueError("CPython 3.12 arm64 was not found after installing python@3.12.")


def ensure_brew_packages():
    missing = []
    for package in BREW_PACKAGES:
        result = subprocess.run([brew(), "list", "--versions", package],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if result.returncode:
            missing.append(package)
    if missing:
        print("Installing macOS build dependencies: " + ", ".join(missing), flush=True)
        subprocess.run([brew(), "install", *missing], check=True)


def install_vma_header():
    archive = fetch(VMA_URL, TOOLS / VMA_PACKAGE, sha256=VMA_SHA256)
    decompressed = subprocess.run(["zstd", "-dc", str(archive)], check=True, capture_output=True).stdout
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
    roots = sdk_roots()
    candidates = []
    for root in roots:
        candidates.append(root / "macOS/share/vulkan/icd.d/KosmicKrisp_icd.json")
    candidates.extend((
        Path("/usr/local/share/vulkan/icd.d/KosmicKrisp_icd.json"),
        prefix / "etc/vulkan/icd.d/KosmicKrisp_icd.json",
        prefix / "share/vulkan/icd.d/KosmicKrisp_icd.json",
    ))
    for root in roots:
        candidates.append(root / "macOS/share/vulkan/icd.d/MoltenVK_icd.json")
    candidates.extend((
        Path("/usr/local/share/vulkan/icd.d/MoltenVK_icd.json"),
        prefix / "etc/vulkan/icd.d/MoltenVK_icd.json",
        prefix / "share/vulkan/icd.d/MoltenVK_icd.json",
    ))
    return candidates


def configure_sdk():
    prefix = brew_prefix()
    loader_candidates = []
    for root in sdk_roots():
        loader_candidates.extend((root / "macOS/lib/libvulkan.1.dylib", root / "macOS/lib/libvulkan.dylib"))
    loader_candidates.extend((
        prefix / "lib/libvulkan.dylib",
        Path("/usr/local/lib/libvulkan.1.dylib"),
        Path("/usr/local/lib/libvulkan.dylib"),
    ))
    loader = next((path for path in loader_candidates if path.is_file()), None)
    if loader is None:
        raise ValueError("A Vulkan loader was not found. Install the LunarG Vulkan SDK or Homebrew vulkan-loader.")
    lib = SDK / "lib"
    lib.mkdir(parents=True, exist_ok=True)
    link_tool(loader, lib / "libvulkan.dylib")

    sdl_candidates = sorted((prefix / "lib").glob("libSDL3*.dylib"))
    sdl = next((path for path in sdl_candidates if path.name == "libSDL3.dylib"), None)
    if sdl is None:
        sdl = next(iter(sdl_candidates), None)
    if sdl is None:
        raise ValueError("Homebrew SDL3 dylib was not found.")
    link_tool(sdl, lib / "libSDL3.dylib")

    driver = next((path for path in driver_candidates(prefix) if path.is_file()), None)
    if driver is None:
        raise ValueError(
            "No Vulkan driver ICD was found. Install the LunarG Vulkan SDK (KosmicKrisp is preferred) "
            "or install Homebrew molten-vk for the MoltenVK fallback."
        )
    (SDK / "vulkan-driver.path").write_text(str(driver.resolve()) + "\n", encoding="utf-8")
    (SDK / "vulkan-driver.name").write_text(
        "KosmicKrisp" if "KosmicKrisp" in driver.name else "MoltenVK", encoding="utf-8"
    )
    (SDK / "homebrew-prefix.path").write_text(str(prefix.resolve()) + "\n", encoding="utf-8")


def check_dependencies():
    if sys.platform != "darwin" or platform.machine().lower() not in ("arm64", "aarch64"):
        raise ValueError("This target is native Apple Silicon only; build it on an arm64 macOS machine.")
    prefix = brew_prefix()
    os.environ["PATH"] = os.pathsep.join(
        (str(prefix / "bin"), str(prefix / "sbin"), os.environ.get("PATH", ""))
    )
    for command in ("clang", "clang++", "pkg-config", "curl", "tar", "zstd"):
        if not shutil.which(command):
            raise ValueError(f"Required command is missing: {command}")
    if not (SDK / "include/vk_mem_alloc.h").is_file():
        raise ValueError("Vulkan Memory Allocator header is missing; run Tools again.")
    if not (SDK / "lib/libvulkan.dylib").is_file() or not (SDK / "lib/libSDL3.dylib").is_file():
        raise ValueError("Vulkan loader or SDL3 is missing; run Tools again.")
    driver_file = SDK / "vulkan-driver.path"
    driver = Path(driver_file.read_text(encoding="utf-8").strip()) if driver_file.is_file() else None
    if driver is None or not driver.is_file():
        raise ValueError("Vulkan driver ICD is missing; rerun Tools and install KosmicKrisp or MoltenVK.")
    env = dict(os.environ)
    pkg_path = [prefix / "lib/pkgconfig", prefix / "share/pkgconfig"]
    pkg_path.extend(
        prefix / "opt" / name / "lib/pkgconfig"
        for name in BREW_FORMULAE
        if (prefix / "opt" / name / "lib/pkgconfig").is_dir()
    )
    if env.get("PKG_CONFIG_PATH"):
        pkg_path.append(Path(env["PKG_CONFIG_PATH"]))
    env["PKG_CONFIG_PATH"] = os.pathsep.join(str(path) for path in pkg_path)
    subprocess.run(["pkg-config", "--print-errors", "--exists", *PKG_CONFIG_PACKAGES],
                   env=env, check=True)
    if not (prefix / "opt/python@3.12/bin/python3.12").is_file():
        python312()
    engine = dotnet_root(prefix)
    if not (engine / "dotnet").is_file():
        raise ValueError(f"Homebrew .NET host executable was not found: {engine / 'dotnet'}")
    if not (engine / "host/fxr").is_dir() or not (engine / "shared/Microsoft.NETCore.App").is_dir():
        raise ValueError(f"Homebrew .NET runtime files were not found under {engine}.")
    os.environ["DOTNET_ROOT"] = str(engine)
    dotnet = shutil.which("dotnet") or str(engine / "dotnet")
    runtimes = subprocess.check_output(
        [dotnet, "--list-runtimes"], text=True, stderr=subprocess.STDOUT, env=os.environ.copy()
    )
    if "Microsoft.NETCore.App 10.0." not in runtimes:
        raise ValueError(".NET 10 arm64 runtime is required. Install the Homebrew dotnet formula.")


def setup():
    ensure_brew_packages()
    check_python = python312()
    TOOLS.mkdir(parents=True, exist_ok=True)
    configure_sdk()
    install_vma_header()
    prefix = brew_prefix()
    engine = dotnet_root(prefix)
    if not (engine / "dotnet").is_file():
        raise ValueError(f"Homebrew .NET host executable was not found: {engine / 'dotnet'}")
    env = dict(os.environ, MK8_NATIVE_TOOLS=str(TOOLS), DOTNET_ROOT=str(engine))
    python_env = TOOLS / "python-env"
    del python_env  # The project's shared venv lives under local/python.
    local_python = ROOT / "local/python/bin/python"
    if not local_python.is_file():
        subprocess.run([check_python, "-I", "-m", "venv", ROOT / "local/python"], check=True)
    subprocess.run(
        [local_python, "-I", "-m", "pip", "--isolated", "install", "--only-binary=:all:",
         "--require-hashes", "-r", ROOT / "upstream/smm2recomp/recomp/tools/requirements-gen.txt",
         "-r", ROOT / "toolchain/requirements-host.txt"],
        cwd=ROOT, env=env, check=True,
    )
    subprocess.run([local_python, ROOT / "scripts/setup-import-tool.py"], cwd=ROOT, env=env, check=True)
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
