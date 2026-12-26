//! Lens Magic's own setup: the routines and skills the person made.
//!
//! Lens Magic does not learn from or profile the person. There is no memory of past requests;
//! each request carries only what is attached to it, plus the skills the person turned on.
//!
//! * **Routines**: a name plus plain-language steps ("dark mode", "do not disturb for an hour",
//!   "open Spotify"). Each step is parsed by the offline intent engine and runs through the same
//!   tool registry and risk gating as everything else; nothing a routine does skips approval.
//! * **Saved runs**: routines made from what Lens just did (Save as routine). Each step is a tool
//!   and its details, checked on save and on every run (`saved_run.rs`). They have their own key in
//!   the file, so an older Lens keeps them untouched.
//! * **Skills**: named instructions the person turns on ("Write like me", "Release notes"). They
//!   import and export as SKILL.md-style Markdown (a `name` / `description` front matter, then
//!   the instructions), so they can be shared as files.
//!
//! Everything lives in one local file, `%APPDATA%\LensUI\magic.json`. This module never touches
//! the network. "Reset" deletes the file.
//!
//! Custom slash commands already live in Lens Command (`shelf::templates`); Lens Magic links to
//! them rather than keeping a second copy here.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

pub const MAX_ROUTINES: usize = 30;
pub const MAX_ROUTINE_STEPS: usize = 24;
pub const MAX_STEP_CHARS: usize = 160;
/// The most steps one saved run keeps.
pub const MAX_SAVED_STEPS: usize = 24;
/// The most one saved step's details can hold, as JSON (a Shelf note is up to 20,000 characters).
pub const MAX_SAVED_ARGS: usize = 100_000;
pub const MAX_SKILLS: usize = 30;
pub const MAX_SKILL_CHARS: usize = 6000;
/// The most skill text added to one request (characters).
pub const MAX_PROMPT_BLOCK: usize = 12_000;


#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Routine {
    pub id: String,
    pub name: String,
    /// Plain-language steps, each parsed by the offline intent engine when the routine runs.
    pub steps: Vec<String>,
}

/// One step Lens took: a tool and its details.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct SavedStep {
    pub tool: String,
    pub args: serde_json::Value,
}

/// A routine made from a run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct SavedRun {
    pub id: String,
    pub name: String,
    pub steps: Vec<SavedStep>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Skill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub instructions: String,
    pub enabled: bool,
    /// "you" or "imported".
    pub source: String,
}

/// `%APPDATA%\LensUI\magic.json`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct MagicStore {
    pub version: u32,
    pub routines: Vec<Routine>,
    pub skills: Vec<Skill>,
    pub saved_runs: Vec<SavedRun>,
}

impl Default for MagicStore {
    fn default() -> Self {
        MagicStore { version: 1, routines: Vec::new(), skills: Vec::new(), saved_runs: Vec::new() }
    }
}

fn clean_line(s: &str, max: usize) -> String {
    let one: String = s.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    one.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(max).collect()
}

fn clean_block(s: &str, max: usize) -> String {
    let t: String = s.chars().filter(|c| !c.is_control() || *c == '\n' || *c == '\t').take(max).collect();
    t.replace("\r", "").trim().to_string()
}

fn clean_id(id: &str, prefix: &str, n: usize, seen: &mut Vec<String>) -> String {
    let mut id: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(40).collect();
    if id.is_empty() || seen.contains(&id) {
        let mut i = n;
        loop {
            let cand = format!("{}-{}", prefix, i);
            if !seen.contains(&cand) {
                id = cand;
                break;
            }
            i += 1;
        }
    }
    seen.push(id.clone());
    id
}

