//! Light, Balanced and Full: how much Lens may use on this PC (docs/plans/performance.md,
//! "0.7.3: tiers"). Targets per tier, measured as private working set of lens-ui.exe and its
//! WebView2 processes at rest: Light 450 MB, Balanced 700 MB, Full 1.2 GB.
//!
//! `func.perfTier` is "auto" (the default), "light", "balanced" or "full". Auto picks Light on a
//! PC with 8 GB of memory or less, 4 processor threads or fewer, or no graphics driver (Windows'
//! basic display adapter, a Hyper-V or Remote Desktop display: every frame is then drawn by the
//! processor), and Balanced on every other PC. Full is never picked for the person: it is
//! "everything on", their choice.
//!
//! What each tier changes (nothing is switched off that the person turned on):
//!
//! | | Light | Balanced | Full |
//! |---|---|---|---|
//! | Settings, Search, widgets, Quick settings, launcher, Overview | built on first use, closed after 10 min hidden | built at start, suspended when hidden | same as Balanced |
//! | Animated backdrop frame rate | at most 15 fps | the chosen 30 or 60 | the chosen 30 or 60 |
//! | Backdrop rests after no input for | 2 min | 10 min | never |
//!
//! The tier is decided once per run (the windows built at start depend on it), so a change
//! applies at the next start.

use std::sync::OnceLock;
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Tier {
    Light,
    Balanced,
    Full,
}

/// What Auto looks at.
#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Pc {
    /// Installed memory, in GB (as Windows reports it, a little under the label size).
    pub ram_gb: f64,
    /// Logical processors.
    pub threads: u32,
    /// The display runs on a basic or virtual adapter with no graphics driver (see
    /// [`software_display`]): WebView2 draws on the processor.
    #[serde(default)]
    pub software_gpu: bool,
}

/// Pure: whether a display adapter's name (`EnumDisplayDevicesW`'s DeviceString) is one with no
/// real graphics driver, where WebView2 falls back to drawing on the processor: Windows' basic
/// display adapter (no driver installed), Hyper-V's and Remote Desktop's virtual displays.
pub(crate) fn software_display(adapter: &str) -> bool {
    let a = adapter.to_ascii_lowercase();
    ["basic display", "basic render", "hyper-v video", "remote display adapter", "remote desktop"].iter().any(|k| a.contains(k))
}

/// Pure: the tier Auto picks for `pc`. "8 GB" PCs report about 7.8 GB, so the line is at 8.5.
pub(crate) fn pick(pc: Pc) -> Tier {
    if pc.ram_gb <= 8.5 || pc.threads <= 4 || pc.software_gpu {
        Tier::Light
    } else {
        Tier::Balanced
    }
}

/// Pure: the tier for a `func.perfTier` value. Anything unknown counts as "auto".
pub(crate) fn resolve(setting: &str, pc: Pc) -> Tier {
    match setting.trim().to_ascii_lowercase().as_str() {
        "light" => Tier::Light,
        "balanced" => Tier::Balanced,
        "full" => Tier::Full,
        _ => pick(pc),
    }
}

impl Tier {
    pub(crate) fn name(self) -> &'static str {
        match self {
            Tier::Light => "light",
            Tier::Balanced => "balanced",
            Tier::Full => "full",
        }
    }

    /// Its name as Settings shows it.
    pub(crate) fn label(self) -> &'static str {
        match self {
            Tier::Light => "Light",
            Tier::Balanced => "Balanced",
            Tier::Full => "Full",
        }
    }

    /// The most memory Lens aims to use at rest, in MB, with Lens Browser closed.
    pub(crate) fn memory_mb(self) -> u64 {
        match self {
            Tier::Light => 450,
            Tier::Balanced => 700,
            Tier::Full => 1200,
        }
    }

    /// What the self-test says when Lens uses far more than that. Whoever reads it has Settings open,
    /// so a little over is no problem, and pages open in Lens Browser are the person's own.
    pub(crate) fn memory_problem(self, mb: u64, browsing: bool) -> Option<String> {
        let aim = self.memory_mb();
        (!browsing && mb > aim * 3 / 2).then(|| format!("Lens uses {mb} MB of memory, well over the {aim} MB it aims for at rest"))
    }

    /// Settings, Search, the widgets, Quick settings, the launcher and Overview are built at start
    /// so they open at once (about 1 s sooner than a first-use build).
    pub(crate) fn builds_pages_up_front(self) -> bool {
        self != Tier::Light
    }

    /// How long one of those pages may sit hidden before it is closed to free its memory (`None`:
    /// kept, suspended).
    pub(crate) fn closes_kept_pages_after(self) -> Option<Duration> {
        match self {
            Tier::Light => Some(Duration::from_secs(10 * 60)),
            _ => None,
        }
    }

    /// The most frames a second an animated backdrop draws (`None`: what the person chose).
    pub(crate) fn backdrop_fps_cap(self) -> Option<u32> {
        match self {
            Tier::Light => Some(15),
            _ => None,
        }
    }

    /// After this long with no keyboard or mouse input the backdrop rests (`None`: never).
    pub(crate) fn backdrop_rests_after_idle(self) -> Option<Duration> {
        match self {
            Tier::Light => Some(Duration::from_secs(2 * 60)),
            Tier::Balanced => Some(Duration::from_secs(10 * 60)),
            Tier::Full => None,
        }
    }
}

