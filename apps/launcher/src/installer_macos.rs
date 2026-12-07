use std::path::Path;

/// Reports available space on the volume containing the nearest existing ancestor.
pub fn free_gib(path: &Path) -> Option<f64> {
    use std::{ffi::CString, os::unix::ffi::OsStrExt};

    let existing = path.ancestors().find(|candidate| candidate.is_dir())?;
    let path = CString::new(existing.as_os_str().as_bytes()).ok()?;
    let mut info = std::mem::MaybeUninit::<libc::statvfs>::uninit();
    if unsafe { libc::statvfs(path.as_ptr(), info.as_mut_ptr()) } != 0 {
        return None;
    }
    let info = unsafe { info.assume_init() };
    Some(info.f_bavail as f64 * info.f_frsize as f64 / (1u64 << 30) as f64)
}
