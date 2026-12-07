//! Lens ID: a person's identity, made on this PC (docs/plans/lens-accounts.md).
//!
//! * **Root key** (Ed25519): made once; signs device keys and nothing else day to day.
//! * **Device key** (Ed25519): one per PC or phone, certified by the root; signs the profile.
//! * Both private keys are sealed with the same protector as AI keys (Windows DPAPI, current
//!   user) and never leave the backend: no command returns them, logs them or puts them in errors.
//! * The public part (`identity.json`) is a signed profile plus device certificates.
//!
//! Following a person across updates (the plan's "Your ID follows every update"):
//! * Everything lives in `%APPDATA%\LensUI\identity\`, outside the install folder, so updates,
//!   reinstalls, dev and release builds and rollbacks all find the same ID.
//! * `identity.json` carries `schema`; a newer file is read by an older Lens without dropping what
//!   it doesn't know (profile fields stay as JSON, signatures cover the canonical JSON), and an
//!   older file is upgraded in place by [`migrate`].
//! * Writes are atomic (temp file + rename) and a damaged file is copied aside, never deleted.
//!
//! The ID itself is the root public key, written as a W3C `did:key` (`did:key:z6Mk…`) and shown
//! short as `lens:XXXX-XXXX`.

use crate::ai::secrets::Protector;
use ring::rand::SystemRandom;
use ring::signature::{Ed25519KeyPair, KeyPair, UnparsedPublicKey, ED25519};
use serde_json::{json, Map, Value};
use std::path::PathBuf;
use std::sync::Mutex;

/// The `identity.json` layout this build writes. Bump with a step in [`migrate`].
pub const SCHEMA: u64 = 1;
/// The ID card file format (`.lensid`).
pub const CARD_KIND: &str = "lens-id-card";

const PUBLIC_FILE: &str = "identity.json";
const ROOT_FILE: &str = "root.key.bin";
const DEVICE_FILE: &str = "device.key.bin";

static WRITING: Mutex<()> = Mutex::new(());

// ---------------------------------------------------------------- encodings

const B58: &[u8; 58] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

fn base58(bytes: &[u8]) -> String {
    let zeros = bytes.iter().take_while(|b| **b == 0).count();
    let mut digits: Vec<u8> = Vec::new();
    for &b in bytes {
        let mut carry = b as u32;
        for d in digits.iter_mut() {
            carry += (*d as u32) << 8;
            *d = (carry % 58) as u8;
            carry /= 58;
        }
        while carry > 0 {
            digits.push((carry % 58) as u8);
            carry /= 58;
        }
    }
    let mut s = String::with_capacity(zeros + digits.len());
    s.extend(std::iter::repeat('1').take(zeros));
    s.extend(digits.iter().rev().map(|d| B58[*d as usize] as char));
    s
}

fn unbase58(s: &str) -> Option<Vec<u8>> {
    let zeros = s.bytes().take_while(|b| *b == b'1').count();
    let mut bytes: Vec<u8> = Vec::new();
    for c in s.bytes() {
        let mut carry = B58.iter().position(|x| *x == c)? as u32;
        for b in bytes.iter_mut() {
            carry += (*b as u32) * 58;
            *b = (carry & 0xff) as u8;
            carry >>= 8;
        }
        while carry > 0 {
            bytes.push((carry & 0xff) as u8);
            carry >>= 8;
        }
    }
    let mut out = vec![0u8; zeros];
    out.extend(bytes.iter().rev());
    Some(out)
}

const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

fn b64(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 4 / 3 + 4);
    for chunk in bytes.chunks(3) {
        let n = (chunk[0] as u32) << 16 | (*chunk.get(1).unwrap_or(&0) as u32) << 8 | *chunk.get(2).unwrap_or(&0) as u32;
        for i in 0..=chunk.len() {
            s.push(B64[((n >> (18 - 6 * i)) & 63) as usize] as char);
        }
    }
    s
}

