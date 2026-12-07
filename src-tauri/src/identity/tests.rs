use super::*;

/// Stand-in for DPAPI: XOR, so sealed bytes differ from plain ones and a wrong "account" fails.
struct Fake(u8);
impl Protector for Fake {
    fn protect(&self, plain: &[u8]) -> Result<Vec<u8>, String> {
        let mut v = vec![0x4c, self.0];
        v.extend(plain.iter().map(|b| b ^ self.0));
        Ok(v)
    }
    fn unprotect(&self, sealed: &[u8]) -> Result<Vec<u8>, String> {
        if sealed.len() < 2 || sealed[0] != 0x4c || sealed[1] != self.0 {
            return Err("other account".into());
        }
        Ok(sealed[2..].iter().map(|b| b ^ self.0).collect())
    }
}

fn scratch(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("lens-identity-{tag}-{}-{}", std::process::id(), now_iso().replace(':', "")));
    let _ = std::fs::remove_dir_all(&d);
    d
}

fn store(dir: &PathBuf, account: u8) -> IdentityStore {
    IdentityStore::new(dir.clone(), Box::new(Fake(account)))
}

#[test]
fn base58_and_did_key_round_trip() {
    for v in [vec![], vec![0], vec![0, 0, 1], (0..=255).collect::<Vec<u8>>()] {
        assert_eq!(unbase58(&base58(&v)).unwrap(), v);
    }
    let pk = [7u8; 32];
    let did = did_key(&pk);
    assert!(did.starts_with("did:key:z6Mk"), "{did}");
    assert_eq!(did_public(&did).unwrap(), pk);
    assert!(short_id(&did).starts_with("lens:") && short_id(&did).len() == 14);
}

#[test]
fn base64_round_trip() {
    for n in 0..70 {
        let v: Vec<u8> = (0..n).map(|i| (i * 37) as u8).collect();
        assert_eq!(unb64(&b64(&v)).unwrap(), v);
    }
}

