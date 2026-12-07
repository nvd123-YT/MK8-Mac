//! Single Tauri context expansion shared by the launcher and the standalone guide.
//!
//! Keeping one `generate_context!` invocation avoids duplicate embedded Info.plist symbols
//! when both builders are linked into the same macOS executable.
pub fn generate() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}