fn unb64(s: &str) -> Option<Vec<u8>> {
    let mut out = Vec::with_capacity(s.len() * 3 / 4);
    let (mut acc, mut bits) = (0u32, 0u32);
    for c in s.bytes() {
        acc = acc << 6 | B64.iter().position(|x| *x == c)? as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits & 0xff) as u8);
        }
    }
    Some(out)
}

/// `did:key` for an Ed25519 public key (multicodec 0xed01, base58btc multibase).
pub fn did_key(public: &[u8]) -> String {
    let mut v = vec![0xed, 0x01];
    v.extend_from_slice(public);
    format!("did:key:z{}", base58(&v))
}

/// The public key inside a `did:key` (Ed25519 only).
pub fn did_public(did: &str) -> Option<Vec<u8>> {
    let bytes = unbase58(did.strip_prefix("did:key:z")?)?;
    (bytes.len() == 34 && bytes[0] == 0xed && bytes[1] == 0x01).then(|| bytes[2..].to_vec())
}

/// The short form people see: `lens:` plus 8 characters from a hash of the key, in two groups.
pub fn short_id(did: &str) -> String {
    const ABC: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O, U
    let h = ring::digest::digest(&ring::digest::SHA256, did.as_bytes());
    let n = u64::from_be_bytes(h.as_ref()[..8].try_into().unwrap());
    let c: String = (0..8).map(|i| ABC[((n >> (59 - 5 * i)) & 31) as usize] as char).collect();
    format!("lens:{}-{}", &c[..4], &c[4..])
}

/// JSON with object keys sorted and no spaces: what signatures cover, so the same document signs
/// the same on every build whatever order its fields were written in.
pub fn canonical(v: &Value) -> String {
    match v {
        Value::Object(m) => {
            let mut keys: Vec<&String> = m.keys().collect();
            keys.sort();
            let inner: Vec<String> = keys.iter().map(|k| format!("{}:{}", Value::String((*k).clone()), canonical(&m[*k]))).collect();
            format!("{{{}}}", inner.join(","))
        }
        Value::Array(a) => format!("[{}]", a.iter().map(canonical).collect::<Vec<_>>().join(",")),
        other => other.to_string(),
    }
}

// ---------------------------------------------------------------- signing

/// The bytes a document's signature covers: the document without its `sig` field.
fn signed_bytes(doc: &Value) -> Vec<u8> {
    let mut d = doc.clone();
    if let Value::Object(m) = &mut d {
        m.remove("sig");
    }
    canonical(&d).into_bytes()
}

fn sign_doc(key: &Ed25519KeyPair, doc: &mut Value) {
    let sig = key.sign(&signed_bytes(doc));
    if let Value::Object(m) = doc {
        m.insert("sig".into(), Value::String(b64(sig.as_ref())));
    }
}

fn verify_doc(public: &[u8], doc: &Value) -> bool {
    let Some(sig) = doc.get("sig").and_then(Value::as_str).and_then(unb64) else {
        return false;
    };
    UnparsedPublicKey::new(&ED25519, public).verify(&signed_bytes(doc), &sig).is_ok()
}

fn new_pkcs8() -> Result<Vec<u8>, String> {
    Ed25519KeyPair::generate_pkcs8(&SystemRandom::new())
        .map(|d| d.as_ref().to_vec())
        .map_err(|_| "Couldn't make a new key on this PC.".to_string())
}

fn now_iso() -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (days, rem) = (secs / 86_400, secs % 86_400);
    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
    let z = days as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rem / 3600, rem % 3600 / 60, rem % 60)
}

// ---------------------------------------------------------------- documents

/// A device certificate: the root says "this device key is mine".
fn device_cert(root: &Ed25519KeyPair, device_public: &[u8], name: &str) -> Value {
    let mut c = json!({
        "kind": "lens-device",
        "id": did_key(root.public_key().as_ref()),
        "device": did_key(device_public),
        "name": name,
        "created": now_iso(),
    });
    sign_doc(root, &mut c);
    c
}

