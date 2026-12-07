//! Sealed Lens Mobile frames: ChaCha20-Poly1305 (via `ring`), the same layout as the phone's
//! `page/seal.js`:
//!
//! `[version 1][counter: 8 bytes BE][ciphertext + 16-byte tag]`, nonce
//! `[direction][0 0 0][counter: 8 bytes BE]` (0 = phone to PC, 1 = PC to phone), associated data
//! = the connection's 16-byte challenge. Counters only go up, so a frame can't be replayed within
//! a connection, and the challenge is new for each connection, so it can't be replayed on another.

use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, CHACHA20_POLY1305};

pub const PHONE_TO_PC: u8 = 0;
pub const PC_TO_PHONE: u8 = 1;

fn key(k: &[u8; 32]) -> LessSafeKey {
    LessSafeKey::new(UnboundKey::new(&CHACHA20_POLY1305, k).expect("32-byte key"))
}

fn nonce(dir: u8, counter: u64) -> Nonce {
    let mut n = [0u8; 12];
    n[0] = dir;
    n[4..].copy_from_slice(&counter.to_be_bytes());
    Nonce::assume_unique_for_key(n)
}

/// 32 bytes of ChaCha20 keystream under `k` and `nonce` (the sealed form of 32 zero bytes).
fn keystream32(k: &[u8; 32], nonce: [u8; 12]) -> [u8; 32] {
    let mut body = [0u8; 32].to_vec();
    key(k).seal_in_place_append_tag(Nonce::assume_unique_for_key(nonce), Aad::empty(), &mut body).expect("seal");
    let mut out = [0u8; 32];
    out.copy_from_slice(&body[..32]);
    out
}

/// The key one connection seals with, made from the phone's stored key, the PC's challenge and
/// the phone's own random value. Counters start at 0 on every connection, so sealing with the
/// stored key itself would reuse (key, nonce) pairs across connections, which lets someone
/// listening on the Wi-Fi read and forge messages. With a fresh key per connection they never
/// repeat, and either side's fresh randomness is enough: a replayed challenge from a fake PC
/// still gives a new key because the phone's value is new. Same as `sessionKey` in `page/seal.js`.
pub fn session_key(device: &[u8; 32], challenge: &[u8; 16], phone: &[u8; 16]) -> [u8; 32] {
    let mut n = [0u8; 12];
    n[0] = 2;
    n[1..].copy_from_slice(&challenge[..11]);
    let mid = keystream32(device, n);
    n[0] = 3;
    n[1..].copy_from_slice(&phone[..11]);
    keystream32(&mid, n)
}

/// The phone's random value from the socket address (`n=<32 hex digits>`).
pub fn parse_phone_nonce(hex: &str) -> Option<[u8; 16]> {
    if hex.len() != 32 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let mut out = [0u8; 16];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16).ok()?;
    }
    Some(out)
}

/// Seals one message.
pub fn frame(k: &[u8; 32], dir: u8, counter: u64, plain: &[u8], aad: &[u8]) -> Vec<u8> {
    let mut body = plain.to_vec();
    key(k).seal_in_place_append_tag(nonce(dir, counter), Aad::from(aad), &mut body).expect("seal");
    let mut out = Vec::with_capacity(9 + body.len());
    out.push(1);
    out.extend_from_slice(&counter.to_be_bytes());
    out.extend_from_slice(&body);
    out
}

/// Opens one message: `(counter, plaintext)`, or `None` when it was tampered with, sealed with
/// another key, for the other direction or for another connection.
pub fn unframe(k: &[u8; 32], dir: u8, bytes: &[u8], aad: &[u8]) -> Option<(u64, Vec<u8>)> {
    if bytes.len() < 9 + 16 || bytes[0] != 1 {
        return None;
    }
    let mut c = [0u8; 8];
    c.copy_from_slice(&bytes[1..9]);
    let counter = u64::from_be_bytes(c);
    let mut body = bytes[9..].to_vec();
    let plain = key(k).open_in_place(nonce(dir, counter), Aad::from(aad), &mut body).ok()?;
    Some((counter, plain.to_vec()))
}