impl MagicStore {
    /// Caps, trims and de-duplicates everything so a hand-edited or old file can't break Lens.
    pub fn sanitized(mut self) -> Self {
        self.version = 1;
        let mut seen = Vec::new();
        self.routines = self
            .routines
            .into_iter()
            .filter_map(|mut r| {
                r.name = clean_line(&r.name, 60);
                r.steps = r.steps.iter().map(|s| clean_line(s, MAX_STEP_CHARS)).filter(|s| !s.is_empty()).take(MAX_ROUTINE_STEPS).collect();
                if r.name.is_empty() && !r.steps.is_empty() {
                    r.name = "New routine".into(); // a cleared name must not cost the person the steps
                }
                (!r.name.is_empty()).then_some(r)
            })
            .take(MAX_ROUTINES)
            .collect();
        for (i, r) in self.routines.iter_mut().enumerate() {
            r.id = clean_id(&r.id, "r", i + 1, &mut seen);
        }
        self.skills = self
            .skills
            .into_iter()
            .filter_map(|mut s| {
                s.name = clean_line(&s.name, 60);
                s.description = clean_line(&s.description, 200);
                s.instructions = clean_block(&s.instructions, MAX_SKILL_CHARS);
                if s.source != "imported" {
                    s.source = "you".into();
                }
                // One that is still being written stays in the file, off until it has both.
                s.enabled &= !s.name.is_empty() && !s.instructions.is_empty();
                (!s.name.is_empty() || !s.instructions.is_empty()).then_some(s)
            })
            .take(MAX_SKILLS)
            .collect();
        for (i, s) in self.skills.iter_mut().enumerate() {
            s.id = clean_id(&s.id, "s", i + 1, &mut seen);
        }
        self.saved_runs = self
            .saved_runs
            .into_iter()
            .filter_map(|mut r| {
                r.name = clean_line(&r.name, 60);
                if r.name.is_empty() {
                    r.name = "Saved routine".into(); // a cleared name must not cost the person the steps
                }
                r.steps.retain(|s| !s.tool.is_empty() && s.tool.len() <= 60 && s.args.to_string().len() <= MAX_SAVED_ARGS);
                r.steps.truncate(MAX_SAVED_STEPS);
                (!r.steps.is_empty()).then_some(r)
            })
            .take(MAX_ROUTINES)
            .collect();
        for (i, r) in self.saved_runs.iter_mut().enumerate() {
            r.id = clean_id(&r.id, "run", i + 1, &mut seen);
        }
        self
    }

    /// The text Magic adds to the system prompt for one request: the skills that are on.
    /// Empty when there is nothing to add.
    pub fn prompt_block(&self) -> String {
        let mut out = String::new();
        let skills: Vec<&Skill> = self.skills.iter().filter(|s| s.enabled).collect();
        if !skills.is_empty() {
            out.push_str("Skills the user turned on (follow them when they fit the request):\n");
            for s in skills {
                out.push_str(&format!("\n## {}\n", s.name));
                if !s.description.is_empty() {
                    out.push_str(&format!("When: {}\n", s.description));
                }
                out.push_str(&s.instructions);
                out.push('\n');
            }
        }
        let mut capped: String = out.chars().take(MAX_PROMPT_BLOCK).collect();
        if out.chars().count() > MAX_PROMPT_BLOCK {
            capped.push_str("\n…[more not shown]");
        }
        capped.trim_end().to_string()
    }
}

// ---------------------------------------------------------------------------------------------
// Skills as files (SKILL.md style)
// ---------------------------------------------------------------------------------------------

/// Reads a skill from Markdown. Accepts a `---` front matter with `name:` and `description:`
/// (the SKILL.md layout), or a plain document whose first `# heading` is the name.
pub fn parse_skill_md(text: &str) -> Result<Skill, String> {
    let text = text.replace("\r\n", "\n");
    let trimmed = text.trim_start_matches('\u{feff}').trim_start();
    let (mut name, mut description, body) = (String::new(), String::new(), String::new());
    let mut body = body;
    if let Some(rest) = trimmed.strip_prefix("---\n") {
        let Some(end) = rest.find("\n---") else {
            return Err("The skill's front matter has no closing ---.".into());
        };
        for line in rest[..end].lines() {
            if let Some((k, v)) = line.split_once(':') {
                let v = v.trim().trim_matches('"').trim_matches('\'').to_string();
                match k.trim().to_ascii_lowercase().as_str() {
                    "name" => name = v,
                    "description" => description = v,
                    _ => {}
                }
            }
        }
        body = rest[end + 4..].trim_start_matches('-').to_string();
    } else {
        let mut lines = trimmed.lines();
        if let Some(first) = lines.next() {
            if let Some(h) = first.strip_prefix("# ") {
                name = h.trim().to_string();
                body = lines.collect::<Vec<_>>().join("\n");
            } else {
                body = trimmed.to_string();
            }
        }
    }
    let name = clean_line(&name.replace(['-', '_'], " "), 60);
    let name = {
        let mut c = name.chars();
        match c.next() {
            Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
            None => String::new(),
        }
    };
    let instructions = clean_block(&body, MAX_SKILL_CHARS);
    if name.is_empty() {
        return Err("A skill needs a name (a `name:` line or a # heading).".into());
    }
    if instructions.is_empty() {
        return Err("That skill has no instructions.".into());
    }
    Ok(Skill { id: String::new(), name, description: clean_line(&description, 200), instructions, enabled: false, source: "imported".into() })
}