/// Checks a whole public identity (a card or `identity.json`'s public part): every device
/// certificate is signed by the ID's root, and the profile is signed by one of those devices.
pub fn verify_public(doc: &Value) -> Result<(), String> {
    let id = doc.get("id").and_then(Value::as_str).ok_or("This isn't a Lens ID.")?;
    let root = did_public(id).ok_or("This Lens ID is damaged.")?;
    let devices = doc.get("devices").and_then(Value::as_array).ok_or("This Lens ID has no devices.")?;
    let mut keys = Vec::new();
    for c in devices {
        if c.get("id").and_then(Value::as_str) != Some(id) || !verify_doc(&root, c) {
            return Err("A device on this Lens ID isn't signed by it.".into());
        }
        if c.get("revoked").and_then(Value::as_bool) == Some(true) {
            continue;
        }
        if let Some(k) = c.get("device").and_then(Value::as_str).and_then(did_public) {
            keys.push((c["device"].as_str().unwrap_or_default().to_string(), k));
        }
    }
    let profile = doc.get("profile").ok_or("This Lens ID has no profile.")?;
    if profile.get("id").and_then(Value::as_str) != Some(id) {
        return Err("The profile belongs to a different Lens ID.".into());
    }
    let by = profile.get("by").and_then(Value::as_str).unwrap_or_default();
    match keys.iter().find(|(d, _)| d == by) {
        Some((_, k)) if verify_doc(k, profile) => Ok(()),
        _ => Err("The profile isn't signed by a device on this Lens ID.".into()),
    }
}

/// Upgrades an older `identity.json` to [`SCHEMA`]. A newer one is left as it is (an older Lens
/// reads what it knows and keeps the rest).
pub fn migrate(mut doc: Value) -> Value {
    let from = doc.get("schema").and_then(Value::as_u64).unwrap_or(0);
    if from < 1 {
        // Schema 0 never shipped; a file without `schema` is treated as 1.
        if let Value::Object(m) = &mut doc {
            m.insert("schema".into(), json!(1));
        }
    }
    doc
}

// ---------------------------------------------------------------- the store

/// What the frontend may see. Never holds a private key.
#[derive(serde::Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct IdentityStatus {
    pub has_id: bool,
    pub id: Option<String>,
    pub short_id: Option<String>,
    pub profile: Option<Value>,
    pub devices: Vec<Value>,
    pub this_device: Option<String>,
    /// The ID's public files are here but the keys can't be unlocked (another Windows account,
    /// or the keys were removed). The person can still export the card, not sign.
    pub locked: bool,
}

pub struct IdentityStore {
    dir: PathBuf,
    protector: Box<dyn Protector>,
}

impl IdentityStore {
    pub fn new(dir: PathBuf, protector: Box<dyn Protector>) -> Self {
        IdentityStore { dir, protector }
    }

    /// `%APPDATA%\LensUI\identity` with DPAPI: outside the install folder, so every update,
    /// reinstall and build of Lens for this Windows user finds the same ID.
    pub fn system() -> Self {
        IdentityStore::new(crate::config::config_dir().join("identity"), crate::ai::secrets::default_protector())
    }

    fn read_public(&self) -> Option<Value> {
        let path = self.dir.join(PUBLIC_FILE);
        let text = std::fs::read(&path).ok()?;
        match serde_json::from_slice::<Value>(&text) {
            Ok(v) => Some(migrate(v)),
            Err(_) => {
                let aside = self.dir.join(format!("{PUBLIC_FILE}.unreadable-{}", now_iso().replace(':', "")));
                let _ = std::fs::copy(&path, aside);
                None
            }
        }
    }

