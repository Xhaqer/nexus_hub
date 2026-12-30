"""Look of the app: saved preferences and the icon."""
import re
from pathlib import Path

from PySide6.QtCore import QPointF, QSettings, Qt
from PySide6.QtGui import QColor, QPainter, QPen, QPixmap, QPolygonF

from services.project_service import DATA_DIR

DEFAULTS = {"theme": "titanium", "tracks": "everyday,goal", "accent": "", "glow": "25", "glass": "8", "anim": "100", "border": "100", "text_size": "15",
            "bubble_size": "64", "on_top": "1", "icon": "",
            "name": "", "wallpaper": "", "corners": "14", "motion": "1", "hub_name": "NEXUS HUB",
            "font": "system-ui", "density": "normal", "sidebar": "full", "start_page": "overview",
            "launch": "bubble", "fit": "cover", "dim": "70", "blur": "0", "reminders": "1",
            "class_reminder": "10", "exam_reminder": "1", "auto_backup": "1"}
# name: background, card, field, line, text, muted, light or dark
# The five signature themes: colours as below, then three accents, name and description.
SIGNATURE = {
    "holo": ("#050a14", "#12243a", "#0b1828", "#2c5578", "#eef8ff", "#a5c0d8", "dark",
             "#3fd8ff", "#4f7cff", "#2ee6b0", "Holo Glass", "Frosted glass, moving aurora light and live motion."),
    "titanium": ("#090B0F", "#191F27", "#11151B", "#29313C", "#E8EDF3", "#87919E", "dark",
                 "#398BFF", "#A7B1BE", "#A7B1BE", "Black Titanium", "Graphite and gunmetal with electric blue."),
    "tactical": ("#0a0b09", "#181b15", "#12140f", "#343a2a", "#e7e9df", "#969c87", "dark",
                 "#71845B", "#C49A42", "#C49A42", "Tactical Cyber", "Matte black, olive and muted amber."),
    "industrial": ("#101112", "#1d1f21", "#161719", "#3b3f43", "#eceae6", "#9aa0a6", "dark",
                   "#E58A36", "#89939D", "#89939D", "Industrial Cyber", "Charcoal, burnt orange and steel."),
    "darkops": ("#04070b", "#0d1622", "#09101a", "#1d3142", "#e3edf2", "#8599a8", "dark",
                "#27C5D9", "#36B878", "#36B878", "Dark Ops", "Navy panels, muted cyan, green status."),
    "noir": ("#050506", "#121315", "#0c0d0e", "#2a2c30", "#eef0f3", "#92969e", "dark",
             "#C2C7D0", "#E8EDF3", "#E8EDF3", "Obsidian Noir", "Deep black, charcoal and quiet silver."),
    "neon": ("#080910", "#171827", "#10111D", "#2e2f48", "#F1F1F7", "#9293A8", "dark",
             "#A855F7", "#398BFF", "#EC4899", "Neon Obsidian", "Cyberpunk, command center and dark glass in one."),
    "cyberpunk": ("#050507", "#130d1c", "#1c1229", "#4a2466", "#f7f0ff", "#b3a2c6", "dark",
                  "#d946ef", "#ff2e93", "#2f9bff", "Cyberpunk", "Black, neon purple, pink and electric blue."),
    "command": ("#050d1a", "#0b1a2f", "#10243f", "#1d4a6e", "#e6f6ff", "#8fb0c9", "dark",
                "#22d3ee", "#3b82f6", "#2dd4bf", "Command Center", "Navy and cyan with a technical grid."),
    "glass": ("#121316", "#24262b", "#2e3137", "#4d5159", "#f4f5f7", "#b4b8c1", "dark",
              "#c9ced8", "#8d95a5", "#eef1f6", "Obsidian Glass", "Graphite, frosted panels and silver."),
    "space": ("#070920", "#11143a", "#191d4d", "#343a7a", "#eef0ff", "#a3a8d6", "dark",
              "#8b5cf6", "#6366f1", "#22d3ee", "Deep Space", "Indigo and violet with a soft starfield glow."),
}
THEMES = {
    "dark": ("#0e1017", "#181b26", "#232738", "#3a4058", "#f4f5fb", "#c0c5da", "dark"),
    "graphite": ("#17181b", "#202226", "#2b2e34", "#444851", "#f5f5f6", "#c4c6cd", "dark"),
    "light": ("#f4f6fb", "#ffffff", "#eef0f7", "#c3c8da", "#141723", "#454c63", "light"),
    "paper": ("#f6f1e7", "#fffaf0", "#f1e9d8", "#cfc3a8", "#231f17", "#564e3d", "light"),
    "ocean": ("#061622", "#0c2536", "#12344a", "#285673", "#eef9ff", "#b4d4ea", "dark"),
    "forest": ("#09170f", "#11271b", "#193626", "#316046", "#f0fbf3", "#bcdcc6", "dark"),
    "sunset": ("#1c0f1a", "#2c1829", "#3d2238", "#66405e", "#fff1f6", "#e6c0d2", "dark"),
    "carbon": ("#000000", "#0f0f0f", "#1c1c1c", "#3a3a3a", "#ffffff", "#c2c2c2", "dark"),
}