/// Writes a skill as SKILL.md-style Markdown. The name in the front matter is the kebab-case
/// form that other tools expect; the heading keeps the display name.
pub fn skill_to_md(s: &Skill) -> String {
    let slug: String = s
        .name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|p| !p.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    let desc = s.description.replace('\n', " ");
    format!("---\nname: {}\ndescription: {}\n---\n\n# {}\n\n{}\n", slug, desc, s.name, s.instructions.trim())
}

// ---------------------------------------------------------------------------------------------
// The file
// ---------------------------------------------------------------------------------------------

static LOCK: Mutex<()> = Mutex::new(());

pub fn store_path() -> PathBuf {
    crate::config::config_dir().join("magic.json")
}

/// Loads the store (a missing or unreadable file is an empty store).
pub fn load() -> MagicStore {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    load_from(&store_path())
}

pub fn load_from(path: &std::path::Path) -> MagicStore {
    // Shared with Magic's gesture settings (magic/mod.rs): keep::save keeps each other's fields.
    crate::keep::load::<MagicStore>(path).sanitized()
}

/// Saves the store (sanitised first) and returns what was saved.
pub fn save(store: MagicStore) -> Result<MagicStore, String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    save_to(&store_path(), store)
}

pub fn save_to(path: &std::path::Path, store: MagicStore) -> Result<MagicStore, String> {
    let store = store.sanitized();
    // A saved step that isn't in the file yet has to pass the same check as Save as routine. One
    // that is stays, even if this Lens can't run it: a newer Lens may have written it.
    let known: Vec<SavedStep> = load_from(path).saved_runs.into_iter().flat_map(|r| r.steps).collect();
    for step in store.saved_runs.iter().flat_map(|r| &r.steps).filter(|s| !known.contains(s)) {
        super::saved_run::check(step)?;
    }
    crate::keep::save(path, &store).map_err(|e| format!("Couldn't save Lens Magic's routines and skills: {}", e))?;
    Ok(store)
}

/// What became of a routine that Lens learned by watching ([`add_learned`]).
#[derive(Debug, Clone, PartialEq)]
pub enum Learned {
    Kept(Routine, MagicStore),
    /// There is one of that name.
    Taken,
}

/// Keeps what Lens learned by watching the person (`pc::watch`), as a routine in words. `replace`: the one of that name goes.
pub fn add_learned(name: &str, steps: &[String], replace: bool) -> Result<Learned, String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    add_learned_to(&store_path(), name, steps, replace)
}

pub fn add_learned_to(path: &std::path::Path, name: &str, steps: &[String], replace: bool) -> Result<Learned, String> {
    let name = clean_line(name, 60);
    if name.is_empty() {
        return Err("Give it a name first.".into());
    }
    if steps.is_empty() {
        return Err("There are no steps to keep.".into());
    }
    let mut store = load_from(path);
    let same = |n: &str| n.to_lowercase() == name.to_lowercase();
    let there = store.routines.iter().position(|r| same(&r.name));
    if !replace && (there.is_some() || store.saved_runs.iter().any(|r| same(&r.name))) {
        return Ok(Learned::Taken);
    }
    store.saved_runs.retain(|r| !same(&r.name));
    let at = match there {
        // It stays where it was in the list, and what it is known by.
        Some(at) => {
            (store.routines[at].name, store.routines[at].steps) = (name, steps.to_vec());
            at
        }
        None if store.routines.len() >= MAX_ROUTINES => return Err(format!("You have {MAX_ROUTINES} routines. Delete one in Settings › Lens Magic first.")),
        None => {
            store.routines.push(Routine { id: String::new(), name, steps: steps.to_vec() });
            store.routines.len() - 1
        }
    };
    let store = save_to(path, store)?;
    let routine = store.routines.get(at).cloned().ok_or("Couldn't keep that routine.")?;
    Ok(Learned::Kept(routine, store))
}

