"""Check that each Tauri updater signature (.sig, minisign format) matches its file and the
public key the app ships with. Run after code signing: Authenticode changes a file's bytes, so a
.sig made before it would make every in-app update fail ("signature mismatch").

usage: python verify_updater_sig.py <base64 pubkey (vars.TAURI_UPDATER_PUBKEY)> <file> [<file> ...]
Each <file> needs <file>.sig next to it. Needs the `cryptography` package.
"""
import base64
import hashlib
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


def lines_of(b64_text: str) -> list[str]:
    return base64.b64decode(b64_text.strip()).decode("utf-8").strip().splitlines()


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    key_raw = base64.b64decode(lines_of(sys.argv[1])[1])
    key_id, public_key = key_raw[2:10], Ed25519PublicKey.from_public_bytes(key_raw[10:42])
    failed = False
    for path in sys.argv[2:]:
        sig_lines = lines_of(open(path + ".sig", encoding="utf-8").read())
        sig_raw = base64.b64decode(sig_lines[1])
        algorithm, sig_key_id, signature = sig_raw[:2], sig_raw[2:10], sig_raw[10:74]
        trusted = sig_lines[2].removeprefix("trusted comment: ").encode("utf-8")
        global_sig = base64.b64decode(sig_lines[3])
        data = open(path, "rb").read()
        message = hashlib.blake2b(data, digest_size=64).digest() if algorithm == b"ED" else data
        try:
            if sig_key_id != key_id:
                raise InvalidSignature("signed with a different key")
            public_key.verify(signature, message)
            public_key.verify(global_sig, signature + trusted)
            print(f"OK   {path}")
        except InvalidSignature as err:
            print(f"FAIL {path}: updater signature does not match ({err or 'bad signature'})")
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
