//! The never-touch rules. Every path is checked here twice: when a detector lists it, and again
//! right before it is deleted or binned (so a file swapped for a junction in between is refused).
//!
//! The rules below compare names only, and a name can lie: `Downloads\link\x` reads as inside
//! Downloads while `link` is a junction into Documents, and `C:\PROGRA~1` is Program Files under
//! its short name. So the plan and the run check through [`Guard::resolved`], which asks the same
//! rules again about where the path really is.
//!
//! Two modes:
//!   * `check_in_roots` – SAFE/REVIEW detectors: the path must sit strictly inside one of the
//!     detector's own roots, and outside every protected tree unless that root was declared
//!     inside it on purpose (Windows\Temp, ProgramData\…\WER).
//!   * `check_user` – Space map / Biggest files / Downloads review: anything you picked, except
//!     protected trees, protected folders themselves, and system files.

use std::path::{Path, PathBuf};

/// Lower-case, forward slashes, no trailing slash. Comparisons never depend on case or separator.
pub fn norm(p: &Path) -> String {
    let mut s = p.to_string_lossy().replace('\\', "/").to_lowercase();
    while s.len() > 1 && s.ends_with('/') && !s.ends_with(":/") {
        s.pop();
    }
    s
}

/// ".." anywhere would let a path climb out of a root after the check; refuse it outright.
pub fn has_parent_ref(p: &Path) -> bool {
    p.to_string_lossy().replace('\\', "/").split('/').any(|c| c == "..")
}

/// "C:\x" on any OS (tests run Windows-style paths on Linux too).
fn looks_absolute_windows(p: &Path) -> bool {
    let s = p.to_string_lossy();
    let b = s.as_bytes();
    b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b[2] == b'\\' || b[2] == b'/')
}

/// `child` is `root` or inside it.
pub fn within(child: &str, root: &str) -> bool {
    if child == root {
        return true;
    }
    let r = root.trim_end_matches('/');
    child.len() > r.len() && child.starts_with(r) && child.as_bytes()[r.len()] == b'/'
}

/// Browser profile data that is never a cache. Any path component with one of these names is
/// refused, so a browser cache detector can't reach cookies, history or passwords even by mistake.
pub const BROWSER_PRIVATE: &[&str] = &[
    "cookies",
    "cookies-journal",
    "network",
    "history",
    "history-journal",
    "login data",
    "login data-journal",
    "web data",
    "local storage",
    "session storage",
    "sessions",
    "indexeddb",
    "extensions",
    "bookmarks",
    "preferences",
    "secure preferences",
    "places.sqlite",
    "cookies.sqlite",
    "key4.db",
    "logins.json",
    "formhistory.sqlite",
    "favicons.sqlite",
];

/// System files that are never deleted, wherever they are.
pub const SYSTEM_FILES: &[&str] = &["pagefile.sys", "hiberfil.sys", "swapfile.sys", "dumpstack.log.tmp", "bootmgr", "ntldr"];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Deny {
    OutsideRoots,
    Protected(String),
    PrivateData,
    SystemFile,
    IsRoot,
}