    fn write(&self, name: &str, bytes: &[u8]) -> Result<(), String> {
        std::fs::create_dir_all(&self.dir).map_err(|_| "Couldn't make the Lens ID folder.".to_string())?;
        let path = self.dir.join(name);
        let tmp = path.with_extension("tmp");
        std::fs::write(&tmp, bytes).map_err(|_| "Couldn't save your Lens ID.".to_string())?;
        std::fs::rename(&tmp, &path).map_err(|_| {
            let _ = std::fs::remove_file(&tmp);
            "Couldn't save your Lens ID.".to_string()
        })
    }

    fn key(&self, name: &str) -> Result<Ed25519KeyPair, String> {
        let sealed = std::fs::read(self.dir.join(name)).map_err(|_| "This PC doesn't hold the keys for your Lens ID.".to_string())?;
        let plain = self
            .protector
            .unprotect(&sealed)
            .map_err(|_| "Your Lens ID's keys couldn't be unlocked on this Windows account.".to_string())?;
        Ed25519KeyPair::from_pkcs8(&plain).map_err(|_| "Your Lens ID's keys are damaged.".to_string())
    }

    pub fn status(&self) -> IdentityStatus {
        let Some(doc) = self.read_public() else {
            return IdentityStatus { has_id: false, id: None, short_id: None, profile: None, devices: vec![], this_device: None, locked: false };
        };
        let id = doc.get("id").and_then(Value::as_str).map(str::to_string);
        IdentityStatus {
            has_id: id.is_some(),
            short_id: id.as_deref().map(short_id),
            profile: doc.get("profile").cloned(),
            devices: doc.get("devices").and_then(Value::as_array).cloned().unwrap_or_default(),
            this_device: doc.get("thisDevice").and_then(Value::as_str).map(str::to_string),
            locked: self.key(DEVICE_FILE).is_err(),
            id,
        }
    }

    /// Makes a new Lens ID on this PC. Refuses if one is already here, so nothing is overwritten.
    pub fn create(&self, name: &str, device_name: &str) -> Result<IdentityStatus, String> {
        let _g = WRITING.lock().unwrap_or_else(|e| e.into_inner());
        if self.dir.join(PUBLIC_FILE).exists() || self.dir.join(ROOT_FILE).exists() {
            return Err("This PC already has a Lens ID.".into());
        }
        let name = clean_name(name).ok_or("Give your Lens ID a name.")?;
        let root_pk = new_pkcs8()?;
        let dev_pk = new_pkcs8()?;
        let root = Ed25519KeyPair::from_pkcs8(&root_pk).map_err(|_| "Couldn't make a new key on this PC.".to_string())?;
        let dev = Ed25519KeyPair::from_pkcs8(&dev_pk).map_err(|_| "Couldn't make a new key on this PC.".to_string())?;
        let id = did_key(root.public_key().as_ref());
        let device = did_key(dev.public_key().as_ref());
        let cert = device_cert(&root, dev.public_key().as_ref(), clean_name(device_name).as_deref().unwrap_or("This PC"));
        let mut profile = json!({ "v": 1, "id": id, "name": name, "updated": now_iso(), "by": device });
        sign_doc(&dev, &mut profile);
        let doc = json!({ "schema": SCHEMA, "id": id, "thisDevice": device, "devices": [cert], "profile": profile });
        // Keys first: a public file without keys reads as "locked", never as a fake ID.
        self.write(ROOT_FILE, &self.protector.protect(&root_pk)?)?;
        self.write(DEVICE_FILE, &self.protector.protect(&dev_pk)?)?;
        self.write(PUBLIC_FILE, serde_json::to_string_pretty(&doc).unwrap_or_default().as_bytes())?;
        Ok(self.status())
    }

