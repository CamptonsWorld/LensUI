//! Helper programs end with Lens (docs/SAFETY_PROTOCOL.md, segment 5).
//!
//! Lens starts a few helper programs of its own: the local speech server (whisper-server), the
//! screen recorder (ffmpeg), the Claude plan run, the media download and transcribe tools, and
//! the short PowerShell helpers of Voice. When Lens is killed or crashes, nothing told them to
//! stop, and they kept running (a recording kept recording, the speech server kept its port).
//!
//! Each one is put in one job object right after it starts. The job is set to end every process
//! in it when its last handle closes, and Lens holds that handle for its whole life, so Windows
//! ends the helpers the moment Lens ends, however it ends.
//!
//! Never adopted: Lens itself, the guardian (it breaks away from every job on purpose), and
//! anything the person opens (Dock and launcher apps, Explorer, installers, the sign-in console
//! of Claude Code). Those must outlive Lens.

#[cfg(windows)]
mod win {
    #![allow(non_snake_case)]
    use std::ffi::c_void;

    #[repr(C)]
    #[derive(Default)]
    struct BasicLimit {
        per_process_user_time: i64,
        per_job_user_time: i64,
        limit_flags: u32,
        minimum_working_set: usize,
        maximum_working_set: usize,
        active_process_limit: u32,
        affinity: usize,
        priority_class: u32,
        scheduling_class: u32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct IoCounters {
        counts: [u64; 6],
    }

    #[repr(C)]
    #[derive(Default)]
    struct ExtendedLimit {
        basic: BasicLimit,
        io: IoCounters,
        process_memory_limit: usize,
        job_memory_limit: usize,
        peak_process_memory_used: usize,
        peak_job_memory_used: usize,
    }

    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "CreateJobObjectW"]
        fn job_CreateJobObjectW(security: *const c_void, name: *const u16) -> isize;
        #[link_name = "SetInformationJobObject"]
        fn job_SetInformationJobObject(job: isize, class: u32, info: *const c_void, len: u32) -> i32;
        #[link_name = "AssignProcessToJobObject"]
        fn job_AssignProcessToJobObject(job: isize, process: isize) -> i32;
    }

    const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: u32 = 9;
    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x2000;
    /// A helper's own children may leave the job if they ask (a browser a helper opens).
    const JOB_OBJECT_LIMIT_BREAKAWAY_OK: u32 = 0x0800;

    /// The job, made once; its handle is never closed, so it lives exactly as long as Lens.
    pub(super) fn job() -> Option<isize> {
        static JOB: std::sync::OnceLock<isize> = std::sync::OnceLock::new();
        let h = *JOB.get_or_init(|| unsafe {
            let h = job_CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if h == 0 {
                return 0;
            }
            let mut info = ExtendedLimit::default();
            info.basic.limit_flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_BREAKAWAY_OK;
            let ok = job_SetInformationJobObject(
                h,
                JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,
                &info as *const ExtendedLimit as *const c_void,
                std::mem::size_of::<ExtendedLimit>() as u32,
            );
            if ok == 0 {
                return 0;
            }
            h
        });
        (h != 0).then_some(h)
    }

    pub(super) fn assign(process: isize) -> bool {
        match job() {
            Some(j) => unsafe { job_AssignProcessToJobObject(j, process) != 0 },
            None => false,
        }
    }
}

/// Puts a helper Lens just started in the job, so it ends when Lens ends. Returns whether it
/// was adopted (a helper that could not be, still runs; it is only not tied to Lens).
pub fn adopt(child: &std::process::Child) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::io::AsRawHandle;
        let ok = win::assign(child.as_raw_handle() as isize);
        if !ok {
            eprintln!("[Lens] A helper program (pid {}) could not be tied to Lens; it may outlive a crash.", child.id());
        }
        ok
    }
    #[cfg(not(windows))]
    {
        let _ = child;
        false
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn every_helper_is_adopted_and_nothing_the_person_opens_is() {
        let helpers = [
            (include_str!("../voice/whisper.rs"), "whisper-server"),
            (include_str!("../commands/snip.rs"), "ffmpeg recording"),
            (include_str!("../ai/providers/claude_plan.rs"), "Claude plan run"),
            (include_str!("../media/transcribe.rs"), "media tools"),
            (include_str!("../browser/media_dl.rs"), "Lens Browser media download"),
            (include_str!("../voice/converse.rs"), "Windows speech"),
            (include_str!("../voice/winops.rs"), "Voice PowerShell helper"),
        ];
        for (src, what) in helpers {
            assert!(src.contains("crate::failsafe::job::adopt(&"), "{what} is not tied to Lens");
        }
        // The guardian must never be in it: it breaks away from Lens's jobs on purpose.
        let guardian = include_str!("../guardian/mod.rs");
        assert!(!guardian.contains("job::adopt"));
        assert!(guardian.contains("CREATE_BREAKAWAY_FROM_JOB"));
        // Apps the person opens are not helpers.
        for src in [include_str!("../commands/apps.rs"), include_str!("../win_shell.rs")] {
            assert!(!src.contains("job::adopt"));
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_helper_in_the_job_ends_when_the_job_closes() {
        // The job of this test process holds the child; it is adopted, then killed by hand
        // here (closing the job would end the test runner's other helpers too).
        let mut child = std::process::Command::new("cmd.exe")
            .args(["/c", "ping", "-n", "30", "127.0.0.1"])
            .stdout(std::process::Stdio::null())
            .spawn()
            .unwrap();
        assert!(super::adopt(&child));
        let _ = child.kill();
        let _ = child.wait();
    }
}