impl Deny {
    pub fn reason(&self) -> String {
        match self {
            Deny::OutsideRoots => "Outside the folders this category cleans.".into(),
            Deny::Protected(what) => format!("{} is protected; Lens never cleans it.", what),
            Deny::PrivateData => "Browser data (cookies, history, passwords) is never touched.".into(),
            Deny::SystemFile => "System file.".into(),
            Deny::IsRoot => "A whole protected folder can't be removed.".into(),
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct Guard {
    /// Trees nothing inside may be touched (Windows, Program Files, ProgramData, System Volume
    /// Information, $Recycle.Bin, OneDrive …) unless a detector root lies inside on purpose.
    pub trees: Vec<(String, String)>,
    /// Folders that may never be removed themselves (profile, Documents, Desktop, Downloads …).
    /// Their contents are only reachable through `check_user` (always to the Recycle Bin).
    pub folders: Vec<(String, String)>,
    /// Trees `check_user` refuses entirely (your Documents and cloud folders: "never touches documents").
    pub user_trees: Vec<(String, String)>,
    /// Folders that hold user profiles (`C:\Users`): nobody's profile folder is removed whole.
    pub profile_dirs: Vec<(String, String)>,
}

impl Guard {
    pub fn add_tree(&mut self, label: &str, p: &Path) {
        if !p.as_os_str().is_empty() {
            self.trees.push((label.to_string(), norm(p)));
        }
    }
    pub fn add_folder(&mut self, label: &str, p: &Path) {
        if !p.as_os_str().is_empty() {
            self.folders.push((label.to_string(), norm(p)));
        }
    }
    pub fn add_user_tree(&mut self, label: &str, p: &Path) {
        if !p.as_os_str().is_empty() {
            self.user_trees.push((label.to_string(), norm(p)));
        }
    }

    pub fn add_profile_dir(&mut self, label: &str, p: &Path) {
        // A profile right on a drive ("D:\me") has no such folder; the drive is refused anyway.
        if !p.as_os_str().is_empty() && Self::drive_root(&norm(p)).is_none() {
            self.profile_dirs.push((label.to_string(), norm(p)));
        }
    }

    /// A drive root ("c:" / "c:/" / "/").
    fn drive_root(n: &str) -> Option<Deny> {
        (n == "/" || (n.len() <= 3 && n.as_bytes().get(1) == Some(&b':'))).then_some(Deny::IsRoot)
    }

    fn private_or_system(n: &str) -> Option<Deny> {
        let name = n.rsplit('/').next().unwrap_or(n);
        if SYSTEM_FILES.contains(&name) {
            return Some(Deny::SystemFile);
        }
        if n.split('/').any(|c| BROWSER_PRIVATE.contains(&c)) {
            return Some(Deny::PrivateData);
        }
        None
    }

    /// The path is a protected folder, holds one, or is somebody's whole profile.
    fn folder_itself(&self, n: &str) -> Option<Deny> {
        // `within` covers the folder itself and any folder above it: removing `C:\Users` would
        // take the profile, Documents and AppData with it.
        if self.folders.iter().chain(&self.trees).chain(&self.user_trees).chain(&self.profile_dirs).any(|(_, f)| within(f, n)) {
            return Some(Deny::IsRoot);
        }
        if self.profile_dirs.iter().any(|(_, d)| n.rsplit_once('/').is_some_and(|(parent, _)| parent == d)) {
            return Some(Deny::IsRoot);
        }
        Self::drive_root(n)
    }

    /// Detector mode (SAFE caches, REVIEW downloads …).
    pub fn check_in_roots(&self, path: &Path, roots: &[PathBuf]) -> Result<(), Deny> {
        if has_parent_ref(path) {
            return Err(Deny::OutsideRoots);
        }
        let n = norm(path);
        let root = roots.iter().map(|r| norm(r)).filter(|r| within(&n, r) && n != *r).max_by_key(|r| r.len());
        let Some(root) = root else {
            return Err(Deny::OutsideRoots);
        };
        if let Some(d) = Self::private_or_system(&n) {
            return Err(d);
        }
        for (label, t) in &self.trees {
            // Inside a protected tree: allowed only when the detector root itself was declared inside it.
            if within(&n, t) && !within(&root, t) {
                return Err(Deny::Protected(label.clone()));
            }
        }
        if let Some(d) = self.folder_itself(&n) {
            return Err(d);
        }
        Ok(())
    }

    /// Space map / Biggest files / Downloads review: your own pick, always to the Recycle Bin.
    pub fn check_user(&self, path: &Path) -> Result<(), Deny> {
        if has_parent_ref(path) || (!path.is_absolute() && !looks_absolute_windows(path)) {
            return Err(Deny::OutsideRoots);
        }
        let n = norm(path);
        if let Some(d) = Self::private_or_system(&n) {
            return Err(d);
        }
        if let Some(d) = self.folder_itself(&n) {
            return Err(d);
        }
        for (label, t) in self.trees.iter().chain(&self.user_trees) {
            if within(&n, t) {
                return Err(Deny::Protected(label.clone()));
            }
        }
        Ok(())
    }
}

/// `\\?\C:\x` → `C:\x`, `\\?\UNC\pc\share` → `\\pc\share` (what `canonicalize` returns on Windows).
pub fn strip_verbatim(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    if let Some(rest) = s.strip_prefix("\\\\?\\UNC\\") {
        return PathBuf::from(format!("\\\\{}", rest));
    }
    match s.strip_prefix("\\\\?\\") {
        Some(rest) => PathBuf::from(rest),
        None => p.to_path_buf(),
    }
}

/// Where a path really is: links, junctions and short names resolved. The part that doesn't exist
/// (yet, or any more) is kept as written, so a missing folder still gets a stable answer.
pub fn real(p: &Path) -> PathBuf {
    let mut tail = Vec::new();
    let mut cur = p;
    loop {
        if let Ok(c) = std::fs::canonicalize(cur) {
            let mut out = strip_verbatim(&c);
            out.extend(tail.iter().rev());
            return out;
        }
        match (cur.parent(), cur.file_name()) {
            (Some(parent), Some(name)) => {
                tail.push(name);
                cur = parent;
            }
            _ => return p.to_path_buf(),
        }
    }
}

/// A guard that checks a path twice: as written, and where it really is. Built once per plan or
/// run; each folder is resolved once.
pub struct Resolved<'a> {
    guard: &'a Guard,
    /// The same rules with every protected path resolved, entry for entry.
    real: Guard,
    dirs: std::cell::RefCell<std::collections::HashMap<PathBuf, PathBuf>>,
}

impl Guard {
    pub fn resolved(&self) -> Resolved<'_> {
        let map = |v: &[(String, String)]| v.iter().map(|(l, p)| (l.clone(), norm(&real(Path::new(p))))).collect();
        let real = Guard { trees: map(&self.trees), folders: map(&self.folders), user_trees: map(&self.user_trees), profile_dirs: map(&self.profile_dirs) };
        Resolved { guard: self, real, dirs: Default::default() }
    }
}

impl Resolved<'_> {
    fn real_dir(&self, dir: &Path) -> PathBuf {
        if let Some(d) = self.dirs.borrow().get(dir) {
            return d.clone();
        }
        let r = real(dir);
        self.dirs.borrow_mut().insert(dir.to_path_buf(), r.clone());
        r
    }