    /// Changes profile fields (`name`, `picture`, `pronouns`, `theme`, `pets`, …) and re-signs.
    /// `id`, `by`, `v`, `updated` and `sig` are Lens's own and can't be set this way. A field set
    /// to `null` is removed.
    pub fn set_profile(&self, changes: &Map<String, Value>) -> Result<IdentityStatus, String> {
        let _g = WRITING.lock().unwrap_or_else(|e| e.into_inner());
        let mut doc = self.read_public().ok_or("There's no Lens ID on this PC yet.")?;
        let dev = self.key(DEVICE_FILE)?;
        let mut profile = doc.get("profile").cloned().unwrap_or_else(|| json!({}));
        let p = profile.as_object_mut().ok_or("Your profile is damaged.")?;
        for (k, v) in changes {
            if matches!(k.as_str(), "id" | "by" | "v" | "updated" | "sig") {
                continue;
            }
            if k == "name" {
                let n = v.as_str().and_then(clean_name).ok_or("Your name can't be empty.")?;
                p.insert(k.clone(), Value::String(n));
            } else if v.is_null() {
                p.remove(k);
            } else {
                p.insert(k.clone(), v.clone());
            }
        }
        p.insert("updated".into(), Value::String(now_iso()));
        p.insert("by".into(), Value::String(did_key(dev.public_key().as_ref())));
        sign_doc(&dev, &mut profile);
        doc["profile"] = profile;
        self.write(PUBLIC_FILE, serde_json::to_string_pretty(&doc).unwrap_or_default().as_bytes())?;
        Ok(self.status())
    }

    /// The ID card (`.lensid`): the public profile and device certificates. Never a key.
    pub fn card(&self) -> Result<Value, String> {
        let doc = self.read_public().ok_or("There's no Lens ID on this PC yet.")?;
        Ok(json!({
            "kind": CARD_KIND,
            "v": 1,
            "id": doc["id"],
            "profile": doc["profile"],
            "devices": doc["devices"],
        }))
    }

    /// Signs a challenge from a site or app with this device's key, for sign-in. The caller
    /// (Lens Browser, TribeCode) must already have the person's yes for that site.
    #[allow(dead_code)] // Lens Browser sign-in (0.7 wave 4) calls it; tests cover it now.
    pub fn sign_challenge(&self, audience: &str, challenge: &str) -> Result<Value, String> {
        let doc = self.read_public().ok_or("There's no Lens ID on this PC yet.")?;
        let dev = self.key(DEVICE_FILE)?;
        let mut proof = json!({
            "kind": "lens-sign-in",
            "id": doc["id"],
            "by": did_key(dev.public_key().as_ref()),
            "aud": audience,
            "challenge": challenge,
            "at": now_iso(),
        });
        sign_doc(&dev, &mut proof);
        Ok(proof)
    }
}

/// Reads an ID card someone shared and checks every signature. Returns the card on success.
pub fn read_card(text: &str) -> Result<Value, String> {
    let card: Value = serde_json::from_str(text).map_err(|_| "That file isn't a Lens ID card.".to_string())?;
    if card.get("kind").and_then(Value::as_str) != Some(CARD_KIND) {
        return Err("That file isn't a Lens ID card.".into());
    }
    verify_public(&card)?;
    Ok(card)
}

/// Checks a sign-in proof against the card of the person it claims to be.
#[allow(dead_code)] // TribeCode's "Continue with Lens ID" (0.8) and Lens Chat use it; tests cover it now.
pub fn verify_sign_in(card: &Value, proof: &Value, audience: &str, challenge: &str) -> bool {
    if verify_public(card).is_err()
        || proof.get("id") != card.get("id")
        || proof.get("aud").and_then(Value::as_str) != Some(audience)
        || proof.get("challenge").and_then(Value::as_str) != Some(challenge)
    {
        return false;
    }
    let by = proof.get("by").and_then(Value::as_str).unwrap_or_default();
    let known = card["devices"].as_array().map_or(false, |d| {
        d.iter().any(|c| c.get("device").and_then(Value::as_str) == Some(by) && c.get("revoked").and_then(Value::as_bool) != Some(true))
    });
    known && did_public(by).map_or(false, |k| verify_doc(&k, proof))
}