/// This run's tier, decided once by [`init`].
static CURRENT: OnceLock<(Tier, Pc)> = OnceLock::new();

/// This PC, read once.
pub(crate) fn this_pc() -> Pc {
    let threads = std::thread::available_parallelism().map(|n| n.get() as u32).unwrap_or(4);
    let mut sys = sysinfo::System::new();
    sys.refresh_memory();
    let ram_gb = sys.total_memory() as f64 / 1_073_741_824.0;
    let software_gpu = primary_adapter().is_some_and(|a| software_display(&a));
    Pc { ram_gb, threads, software_gpu }
}

/// The primary display's adapter name ("NVIDIA GeForce RTX 3060", "Microsoft Basic Display
/// Adapter"), from `EnumDisplayDevicesW`.
#[cfg(windows)]
fn primary_adapter() -> Option<String> {
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Gdi::{EnumDisplayDevicesW, DISPLAY_DEVICEW, DISPLAY_DEVICE_PRIMARY_DEVICE};
    let mut first = None;
    for i in 0..16u32 {
        let mut dd = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
        // SAFETY: a plain query into a zeroed struct whose size field is set.
        if !unsafe { EnumDisplayDevicesW(PCWSTR::null(), i, &mut dd, 0) }.as_bool() {
            break;
        }
        let len = dd.DeviceString.iter().position(|&c| c == 0).unwrap_or(dd.DeviceString.len());
        let name = String::from_utf16_lossy(&dd.DeviceString[..len]);
        if dd.StateFlags & DISPLAY_DEVICE_PRIMARY_DEVICE != 0 {
            return Some(name);
        }
        first.get_or_insert(name);
    }
    first
}
#[cfg(not(windows))]
fn primary_adapter() -> Option<String> {
    None
}

/// Decides this run's tier from the setting. Call once, before the first window.
pub(crate) fn init(setting: &str) -> Tier {
    let pc = this_pc();
    let tier = resolve(setting, pc);
    let _ = CURRENT.set((tier, pc));
    eprintln!(
        "[Lens UI] Performance: {} ({} setting; {:.1} GB, {} threads{}).",
        tier.name(),
        if setting.trim().is_empty() { "auto" } else { setting.trim() },
        pc.ram_gb,
        pc.threads,
        if pc.software_gpu { ", no graphics driver" } else { "" }
    );
    tier
}

/// This run's tier. Balanced until [`init`] has run (tests, early code).
pub(crate) fn current() -> Tier {
    CURRENT.get().map(|(t, _)| *t).unwrap_or(Tier::Balanced)
}

/// What Settings shows: the setting, the tier in use, what Auto would pick and the PC facts.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PerfTierInfo {
    pub setting: String,
    /// The tier this run uses ("light", "balanced", "full").
    pub tier: String,
    /// What "auto" picks on this PC.
    pub auto_pick: String,
    pub ram_gb: f64,
    pub threads: u32,
    /// The display has no graphics driver (basic, Hyper-V or Remote Desktop adapter).
    pub software_gpu: bool,
}

