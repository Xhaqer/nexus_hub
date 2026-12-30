"""PIN for the Study Resources page. Only a salted hash is stored."""
import hashlib
import hmac
import os
import time

import appearance

failures = {"count": 0, "until": 0.0}


def digest(pin, salt):
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, 300_000).hex()


def has_pin():
    return bool(appearance.settings().value("lock/hash", ""))


def check(pin):
    if time.time() < failures["until"]:
        raise ValueError("Too many wrong tries. Wait one minute.")
    store = appearance.settings()
    salt = bytes.fromhex(str(store.value("lock/salt", "")))
    if hmac.compare_digest(digest(pin, salt), str(store.value("lock/hash", ""))):
        failures["count"] = 0
        return
    failures["count"] += 1
    if failures["count"] >= 5:
        failures.update(count=0, until=time.time() + 60)
    raise ValueError("Wrong PIN.")


def set_pin(pin):
    if len(pin) < 4:
        raise ValueError("Use at least 4 characters.")
    salt = os.urandom(16)
    store = appearance.settings()
    store.setValue("lock/salt", salt.hex())
    store.setValue("lock/hash", digest(pin, salt))


def remove():
    appearance.settings().remove("lock")