/// A routine that can be run: its steps in words, or saved from a run.
#[derive(Debug, Clone, PartialEq)]
pub enum Named {
    Typed(Routine),
    Saved(SavedRun),
}

impl Named {
    pub fn name(&self) -> &str {
        match self {
            Named::Typed(r) => &r.name,
            Named::Saved(r) => &r.name,
        }
    }
}

const RUN: &[&str] = &["run ", "start ", "do ", "begin "];
const AGAIN: &[&str] = &[" again", " once more", " one more time"];
/// How much of a name has to be right when it was heard, and not typed.
const HEARD: f32 = 0.85;

/// Letters, digits and single spaces.
fn plain(s: &str) -> String {
    let t: String = s.chars().flat_map(char::to_lowercase).map(|c| if c.is_alphanumeric() { c } else { ' ' }).collect();
    t.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// "The weekly report" and "my weekly report routine" are both "weekly report".
fn key(name: &str) -> &str {
    let own = ["the ", "my "].iter().find_map(|p| name.strip_prefix(p)).unwrap_or(name);
    own.strip_suffix(" routine").unwrap_or(own)
}

/// The names that this may ask for, the likeliest first. A name alone could be a word for anything, so it needs "run", "do" or
/// "routine" with it.
fn names_in(said: &str) -> Vec<String> {
    let mut names = Vec::new();
    for t in [plain(super::intent::bare(said)), plain(&super::intent::normalize(said))] {
        let asked = RUN.iter().find_map(|r| t.strip_prefix(r)).or_else(|| Some(t.as_str()).filter(|t| t.ends_with(" routine")));
        let less = asked.and_then(|n| AGAIN.iter().find_map(|a| n.strip_suffix(a)));
        names.extend(asked.into_iter().chain(less).filter(|n| !key(n).is_empty()).map(str::to_string));
    }
    names
}

/// The routine that somebody asks for by its name: "run focus", "do the weekly report again", "start my wind down routine".
/// The ones saved from a run come first, newest first, as in Lens search. `nearly`: it was heard, and nothing else fits, so a
/// letter or two may be wrong.
pub fn asked_for(said: &str, nearly: bool, store: impl FnOnce() -> MagicStore) -> Option<Named> {
    let names = names_in(said);
    if names.is_empty() {
        return None;
    }
    let MagicStore { routines, saved_runs, .. } = store();
    let all: Vec<Named> = saved_runs.into_iter().rev().map(Named::Saved).chain(routines.into_iter().map(Named::Typed)).collect();
    let by = |fits: &dyn Fn(&str, &str) -> bool| names.iter().find_map(|n| all.iter().find(|r| fits(&plain(r.name()), n))).cloned();
    by(&|name, asked| name == asked).or_else(|| by(&|name, asked| key(name) == key(asked))).or_else(|| {
        let near = |r: &Named| {
            let name = plain(r.name());
            names.iter().map(|n| crate::voice::fuzzy::ratio(key(n), key(&name))).fold(0.0, f32::max)
        };
        let best = all.iter().filter(|_| nearly).map(|r| (r, near(r))).max_by(|a, b| a.1.total_cmp(&b.1))?;
        (best.1 >= HEARD).then(|| best.0.clone())
    })
}

/// Save as routine: adds what Lens just did, as a routine. Refuses the lot if one step can't be
/// kept, so what the person ticked is what they get.
pub fn add_run(name: &str, steps: &[SavedStep]) -> Result<(SavedRun, MagicStore), String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    add_run_to(&store_path(), name, steps)
}