/// Settings › Windows & Keys › Performance: the tier in use and why.
#[tauri::command]
pub fn perf_tier_cmd() -> PerfTierInfo {
    let (tier, pc) = CURRENT.get().copied().unwrap_or_else(|| (Tier::Balanced, this_pc()));
    PerfTierInfo {
        setting: crate::config::snapshot().func.perf_tier.clone(),
        tier: tier.name().into(),
        auto_pick: pick(pc).name().into(),
        ram_gb: (pc.ram_gb * 10.0).round() / 10.0,
        threads: pc.threads,
        software_gpu: pc.software_gpu,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EIGHT_GB_LAPTOP: Pc = Pc { ram_gb: 7.8, threads: 8, software_gpu: false };
    const FOUR_THREADS: Pc = Pc { ram_gb: 15.9, threads: 4, software_gpu: false };
    const CAMPTOP: Pc = Pc { ram_gb: 15.9, threads: 16, software_gpu: false };
    const BIG_DESKTOP: Pc = Pc { ram_gb: 63.9, threads: 24, software_gpu: false };
    /// A roomy virtual machine with no graphics driver (Hyper-V, Windows Sandbox without a GPU).
    const BIG_VM: Pc = Pc { ram_gb: 31.9, threads: 12, software_gpu: true };

    #[test]
    fn auto_picks_light_on_small_pcs_and_balanced_elsewhere() {
        assert_eq!(pick(EIGHT_GB_LAPTOP), Tier::Light);
        assert_eq!(pick(FOUR_THREADS), Tier::Light);
        assert_eq!(pick(CAMPTOP), Tier::Balanced);
        assert_eq!(pick(BIG_DESKTOP), Tier::Balanced, "Full is the person's choice, never picked");
        assert_eq!(pick(BIG_VM), Tier::Light, "no graphics driver: every frame is drawn by the processor");
    }

    #[test]
    fn basic_and_virtual_display_adapters_count_as_no_graphics_driver() {
        for a in ["Microsoft Basic Display Adapter", "Microsoft Basic Render Driver", "Microsoft Hyper-V Video", "Microsoft Remote Display Adapter"] {
            assert!(software_display(a), "{a}");
        }
        for a in ["NVIDIA GeForce RTX 3060 Laptop GPU", "AMD Radeon(TM) Graphics", "Intel(R) UHD Graphics 620", "Parsec Virtual Display Adapter", ""] {
            assert!(!software_display(a), "{a}");
        }
    }

    #[test]
    fn a_chosen_tier_wins_and_anything_else_is_auto() {
        assert_eq!(resolve("full", EIGHT_GB_LAPTOP), Tier::Full);
        assert_eq!(resolve(" Light ", BIG_DESKTOP), Tier::Light);
        assert_eq!(resolve("balanced", EIGHT_GB_LAPTOP), Tier::Balanced);
        assert_eq!(resolve("auto", EIGHT_GB_LAPTOP), Tier::Light);
        assert_eq!(resolve("", CAMPTOP), Tier::Balanced);
        assert_eq!(resolve("turbo", CAMPTOP), Tier::Balanced);
    }

    #[test]
    fn light_saves_the_most_and_full_never_holds_back() {
        assert!(!Tier::Light.builds_pages_up_front());
        assert!(Tier::Balanced.builds_pages_up_front() && Tier::Full.builds_pages_up_front());
        assert_eq!(Tier::Light.closes_kept_pages_after(), Some(Duration::from_secs(600)));
        assert_eq!(Tier::Balanced.closes_kept_pages_after(), None);
        assert_eq!(Tier::Light.backdrop_fps_cap(), Some(15));
        assert_eq!(Tier::Full.backdrop_fps_cap(), None);
        assert!(Tier::Light.backdrop_rests_after_idle() < Tier::Balanced.backdrop_rests_after_idle());
        assert_eq!(Tier::Full.backdrop_rests_after_idle(), None);
    }

    #[test]
    fn the_self_test_flags_only_memory_well_over_the_aim() {
        assert_eq!(Tier::Balanced.memory_problem(690, false), None);
        // Settings is open while it is read.
        assert_eq!(Tier::Balanced.memory_problem(900, false), None);
        assert_eq!(Tier::Balanced.memory_problem(1600, false).as_deref(), Some("Lens uses 1600 MB of memory, well over the 700 MB it aims for at rest"));
        assert_eq!(Tier::Balanced.memory_problem(4000, true), None, "the pages they have open are theirs");
        assert!(Tier::Light.memory_problem(700, false).is_some());
        assert!(Tier::Full.memory_problem(1600, false).is_none());
    }
}