#[test]
fn canonical_sorts_keys_at_every_level() {
    let a: Value = serde_json::from_str(r#"{"b":1,"a":{"y":[1,{"d":2,"c":3}],"x":"é"}}"#).unwrap();
    assert_eq!(canonical(&a), r#"{"a":{"x":"é","y":[1,{"c":3,"d":2}]},"b":1}"#);
}

#[test]
fn create_makes_a_verifiable_id_and_never_writes_plain_keys() {
    let dir = scratch("create");
    let s = store(&dir, 9);
    assert!(!s.status().has_id);
    let st = s.create("  Campton \n", "CAMPTOP").unwrap();
    assert!(st.has_id && !st.locked);
    assert_eq!(st.profile.as_ref().unwrap()["name"], "Campton");
    assert_eq!(st.devices.len(), 1);
    let public = std::fs::read_to_string(dir.join(PUBLIC_FILE)).unwrap();
    assert!(!public.contains("PRIVATE") && !public.contains("pkcs8"));
    let card = s.card().unwrap();
    assert!(read_card(&card.to_string()).is_ok());
    assert!(s.create("Again", "x").is_err(), "a second create must not overwrite the ID");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn profile_changes_are_signed_and_tampering_is_caught() {
    let dir = scratch("profile");
    let s = store(&dir, 3);
    s.create("Campton", "PC").unwrap();
    let mut ch = Map::new();
    ch.insert("pronouns".into(), json!("they/them"));
    ch.insert("theme".into(), json!({ "look": "obsidian", "dock": "matte" }));
    ch.insert("id".into(), json!("did:key:zfake"));
    let st = s.set_profile(&ch).unwrap();
    let p = st.profile.unwrap();
    assert_eq!(p["theme"]["look"], "obsidian");
    assert_ne!(p["id"], "did:key:zfake", "id can't be changed");
    let mut card = s.card().unwrap();
    assert!(verify_public(&card).is_ok());
    card["profile"]["name"] = json!("Someone else");
    assert!(verify_public(&card).is_err());
    let mut empty = Map::new();
    empty.insert("name".into(), json!("   "));
    assert!(s.set_profile(&empty).is_err());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn another_windows_account_sees_a_locked_id_and_cannot_sign() {
    let dir = scratch("locked");
    store(&dir, 1).create("Campton", "PC").unwrap();
    let other = store(&dir, 2);
    let st = other.status();
    assert!(st.has_id && st.locked);
    assert!(other.card().is_ok(), "the public card still exports");
    assert!(other.sign_challenge("tribe.example", "abc").is_err());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn sign_in_proof_checks_audience_challenge_and_device() {
    let dir = scratch("signin");
    let s = store(&dir, 5);
    s.create("Campton", "PC").unwrap();
    let card = s.card().unwrap();
    let proof = s.sign_challenge("tribe.example", "n0nce").unwrap();
    assert!(verify_sign_in(&card, &proof, "tribe.example", "n0nce"));
    assert!(!verify_sign_in(&card, &proof, "evil.example", "n0nce"));
    assert!(!verify_sign_in(&card, &proof, "tribe.example", "other"));
    let other_dir = scratch("signin-other");
    let o = store(&other_dir, 5);
    o.create("Mallory", "PC").unwrap();
    assert!(!verify_sign_in(&o.card().unwrap(), &proof, "tribe.example", "n0nce"));
    let _ = std::fs::remove_dir_all(&dir);
    let _ = std::fs::remove_dir_all(&other_dir);
}

#[test]
fn survives_updates_newer_fields_are_kept_and_old_files_migrate() {
    let dir = scratch("update");
    let s = store(&dir, 7);
    s.create("Campton", "PC").unwrap();
    // A newer Lens added a top-level field and a profile field (signed by it).
    let path = dir.join(PUBLIC_FILE);
    let mut doc: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    doc["fromTheFuture"] = json!({ "sync": true });
    doc["schema"] = json!(SCHEMA + 1);
    std::fs::write(&path, doc.to_string()).unwrap();
    let mut ch = Map::new();
    ch.insert("pets".into(), json!(["blob"]));
    s.set_profile(&ch).unwrap();
    let after: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    assert_eq!(after["fromTheFuture"]["sync"], true, "an older Lens keeps what it doesn't know");
    assert_eq!(after["schema"], json!(SCHEMA + 1), "and doesn't downgrade the schema");
    // A file written before `schema` existed reads as schema 1.
    let mut old = after.clone();
    old.as_object_mut().unwrap().remove("schema");
    assert_eq!(migrate(old)["schema"], json!(1));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn a_damaged_public_file_is_kept_aside_not_lost() {
    let dir = scratch("damaged");
    let s = store(&dir, 4);
    s.create("Campton", "PC").unwrap();
    std::fs::write(dir.join(PUBLIC_FILE), b"{ not json").unwrap();
    assert!(!s.status().has_id);
    let kept = std::fs::read_dir(&dir).unwrap().filter_map(|e| e.ok()).any(|e| e.file_name().to_string_lossy().contains("unreadable"));
    assert!(kept);
    assert!(s.create("Again", "PC").is_err(), "keys are still here, so no new ID over them");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn recovery_kit_brings_the_same_id_back_on_a_new_pc_only_with_its_code() {
    let dir = scratch("kit");
    let s = store(&dir, 6);
    s.create("Campton", "CAMPTOP").unwrap();
    let mut ch = Map::new();
    ch.insert("pronouns".into(), json!("they/them"));
    s.set_profile(&ch).unwrap();
    let before = s.status();
    let (text, code) = s.kit().unwrap();
    assert!(!text.contains("PRIVATE") && !text.contains(&code), "the kit file never holds its code");
    assert_eq!(code.len(), 29);
    // A new PC (another Windows account, fresh folder).
    let new_dir = scratch("kit-new");
    let n = store(&new_dir, 8);
    assert!(n.restore(&text, "AAAA-AAAA-AAAA-AAAA-AAAA-AAAA", "LAPTOP").is_err(), "wrong code");
    let typed = code.to_lowercase().replace('-', " ").replace('0', "o");
    let after = n.restore(&text, &typed, "LAPTOP").unwrap();
    assert_eq!(after.id, before.id, "same Lens ID");
    assert_eq!(after.profile.as_ref().unwrap()["pronouns"], "they/them");
    assert_eq!(after.devices.len(), 2);
    assert!(verify_public(&n.card().unwrap()).is_ok());
    assert!(n.restore(&text, &code, "LAPTOP").is_err(), "never over an ID that's already here");
    let _ = std::fs::remove_dir_all(&dir);
    let _ = std::fs::remove_dir_all(&new_dir);
}

#[test]
fn a_locked_id_can_be_brought_back_only_by_its_own_kit() {
    let dir = scratch("relock");
    let s = store(&dir, 1);
    s.create("Campton", "PC").unwrap();
    let (text, code) = s.kit().unwrap();
    let other_dir = scratch("relock-other");
    let o = store(&other_dir, 1);
    o.create("Someone", "PC").unwrap();
    let (other_text, other_code) = o.kit().unwrap();
    // Same folder, another Windows account: locked.
    let locked = store(&dir, 2);
    assert!(locked.status().locked);
    assert!(locked.restore(&other_text, &other_code, "PC").is_err(), "a different ID can't replace it");
    let back = locked.restore(&text, &code, "PC").unwrap();
    assert!(!back.locked && back.id == s.status().id);
    let _ = std::fs::remove_dir_all(&dir);
    let _ = std::fs::remove_dir_all(&other_dir);
}