pub fn add_run_to(path: &std::path::Path, name: &str, steps: &[SavedStep]) -> Result<(SavedRun, MagicStore), String> {
    let name = clean_line(name, 60);
    if name.is_empty() {
        return Err("Give the routine a name.".into());
    }
    if steps.is_empty() {
        return Err("Pick at least one step to save.".into());
    }
    if steps.len() > MAX_SAVED_STEPS {
        return Err(format!("A routine can hold {MAX_SAVED_STEPS} steps. Untick a few."));
    }
    let steps = steps.iter().map(super::saved_run::check).collect::<Result<Vec<_>, _>>()?;
    let mut store = load_from(path);
    if store.saved_runs.len() >= MAX_ROUTINES {
        return Err(format!("You have {MAX_ROUTINES} saved routines. Delete one in Settings › Lens Magic first."));
    }
    let same = |n: &str| n.to_lowercase() == name.to_lowercase();
    if store.routines.iter().any(|r| same(&r.name)) || store.saved_runs.iter().any(|r| same(&r.name)) {
        return Err(format!("You already have a routine called {name}. Pick another name."));
    }
    store.saved_runs.push(SavedRun { id: String::new(), name, steps });
    let store = save_to(path, store)?;
    let run = store.saved_runs.last().cloned().ok_or("Couldn't save that routine.")?;
    Ok((run, store))
}

/// "Reset": deletes the file and its copy.
pub fn forget_all() -> Result<(), String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    forget_at(&store_path())
}

