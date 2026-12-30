"""Start at login (Ubuntu autostart entry)."""
import os
import sys
from pathlib import Path

ENTRY = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "autostart/nexus-hub.desktop"
MAIN = Path(__file__).resolve().parent.parent / "app" / "main.py"


def autostart_enabled():
    return ENTRY.exists()


def set_autostart(enabled):
    if not enabled:
        ENTRY.unlink(missing_ok=True)
        return
    ENTRY.parent.mkdir(parents=True, exist_ok=True)
    ENTRY.write_text("[Desktop Entry]\nType=Application\nName=NEXUS HUB\n"
                     f'Exec="{sys.executable}" "{MAIN}"\nTerminal=false\n')