fn clean_name(s: &str) -> Option<String> {
    let n: String = s.chars().filter(|c| !c.is_control()).collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ");
    let n: String = n.chars().take(48).collect();
    (!n.is_empty()).then_some(n)
}


// ---------------------------------------------------------------- recovery kit

/// The Recovery kit file format (`.lenskit`).
pub const KIT_KIND: &str = "lens-recovery-kit";
const KIT_ITER: u32 = 600_000;

/// A kit code: 6 groups of 4 Crockford characters (120 bits), shown once and never stored.
fn new_kit_code() -> Result<String, String> {
    const ABC: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let mut raw = [0u8; 24];
    ring::rand::SecureRandom::fill(&SystemRandom::new(), &mut raw).map_err(|_| "Couldn't make a kit code.".to_string())?;
    let chars: Vec<char> = raw.iter().map(|b| ABC[(*b & 31) as usize] as char).collect();
    Ok(chars.chunks(4).map(|c| c.iter().collect::<String>()).collect::<Vec<_>>().join("-"))
}

/// Typed codes are forgiving: any case, spaces or dashes, and O/I/L read as 0/1/1.
fn normalize_code(code: &str) -> String {
    code.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| match c.to_ascii_uppercase() {
            'O' => '0',
            'I' | 'L' => '1',
            u => u,
        })
        .collect()
}

fn kit_key(code: &str, salt: &[u8], iter: u32) -> ring::aead::LessSafeKey {
    let mut key = [0u8; 32];
    ring::pbkdf2::derive(ring::pbkdf2::PBKDF2_HMAC_SHA256, std::num::NonZeroU32::new(iter.max(1)).unwrap(), salt, normalize_code(code).as_bytes(), &mut key);
    ring::aead::LessSafeKey::new(ring::aead::UnboundKey::new(&ring::aead::AES_256_GCM, &key).expect("32-byte key"))
}

impl IdentityStore {
    /// Makes a Recovery kit: the root key and public identity, encrypted with a new kit code.
    /// Returns (file text, code). The code is never written anywhere by Lens.
    pub fn kit(&self) -> Result<(String, String), String> {
        let doc = self.read_public().ok_or("There's no Lens ID on this PC yet.")?;
        let sealed = std::fs::read(self.dir.join(ROOT_FILE)).map_err(|_| "This PC doesn't hold the main key for your Lens ID.".to_string())?;
        let root = self.protector.unprotect(&sealed).map_err(|_| "Your Lens ID's keys couldn't be unlocked on this Windows account.".to_string())?;
        let mut public = doc.clone();
        if let Value::Object(m) = &mut public {
            m.remove("thisDevice");
        }
        let plain = json!({ "root": b64(&root), "public": public }).to_string();
        let code = new_kit_code()?;
        let rng = SystemRandom::new();
        let (mut salt, mut nonce) = ([0u8; 16], [0u8; 12]);
        ring::rand::SecureRandom::fill(&rng, &mut salt).map_err(|_| "Couldn't make the kit.".to_string())?;
        ring::rand::SecureRandom::fill(&rng, &mut nonce).map_err(|_| "Couldn't make the kit.".to_string())?;
        let mut data = plain.into_bytes();
        kit_key(&code, &salt, KIT_ITER)
            .seal_in_place_append_tag(ring::aead::Nonce::assume_unique_for_key(nonce), ring::aead::Aad::from(KIT_KIND.as_bytes()), &mut data)
            .map_err(|_| "Couldn't make the kit.".to_string())?;
        let file = json!({
            "kind": KIT_KIND, "v": 1, "id": doc["id"], "made": now_iso(),
            "kdf": { "name": "pbkdf2-sha256", "iter": KIT_ITER, "salt": b64(&salt) },
            "nonce": b64(&nonce), "data": b64(&data),
        });
        Ok((serde_json::to_string_pretty(&file).unwrap_or_default(), code))
    }

