"""Backup, restore and JSON export."""
import json
import shutil
import sqlite3
from datetime import datetime
from pathlib import Path


def backup(service, prefix="nexus"):
    folder = service.path.parent / "backups"
    folder.mkdir(exist_ok=True)
    target = folder / f"{prefix}-{datetime.now():%Y%m%d-%H%M%S-%f}.db"
    copy = sqlite3.connect(target)
    service.db.backup(copy)
    copy.close()
    return target


def restore(service, source):
    src = sqlite3.connect(Path(source).resolve().as_uri() + "?mode=ro", uri=True)
    try:
        ok = src.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        found = src.execute("SELECT 1 FROM sqlite_master WHERE name = 'projects'").fetchone()
        if not (ok and found):
            raise ValueError("That file is not a NEXUS HUB backup.")
        backup(service)  # keep the current data, just in case
        src.backup(service.db)
    finally:
        src.close()
    service.migrate()


def export_json(service, target):
    Path(target).write_text(json.dumps(service.everything(), indent=2), encoding="utf-8")


def daily(service):
    """One automatic backup a day, keeping the newest ten."""
    folder = service.path.parent / "backups"
    if not list(folder.glob(f"auto-{datetime.now():%Y%m%d}-*.db")):
        backup(service, "auto")
    for old in sorted(folder.glob("auto-*.db"))[:-10]:
        old.unlink()


def mirror(service, folder):
    """Copy the data to a second place, such as a USB drive or cloud folder."""
    if not Path(folder).is_dir():
        raise ValueError("The backup folder is not available. Is the drive plugged in?")
    target = Path(folder) / "nexus-hub-backups"
    target.mkdir(exist_ok=True)
    copy = sqlite3.connect(target / f"copy-{datetime.now():%Y%m%d}.db")
    service.db.backup(copy)
    copy.close()
    uploads = service.path.parent / "uploads"
    if uploads.is_dir():
        shutil.copytree(uploads, target / "uploads", dirs_exist_ok=True, copy_function=shutil.copyfile)
    for old in sorted(target.glob("copy-*.db"))[:-10]:
        old.unlink()
    return target