MENU_ENTRY = Path.home() / ".local/share/applications/nexus-hub.desktop"


def settings():
    return QSettings("nexus-hub", "nexus-hub")


def prefs():
    store = settings()
    look = {key: str(store.value("look/" + key, value)) for key, value in DEFAULTS.items()}
    if look["theme"] not in SIGNATURE and look["theme"] not in THEMES:
        look["theme"] = "titanium"
    if not look["accent"]:  # no custom colour, so follow the theme
        look["accent"] = SIGNATURE[look["theme"]][7] if look["theme"] in SIGNATURE else "#6c5ce7"
    return look


def colors():
    return dict(zip(("back", "card", "field", "line", "text", "muted", "scheme"),
                    theme_values(prefs()["theme"])))


def theme_values(name):
    return SIGNATURE[name][:7] if name in SIGNATURE else THEMES[name]


def signature_themes():
    keys = ("back", "card", "field", "line", "text", "muted", "scheme", "accent", "accent2", "accent3", "name", "about")
    return {key: dict(zip(keys, values)) for key, values in SIGNATURE.items()}


def select_theme(name):
    if name not in SIGNATURE and name not in THEMES:
        raise ValueError("Unknown theme.")
    settings().setValue("look/theme", name)
    settings().remove("look/accent")  # start from the theme's own colour


def set_pref(key, value):
    if key not in DEFAULTS:
        raise ValueError("Unknown setting.")
    settings().setValue("look/" + key, str(value))


def icon_pixmap(size=256):
    look = prefs()
    pixmap = QPixmap(size, size)
    pixmap.fill(Qt.transparent)
    p = QPainter(pixmap)
    p.setRenderHints(QPainter.Antialiasing | QPainter.SmoothPixmapTransform)
    custom = QPixmap(look["icon"]) if look["icon"] else QPixmap()
    if not custom.isNull():
        scaled = custom.scaled(size, size, Qt.KeepAspectRatio, Qt.SmoothTransformation)
        p.drawPixmap((size - scaled.width()) // 2, (size - scaled.height()) // 2, scaled)
    else:
        # A hexagon with three linked nodes.
        p.scale(size / 100, size / 100)
        p.setPen(Qt.NoPen)
        p.setBrush(QColor(look["accent"]))
        p.drawPolygon(QPolygonF([QPointF(x, y) for x, y in
                      ((50, 2), (92, 26), (92, 74), (50, 98), (8, 74), (8, 26))]))
        nodes = [QPointF(30, 68), QPointF(50, 30), QPointF(72, 66)]
        p.setPen(QPen(QColor("white"), 6, Qt.SolidLine, Qt.RoundCap))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            p.drawLine(nodes[a], nodes[b])
        p.setPen(Qt.NoPen)
        p.setBrush(QColor("white"))
        for node in nodes:
            p.drawEllipse(node, 9, 9)
    p.end()
    return pixmap


def update_menu_icon():
    """Give the applications menu entry the same icon as the bubble."""
    if not MENU_ENTRY.exists():
        return
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    # A new file name makes the desktop notice that the picture changed.
    for old in DATA_DIR.glob("icon-*.png"):
        old.unlink()
    image = icon_pixmap()
    target = DATA_DIR / f"icon-{image.cacheKey()}.png"
    image.save(str(target))
    text = MENU_ENTRY.read_text()
    MENU_ENTRY.write_text(re.sub(r"(?m)^Icon=.*$", lambda m: f"Icon={target}", text))