    /// The real folder plus the name as written. The item itself is never followed: the caller
    /// reads it without following and leaves links alone.
    fn real_path(&self, path: &Path) -> PathBuf {
        match (path.parent(), path.file_name()) {
            (Some(parent), Some(name)) if !parent.as_os_str().is_empty() => self.real_dir(parent).join(name),
            _ => path.to_path_buf(),
        }
    }

    /// A detector root's real place, unless that lands in a protected tree the root as written
    /// isn't in (a cache folder swapped for a junction into Windows or Documents).
    fn real_root(&self, root: &Path) -> Option<PathBuf> {
        let (n, rr) = (norm(root), self.real_dir(root));
        let rn = norm(&rr);
        let pairs = self.guard.trees.iter().zip(&self.real.trees).chain(self.guard.user_trees.iter().zip(&self.real.user_trees));
        for ((_, lexical), (_, resolved)) in pairs {
            if within(&rn, resolved) && !within(&n, lexical) {
                return None;
            }
        }
        Some(rr)
    }

    /// [`Guard::check_in_roots`], then again for the real path against the roots' real places.
    pub fn check_in_roots(&self, path: &Path, roots: &[PathBuf]) -> Result<(), Deny> {
        self.guard.check_in_roots(path, roots)?;
        let rp = self.real_path(path);
        if norm(&rp) == norm(path) {
            return Ok(());
        }
        let real_roots: Vec<PathBuf> = roots.iter().filter_map(|r| self.real_root(r)).collect();
        self.real.check_in_roots(&rp, &real_roots)
    }

    /// [`Guard::check_user`], then again for the real path.
    pub fn check_user(&self, path: &Path) -> Result<(), Deny> {
        self.guard.check_user(path)?;
        let rp = self.real_path(path);
        if norm(&rp) == norm(path) {
            return Ok(());
        }
        self.real.check_user(&rp)
    }
}

/// File attributes (Windows). Reparse points and cloud placeholders are never followed or opened.
pub const ATTR_OFFLINE: u32 = 0x1000;
pub const ATTR_REPARSE_POINT: u32 = 0x400;
pub const ATTR_RECALL_ON_OPEN: u32 = 0x40000;
pub const ATTR_RECALL_ON_DATA_ACCESS: u32 = 0x40_0000;

/// What the walker should do with an entry, from its (non-followed) metadata.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryKind {
    File,
    Dir,
    /// Junction, symlink, mount point: counted as 0 bytes, never followed, never deleted through.
    Link,
    /// OneDrive / cloud-only placeholder: skipped so a scan or clean never triggers a download.
    CloudOnly,
}

pub fn classify(meta: &std::fs::Metadata) -> EntryKind {
    if meta.file_type().is_symlink() {
        return EntryKind::Link;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        kind_from_attrs(meta.file_attributes(), meta.is_dir())
    }
    #[cfg(not(windows))]
    {
        if meta.is_dir() {
            EntryKind::Dir
        } else {
            EntryKind::File
        }
    }
}

/// Pure version of the attribute rule (used by tests and by `classify` on Windows).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn kind_from_attrs(attrs: u32, is_dir: bool) -> EntryKind {
    if attrs & ATTR_REPARSE_POINT != 0 {
        EntryKind::Link
    } else if attrs & (ATTR_RECALL_ON_DATA_ACCESS | ATTR_RECALL_ON_OPEN | ATTR_OFFLINE) != 0 {
        EntryKind::CloudOnly
    } else if is_dir {
        EntryKind::Dir
    } else {
        EntryKind::File
    }
}