/// base64url without padding (the QR code's key).
pub fn b64url(bytes: &[u8]) -> String {
    use base64::Engine;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(s: &str) -> Vec<u8> {
        let s: String = s.chars().filter(|c| c.is_ascii_hexdigit()).collect();
        (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
    }

    #[test]
    fn rfc_8439_aead_vector() {
        // §2.8.2, the same vector the phone's seal.js is tested against.
        let k: [u8; 32] = hex("808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f").try_into().unwrap();
        let n: [u8; 12] = hex("070000004041424344454647").try_into().unwrap();
        let mut body = b"Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.".to_vec();
        key(&k).seal_in_place_append_tag(Nonce::assume_unique_for_key(n), Aad::from(hex("50515253c0c1c2c3c4c5c6c7")), &mut body).unwrap();
        let tail: Vec<u8> = body[body.len() - 18..].to_vec();
        assert_eq!(tail, hex("61161ae10b594f09e26a7e902ecbd0600691"));
        assert_eq!(&body[..4], &hex("d31a8d34")[..]);
    }

    #[test]
    fn frames_match_the_phone_layout() {
        // seal.js: frame(key=7*32, dir=0, counter=300, '{"t":"ping"}', aad=1*16).
        let k = [7u8; 32];
        let aad = [1u8; 16];
        let f = frame(&k, PHONE_TO_PC, 300, br#"{"t":"ping"}"#, &aad);
        assert_eq!(f[0], 1);
        assert_eq!(&f[1..9], &300u64.to_be_bytes());
        assert_eq!(unframe(&k, PHONE_TO_PC, &f, &aad), Some((300, br#"{"t":"ping"}"#.to_vec())));
        // Another connection, the other direction, another key, a flipped bit: all refused.
        assert_eq!(unframe(&k, PHONE_TO_PC, &f, &[2u8; 16]), None);
        assert_eq!(unframe(&k, PC_TO_PHONE, &f, &aad), None);
        assert_eq!(unframe(&[8u8; 32], PHONE_TO_PC, &f, &aad), None);
        let mut bad = f.clone();
        bad[12] ^= 1;
        assert_eq!(unframe(&k, PHONE_TO_PC, &bad, &aad), None);
    }

    #[test]
    fn same_bytes_as_seal_js() {
        // Recorded from seal.js with the inputs above (see src/__tests__/mobileSeal.test.ts).
        let f = frame(&[7u8; 32], PHONE_TO_PC, 300, br#"{"t":"ping"}"#, &[1u8; 16]);
        let h: String = f.iter().map(|b| format!("{:02x}", b)).collect();
        assert_eq!(h, crate::mobile::seal::tests::JS_PING_FRAME);
    }

    #[test]
    fn each_connection_gets_its_own_key() {
        let device = [7u8; 32];
        let (c1, c2) = ([1u8; 16], [2u8; 16]);
        let (p1, p2) = ([3u8; 16], [4u8; 16]);
        let k = session_key(&device, &c1, &p1);
        assert_ne!(k, device);
        // A new challenge or a new phone value alone changes the key.
        assert_ne!(k, session_key(&device, &c2, &p1));
        assert_ne!(k, session_key(&device, &c1, &p2));
        assert_ne!(k, session_key(&[8u8; 32], &c1, &p1));
        // So the first frame of two connections (counter 0 both times) never shares a keystream.
        let a = frame(&k, PC_TO_PHONE, 0, b"same words", &c1);
        let b = frame(&session_key(&device, &c2, &p2), PC_TO_PHONE, 0, b"same words", &c2);
        assert_ne!(a[9..19], b[9..19]);
        // Recorded from seal.js (src/__tests__/mobileSeal.test.ts checks the same bytes).
        let h: String = k.iter().map(|b| format!("{:02x}", b)).collect();
        assert_eq!(h, JS_SESSION_KEY);
    }

    #[test]
    fn phone_nonce_is_32_hex_digits() {
        assert_eq!(parse_phone_nonce("000102030405060708090a0b0c0d0e0F"), Some([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]));
        assert_eq!(parse_phone_nonce(""), None);
        assert_eq!(parse_phone_nonce("0001"), None);
        assert_eq!(parse_phone_nonce("zz0102030405060708090a0b0c0d0e0f"), None);
        assert_eq!(parse_phone_nonce("+00102030405060708090a0b0c0d0e0f"), None);
    }

    pub(super) const JS_SESSION_KEY: &str = "a6e962b355b760d96e7c646feb5e8c824f0d46c9ea23db9e7cc1521b7e6cdfc7";

    pub(super) const JS_PING_FRAME: &str = "01000000000000012c5550893bfb0b98db4831ba8764dfa177b324863cd9d82acf06d1ccf6";
}