    /// Brings a Lens ID back onto this PC from a Recovery kit and its code. Adds this PC as a new
    /// device (signed by the root) and re-signs the profile with it. Refuses if an ID is here.
    pub fn restore(&self, kit_text: &str, code: &str, device_name: &str) -> Result<IdentityStatus, String> {
        let _g = WRITING.lock().unwrap_or_else(|e| e.into_inner());
        // An ID whose keys this Windows account can't unlock may be replaced by its own kit only.
        let here = self.read_public().and_then(|d| d.get("id").and_then(Value::as_str).map(str::to_string));
        let usable = self.key(DEVICE_FILE).is_ok();
        if usable || (here.is_none() && self.dir.join(ROOT_FILE).exists()) {
            return Err("This PC already has a Lens ID.".into());
        }
        let kit: Value = serde_json::from_str(kit_text).map_err(|_| "That file isn't a Lens Recovery kit.".to_string())?;
        if kit.get("kind").and_then(Value::as_str) != Some(KIT_KIND) {
            return Err("That file isn't a Lens Recovery kit.".into());
        }
        let field = |v: &Value| v.as_str().and_then(unb64);
        let salt = field(&kit["kdf"]["salt"]).ok_or("This Recovery kit is damaged.")?;
        let iter = kit["kdf"]["iter"].as_u64().unwrap_or(KIT_ITER as u64) as u32;
        let nonce: [u8; 12] = field(&kit["nonce"]).and_then(|n| n.try_into().ok()).ok_or("This Recovery kit is damaged.")?;
        let mut data = field(&kit["data"]).ok_or("This Recovery kit is damaged.")?;
        let plain = kit_key(code, &salt, iter)
            .open_in_place(ring::aead::Nonce::assume_unique_for_key(nonce), ring::aead::Aad::from(KIT_KIND.as_bytes()), &mut data)
            .map_err(|_| "That code doesn't open this kit. Check it and try again.".to_string())?;
        let inner: Value = serde_json::from_slice(plain).map_err(|_| "This Recovery kit is damaged.".to_string())?;
        let root_pk = inner["root"].as_str().and_then(unb64).ok_or("This Recovery kit is damaged.")?;
        let root = Ed25519KeyPair::from_pkcs8(&root_pk).map_err(|_| "This Recovery kit is damaged.".to_string())?;
        let mut doc = migrate(inner["public"].clone());
        let id = did_key(root.public_key().as_ref());
        if doc.get("id").and_then(Value::as_str) != Some(id.as_str()) {
            return Err("This Recovery kit is damaged.".into());
        }
        if here.as_deref().is_some_and(|h| h != id) {
            return Err("This PC already has a different Lens ID.".into());
        }
        let dev_pk = new_pkcs8()?;
        let dev = Ed25519KeyPair::from_pkcs8(&dev_pk).map_err(|_| "Couldn't make a new key on this PC.".to_string())?;
        let device = did_key(dev.public_key().as_ref());
        let cert = device_cert(&root, dev.public_key().as_ref(), clean_name(device_name).as_deref().unwrap_or("This PC"));
        let mut profile = doc.get("profile").cloned().unwrap_or_else(|| json!({ "v": 1, "id": id, "name": "Me" }));
        if let Value::Object(p) = &mut profile {
            p.insert("by".into(), Value::String(device.clone()));
            p.insert("updated".into(), Value::String(now_iso()));
        }
        sign_doc(&dev, &mut profile);
        let m = doc.as_object_mut().ok_or("This Recovery kit is damaged.")?;
        let devices = m.entry("devices").or_insert_with(|| json!([]));
        if let Value::Array(a) = devices {
            a.push(cert);
        }
        m.insert("profile".into(), profile);
        m.insert("thisDevice".into(), Value::String(device));
        self.write(ROOT_FILE, &self.protector.protect(&root_pk)?)?;
        self.write(DEVICE_FILE, &self.protector.protect(&dev_pk)?)?;
        self.write(PUBLIC_FILE, serde_json::to_string_pretty(&doc).unwrap_or_default().as_bytes())?;
        Ok(self.status())
    }
}

