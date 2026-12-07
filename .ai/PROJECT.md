# MK8-online project context

- Repository: nvd123-YT/MK8-Mac (fork of the MK8-online project).
- Active task branch: `macos-arm64`; PR #2 targets `master`.
- Current coordinated candidate version: 0.7.2.
- Main layers: `apps/launcher` (Rust launcher and setup), `toolchain` (Python game/native build), `runtime/mk8` and pinned upstream sources, `scripts` (setup/package/release), `tests`, `.github/workflows`.
- macOS target is native Apple Silicon (`arm64-apple-darwin`) and remains experimental until validated on physical hardware.
- User constraints for macOS: no Homebrew, no sudo, no admin access, and no full Xcode installation. Apple's Command Line Tools are available; native clang/SDK and codesign are supplied by Apple. Do not add Homebrew as a prerequisite.
- First-run macOS tools must stay in the user's writable application data directory; do not install dependencies system-wide.
- Preserve game files, user saves and private content. Never put game files, keys or user data in the repository or logs.
- Keep English and Brazilian Portuguese documentation synchronized.