pub fn forget_at(path: &std::path::Path) -> Result<(), String> {
    crate::keep::file::forget(path).map_err(|e| format!("Couldn't reset Lens Magic: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_enabled_skills_join_the_prompt() {
        let s = MagicStore {
            skills: vec![
                Skill { name: "Release notes".into(), instructions: "Group by feature.".into(), enabled: true, ..Default::default() },
                Skill { name: "Pirate".into(), instructions: "Talk like a pirate.".into(), enabled: false, ..Default::default() },
            ],
            ..Default::default()
        }
        .sanitized();
        let b = s.prompt_block();
        assert!(b.contains("## Release notes") && b.contains("Group by feature."));
        assert!(!b.contains("pirate"));
        assert_eq!(MagicStore::default().prompt_block(), "");
    }

    #[test]
    fn sanitize_caps_and_fixes_ids() {
        let s = MagicStore {
            routines: vec![
                Routine { name: "Start work".into(), steps: vec!["dark mode".into(); 40], ..Default::default() },
                Routine { name: "Wind down".into(), id: "r-1".into(), steps: vec!["  light   mode ".into(), "".into()] },
                Routine::default(),
            ],
            skills: vec![Skill { name: "Being written".into(), enabled: true, ..Default::default() }, Skill::default()],
            ..Default::default()
        }
        .sanitized();
        assert_eq!(s.routines.len(), 2);
        assert_eq!(s.routines[0].steps.len(), MAX_ROUTINE_STEPS);
        assert_eq!(s.routines[1].steps, vec!["light mode"]);
        assert_ne!(s.routines[0].id, s.routines[1].id);
        assert!(s.routines.iter().all(|r| !r.id.is_empty()));
        assert!(s.skills.len() == 1 && !s.skills[0].enabled, "one with no instructions yet is kept, off; a blank one isn't");
    }

    #[test]
    fn prompt_block_is_capped() {
        let s = MagicStore {
            skills: (0..30).map(|i| Skill { name: format!("S{}", i), instructions: "y".repeat(5000), enabled: true, ..Default::default() }).collect(),
            ..Default::default()
        }
        .sanitized();
        assert!(s.prompt_block().chars().count() <= MAX_PROMPT_BLOCK + 40);
    }

    #[test]
    fn skills_round_trip_as_skill_md() {
        let md = "---\nname: release-notes\ndescription: Use when writing release notes\n---\n\n# Release notes\n\nGroup changes by feature.\nKeep it short.\n";
        let s = parse_skill_md(md).unwrap();
        assert_eq!(s.name, "Release notes");
        assert_eq!(s.description, "Use when writing release notes");
        assert!(s.instructions.contains("Group changes by feature."));
        assert_eq!(s.source, "imported");
        assert!(!s.enabled, "an imported skill starts off");
        let out = skill_to_md(&s);
        assert!(out.starts_with("---\nname: release-notes\n"));
        let back = parse_skill_md(&out).unwrap();
        assert_eq!(back.name, s.name);
        assert!(back.instructions.contains("Keep it short."));
    }

    #[test]
    fn skills_without_front_matter_use_the_heading() {
        let s = parse_skill_md("# Write like me\nShort sentences. No jargon.").unwrap();
        assert_eq!(s.name, "Write like me");
        assert_eq!(s.instructions, "Short sentences. No jargon.");
        assert!(parse_skill_md("just text").is_err());
        assert!(parse_skill_md("---\nname: x\n").is_err());
        assert!(parse_skill_md("---\nname: x\n---\n").is_err());
    }

    #[test]
    fn save_load_and_reset() {
        let dir = std::env::temp_dir().join(format!("lens-magic-test-{}", std::process::id()));
        let path = dir.join("magic.json");
        let s = MagicStore { routines: vec![Routine { name: "Focus".into(), steps: vec!["do not disturb".into()], ..Default::default() }], ..Default::default() };
        let saved = save_to(&path, s).unwrap();
        assert_eq!(load_from(&path), saved);
        forget_at(&path).unwrap();
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0, "nor a copy of it");
        assert_eq!(load_from(&path), MagicStore::default());
        forget_at(&path).unwrap();
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_routine_is_asked_for_by_its_name() {
        let typed = |name: &str| Routine { id: name.to_lowercase(), name: name.into(), steps: vec!["dark mode".into()] };
        let saved = |id: &str, name: &str| SavedRun { id: id.into(), name: name.into(), steps: vec![] };
        let store = || MagicStore {
            routines: ["Focus", "Weekly report", "Morning routine", "Ship it now", "My focus", "Отчёт"].map(typed).into(),
            saved_runs: vec![saved("run-1", "Movie night"), saved("run-2", "Movie night")],
            ..Default::default()
        };
        let asked = |said: &str, nearly: bool| asked_for(said, nearly, store).map(|r| r.name().to_string());
        for (said, name) in [
            ("run focus", "Focus"),
            ("Start Focus.", "Focus"),
            ("run my focus", "My focus"),
            ("do the weekly report", "Weekly report"),
            ("Hey Lens, can you run the weekly report again please", "Weekly report"),
            ("run weekly report for me", "Weekly report"),
            ("my weekly report routine", "Weekly report"),
            ("begin the morning routine", "Morning routine"),
            ("run ship it now", "Ship it now"),
            ("run отчёт", "Отчёт"),
            ("do movie night once more", "Movie night"),
        ] {
            assert_eq!(asked(said, false).as_deref(), Some(name), "{said}");
        }
        assert_eq!(asked_for("run movie night", false, store), Some(Named::Saved(saved("run-2", "Movie night"))), "the newest");
        for other in ["focus", "weekly report", "run", "run the", "routine", "run notepad", "do not disturb", "open focus", "run weekly reports", "what is the weekly report", "focus mode on"] {
            assert_eq!(asked(other, false), None, "{other}");
        }
        // Heard, a letter or two may be wrong. Another name isn't.
        assert_eq!(asked("run weekly reports", true).as_deref(), Some("Weekly report"));
        for other in ["run notepad", "do not disturb", "run the monthly report", "start the daily report"] {
            assert_eq!(asked(other, true), None, "{other}");
        }
        // What asks for none doesn't read the file.
        assert_eq!(asked_for("what's the time", true, || panic!("read for nothing")), None);
    }

    #[test]
    fn what_lens_learned_by_watching_becomes_a_routine() {
        let dir = std::env::temp_dir().join(format!("lens-magic-learned-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join("magic.json");
        let steps = |s: &[&str]| s.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let learn = |name: &str, s: &[&str], replace| add_learned_to(&path, name, &steps(s), replace);
        let kept = |l: Result<Learned, String>| match l {
            Ok(Learned::Kept(routine, store)) => (routine, store),
            other => panic!("{other:?}"),
        };
        let (first, store) = kept(learn("  Weekly   report ", &["go to Notepad", "click \"Format\""], false));
        assert_eq!((first.name.as_str(), first.steps.len(), store.routines.len()), ("Weekly report", 2, 1));
        kept(learn("Wind down", &["turn on dark mode"], false));
        assert_eq!(load_from(&path).routines[0], first);

        // The name is taken, however it is written: they choose, and until then nothing changes.
        assert_eq!(learn("weekly REPORT", &["go to Word"], false), Ok(Learned::Taken));
        assert_eq!(load_from(&path).routines[0], first);
        // The new one goes where the old one was, and whatever knew that one knows this one.
        let (next, store) = kept(learn("weekly REPORT", &["go to Word"], true));
        assert_eq!((next.id.as_str(), next.name.as_str(), next.steps.as_slice()), (first.id.as_str(), "weekly REPORT", steps(&["go to Word"]).as_slice()));
        assert_eq!(store.routines.iter().map(|r| r.name.as_str()).collect::<Vec<_>>(), ["weekly REPORT", "Wind down"]);

        // What Lens did once and they saved is run by its name too.
        add_run_to(&path, "Movie night", &[volume(30)]).unwrap();
        assert_eq!(learn("movie night", &["go to Netflix"], false), Ok(Learned::Taken));
        let (_, store) = kept(learn("movie night", &["go to Netflix"], true));
        assert_eq!((store.saved_runs.len(), store.routines.len()), (0, 3));

        for (name, steps) in [("", &["go to Word"][..]), ("Empty", &[])] {
            assert!(learn(name, steps, false).is_err(), "{name}");
        }
        for i in store.routines.len()..MAX_ROUTINES {
            kept(learn(&format!("Routine {i}"), &["go to Word"], false));
        }
        assert!(learn("One more", &["go to Word"], false).unwrap_err().contains("Delete one"));
        kept(learn("Wind down", &["turn on night light"], true));
        let _ = std::fs::remove_dir_all(dir);
    }

    fn volume(level: i64) -> SavedStep {
        SavedStep { tool: "set_volume".into(), args: serde_json::json!({ "level": level }) }
    }

    #[test]
    fn a_run_is_saved_checked_and_survives_a_reload() {
        let dir = std::env::temp_dir().join(format!("lens-magic-run-{}", std::process::id()));
        let path = dir.join("magic.json");
        let (run, _) = add_run_to(&path, "  Movie   night ", &[volume(30)]).unwrap();
        assert_eq!((run.name.as_str(), run.steps.as_slice()), ("Movie night", &[volume(30)][..]));
        assert_eq!(load_from(&path).saved_runs, vec![run.clone()]);

        assert!(add_run_to(&path, "movie night", &[volume(1)]).unwrap_err().contains("already"));
        assert!(add_run_to(&path, "", &[volume(1)]).is_err());
        assert!(add_run_to(&path, "Empty", &[]).is_err());
        let bad = SavedStep { tool: "run_shell".into(), args: serde_json::json!({}) };
        assert!(add_run_to(&path, "Bad", &[volume(1), bad.clone()]).is_err());
        // The plain save can't bring a bad step in either.
        let mut store = load_from(&path);
        store.saved_runs[0].steps.push(bad);
        assert!(save_to(&path, store).is_err());
        assert_eq!(load_from(&path).saved_runs, vec![run], "nothing refused was written");
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Going back to an older Lens and forward again loses nothing, a step a newer Lens wrote
    /// survives this one, and a file from before saved runs still loads.
    #[test]
    fn saved_runs_survive_other_versions_of_lens() {
        #[derive(Default, Serialize, Deserialize)]
        #[serde(default)]
        struct OlderStore {
            version: u32,
            routines: Vec<Routine>,
            skills: Vec<Skill>,
        }
        let dir = std::env::temp_dir().join(format!("lens-magic-older-{}", std::process::id()));
        let path = dir.join("magic.json");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(&path, br#"{"version":1,"routines":[{"id":"r-1","name":"Focus","steps":["volume 20"]}],"skills":[]}"#).unwrap();
        assert_eq!(load_from(&path).routines.len(), 1);
        let (run, _) = add_run_to(&path, "Movie night", &[volume(30)]).unwrap();

        crate::keep::save(&path, &OlderStore { version: 1, ..Default::default() }).unwrap();
        assert_eq!(load_from(&path).saved_runs, vec![run]);

        let text = std::fs::read_to_string(&path).unwrap().replace("set_volume", "from_a_newer_lens");
        std::fs::write(&path, text).unwrap();
        let mut store = load_from(&path);
        store.saved_runs[0].name = "Film night".into();
        assert_eq!(save_to(&path, store).unwrap().saved_runs[0].steps[0].tool, "from_a_newer_lens");
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Lens Magic's own data never leaves the PC: this module has no network code at all.
    #[test]
    fn magic_store_has_no_network_code() {
        let src = include_str!("magic.rs");
        let code = src.split("#[cfg(test)]").next().unwrap();
        for banned in ["reqwest", "http://", "https://", "Transport", "TcpStream", "ureq"] {
            assert!(!code.contains(banned), "magic.rs must not contain {}", banned);
        }
    }
}