/// Where Lens saves files the person keeps: Documents\Lens, else Lens's own folder.
fn keep_dir() -> PathBuf {
    crate::tester::user_profile()
        .map(|p| PathBuf::from(p).join("Documents").join("Lens"))
        .filter(|p| std::fs::create_dir_all(p).is_ok())
        .unwrap_or_else(|| crate::config::config_dir().join("identity"))
}

fn save_and_show(stem: &str, ext: &str, text: &str) -> Result<String, String> {
    let dir = keep_dir();
    let path = crate::tester::unique_path(&dir, stem, ext);
    std::fs::write(&path, text).map_err(|_| "Couldn't save the file.".to_string())?;
    let shown = path.to_string_lossy().into_owned();
    let _ = crate::win_windows::launch_path_advanced(&shown, "reveal");
    Ok(crate::tester::redact_text(&shown, crate::tester::user_profile().as_deref()))
}

// ---------------------------------------------------------------- commands

#[tauri::command]
pub fn identity_status() -> IdentityStatus {
    IdentityStore::system().status()
}

#[tauri::command]
pub fn identity_create(name: String, device_name: Option<String>) -> Result<IdentityStatus, String> {
    let device = device_name.or_else(|| std::env::var("COMPUTERNAME").ok()).unwrap_or_else(|| "This PC".into());
    IdentityStore::system().create(&name, &device)
}

#[tauri::command]
pub fn identity_profile_set(changes: Map<String, Value>) -> Result<IdentityStatus, String> {
    IdentityStore::system().set_profile(&changes)
}

/// The ID card as JSON text, for the frontend to save as a `.lensid` file or drag out.
#[tauri::command]
pub fn identity_card() -> Result<String, String> {
    IdentityStore::system().card().map(|c| serde_json::to_string_pretty(&c).unwrap_or_default())
}

/// Checks a card someone dropped in and returns its profile, or why it isn't valid.
#[tauri::command]
pub fn identity_card_read(text: String) -> Result<Value, String> {
    read_card(&text).map(|c| json!({ "id": c["id"], "shortId": c["id"].as_str().map(short_id), "profile": c["profile"] }))
}

/// Saves the ID card to Documents\Lens and shows it in Explorer. Returns the path (profile hidden).
#[tauri::command]
pub fn identity_card_save() -> Result<String, String> {
    let store = IdentityStore::system();
    let card = store.card()?;
    let name = card["profile"]["name"].as_str().unwrap_or("Lens ID").to_string();
    let safe: String = name.chars().map(|c| if c.is_alphanumeric() || c == ' ' { c } else { '-' }).collect();
    save_and_show(&format!("{} - Lens ID card", safe.trim()), "lensid", &serde_json::to_string_pretty(&card).unwrap_or_default())
}

#[derive(serde::Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct KitSaved {
    /// Where the kit file went (profile folder hidden).
    pub path: String,
    /// The code that opens it. Shown once; Lens keeps no copy.
    pub code: String,
}

/// Makes a Recovery kit, saves it to Documents\Lens, and returns its code to show once.
#[tauri::command]
pub fn identity_kit_save() -> Result<KitSaved, String> {
    let (text, code) = IdentityStore::system().kit()?;
    let path = save_and_show(&format!("Lens ID recovery kit {}", crate::tester::fmt_utc_date(crate::tester::now_ms())), "lenskit", &text)?;
    Ok(KitSaved { path, code })
}

/// Brings a Lens ID back from a Recovery kit's text and its code.
#[tauri::command]
pub fn identity_kit_restore(text: String, code: String) -> Result<IdentityStatus, String> {
    let device = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "This PC".into());
    IdentityStore::system().restore(&text, &code, &device)
}

#[cfg(test)]
mod tests;
