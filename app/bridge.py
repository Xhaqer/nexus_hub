"""The single door between JavaScript and Python."""
import json
import os
import shutil
import time
from pathlib import Path

from PySide6.QtCore import QBuffer, QByteArray, QIODevice, QObject, Qt, QTimer, QUrl, Signal, Slot
from PySide6.QtGui import QDesktopServices, QImageReader
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QFileDialog, QMessageBox

import appearance
from services import backup_service, calendar_service, lock_service, system_service

RISKY = {".desktop", ".appimage", ".sh", ".run", ".jar", ".deb"}


class Bridge(QObject):
    look_changed = Signal()
    command = Signal(str)
    has_tray = False
    unlocked = False
    finished = Signal(str)
    study = None

    def __init__(self, projects, window):
        super().__init__()
        self.projects = projects
        self.window = window
        self.previews = []

    @Slot(str, str, result=str)
    def call(self, action, payload):
        try:
            handler = getattr(self, "do_" + action)
            return json.dumps({"ok": True, "result": handler(**json.loads(payload))})
        except Exception as error:  # shown to the user in the page
            return json.dumps({"ok": False, "error": str(error)})

    def do_load(self):
        data = self.projects.everything()
        data["autostart"] = system_service.autostart_enabled()
        data["prefs"] = appearance.prefs()
        data["colors"] = appearance.colors()
        data["themes"] = appearance.signature_themes()
        data["mirror"] = str(appearance.settings().value("mirror", ""))
        data["timer"] = self.study and {"title": self.study["title"], "end": self.study["end"]}
        data["has_pin"] = lock_service.has_pin()
        data["locked"] = data["has_pin"] and not self.unlocked
        if data["locked"]:
            data["platforms"] = []  # the page never receives the links
        data["tray"] = self.has_tray
        data["logo"] = self.logo_url()
        wall = data["prefs"]["wallpaper"]
        data["wallpaper_url"] = (QUrl.fromLocalFile(wall).toString(QUrl.FullyEncoded)
                                 if wall and Path(wall).is_file() else "")
        return data

    def do_save(self, table, values, id=None):
        return self.projects.save(table, values, id)

    def do_delete(self, table, id):
        self.projects.delete(table, id)

    def do_choose_folder(self):
        return QFileDialog.getExistingDirectory(self.window, "Choose project folder")

    def do_choose_file(self):
        return QFileDialog.getOpenFileName(self.window, "Choose a file")[0]

    def do_open(self, path):
        target = Path(path)
        if not target.exists():
            raise ValueError("Not found: " + path)
        risky = target.is_file() and (
            target.suffix.lower() in RISKY or os.access(target, os.X_OK))
        if risky and QMessageBox.question(
                self.window, "Open this file?",
                f"{target.name} may run a program. Open it anyway?") != QMessageBox.Yes:
            return
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(target)))

    def do_autostart(self, enabled):
        system_service.set_autostart(enabled)

    def do_backup(self):
        saved = str(backup_service.backup(self.projects))
        folder = str(appearance.settings().value("mirror", ""))
        if folder:
            saved += " and " + str(backup_service.mirror(self.projects, folder))
        return saved

    def do_restore(self):
        path = QFileDialog.getOpenFileName(
            self.window, "Restore a backup", str(self.projects.path.parent / "backups"),
            "Database (*.db)")[0]
        if not path:
            return False
        backup_service.restore(self.projects, path)
        return True

    def do_export(self):
        if lock_service.has_pin() and not self.unlocked:
            raise ValueError("Unlock Study Resources first, then export.")
        path = QFileDialog.getSaveFileName(
            self.window, "Export as JSON", str(Path.home() / "nexus-hub-export.json"))[0]
        if path:
            backup_service.export_json(self.projects, path)
        return path

    def do_select_theme(self, name):
        appearance.select_theme(name)
        self.look_changed.emit()

    def do_set_pref(self, key, value):
        appearance.set_pref(key, value)
        self.look_changed.emit()

    def logo_url(self):
        raw = QByteArray()
        buffer = QBuffer(raw)
        buffer.open(QIODevice.WriteOnly)
        appearance.icon_pixmap(128).save(buffer, "PNG")
        return "data:image/png;base64," + bytes(raw.toBase64()).decode()

    def keep_picture(self, key, title):
        """Copy the chosen picture, so it stays even if the original moves."""
        source = QFileDialog.getOpenFileName(
            self.window, title, str(Path.home()), "Images (*.png *.jpg *.jpeg *.webp *.svg)")[0]
        if not source:
            return
        if QImageReader(source).canRead() is False:
            raise ValueError("That picture cannot be read.")
        folder = self.projects.path.parent
        for old in folder.glob(key + "-*"):
            if old != Path(source) and key != "icon":
                old.unlink()
        target = folder / f"{'logo' if key == 'icon' else key}-{time.time_ns()}{Path(source).suffix.lower()}"
        shutil.copyfile(source, target)
        self.do_set_pref(key, str(target))

    def do_choose_icon(self):
        self.keep_picture("icon", "Choose your logo")

    def do_choose_wallpaper(self):
        self.keep_picture("wallpaper", "Choose a wallpaper")

    def do_window(self, name):
        self.command.emit(name)

    def do_open_data(self):
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(self.projects.path.parent)))

    def inside_project(self, project_id, relative):
        """Resolve a path and refuse anything outside the project's folder."""
        for row in self.projects.everything()["projects"]:
            if row["id"] == project_id and row["folder"]:
                root = Path(row["folder"]).resolve()
                target = (root / relative).resolve()
                if target.is_relative_to(root) and target.exists():
                    return target
        raise ValueError("That is not in this project's folder.")

    def do_list_dir(self, project_id, relative=""):
        folder = self.inside_project(project_id, relative)
        entries = [{"name": e.name, "dir": e.is_dir()} for e in folder.iterdir()
                   if not e.name.startswith(".")]
        entries.sort(key=lambda e: (not e["dir"], e["name"].lower()))
        return entries[:500]

    def do_read_file(self, project_id, relative):
        target = self.inside_project(project_id, relative)
        if target.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}:
            return {"image": target.as_uri(), "stamp": target.stat().st_mtime_ns}
        with target.open("rb") as handle:
            raw = handle.read(200_000)
        if b"\0" in raw:
            raise ValueError("No preview for this kind of file. Use Open.")
        return {"text": raw.decode("utf-8", errors="replace")}

    def do_open_in_project(self, project_id, relative):
        self.do_open(str(self.inside_project(project_id, relative)))

    def do_preview_html(self, project_id, relative):
        target = self.inside_project(project_id, relative)
        # A separate window with no bridge, so the page cannot reach your data.
        view = QWebEngineView()
        view.setAttribute(Qt.WA_DeleteOnClose)
        view.setWindowTitle(target.name)
        view.resize(1000, 700)
        view.load(QUrl.fromLocalFile(str(target)))
        view.show()
        def stamp():
            return max((f.stat().st_mtime_ns for f, _ in zip(target.parent.rglob("*"), range(500)) if f.is_file()), default=0)
        last = [stamp()]
        def check():
            now = stamp()
            if now != last[0]:
                last[0] = now
                view.reload()
        timer = QTimer(view)
        timer.timeout.connect(check)
        timer.start(1500)
        self.previews.append(view)
        view.destroyed.connect(lambda: self.previews.remove(view))

    def do_read_alerts(self):
        with self.projects.db:
            self.projects.db.execute("UPDATE alerts SET seen = 1")
        self.look_changed.emit()

    def do_calendar(self, sync=False):
        folder = self.projects.path.parent
        problem = calendar_service.status["problem"]
        if sync and calendar_service.connected(folder):
            try:
                calendar_service.sync(self.projects, folder)
            except ImportError:
                problem = "Run: .venv/bin/pip install -r requirements.txt"
            except Exception as error:
                problem = f"Could not sync: {type(error).__name__}. Check the internet or connect again."
        return {"connected": calendar_service.connected(folder), "events": calendar_service.cached(folder),
                "waiting": calendar_service.status["waiting"], "problem": problem,
                "plans": self.projects.everything()["plans"]}

    def do_google_connect(self):
        folder = self.projects.path.parent
        source = QFileDialog.getOpenFileName(
            self.window, "Choose the Google credentials file", str(Path.home() / "Downloads"), "JSON (*.json)")[0]
        if not source:
            return
        if "installed" not in json.loads(Path(source).read_text()):
            raise ValueError("Choose the file for a 'Desktop app' client.")
        shutil.copyfile(source, folder / "google_credentials.json")
        calendar_service.sign_in(folder)

    def do_google_disconnect(self):
        for name in ("google_token.json", "calendar.json"):
            (self.projects.path.parent / name).unlink(missing_ok=True)

    def do_google_change(self, event_id, calendar, title=""):
        api = calendar_service.events_api(self.projects.path.parent)
        if title:
            api.patch(calendarId=calendar, eventId=event_id, body={"summary": title}).execute()
        else:
            api.delete(calendarId=calendar, eventId=event_id).execute()

    def do_unlock(self, pin):
        lock_service.check(pin)
        self.unlocked = True

    def do_lock(self):
        self.unlocked = False

    def do_set_pin(self, pin, old=""):
        if lock_service.has_pin():
            lock_service.check(old)
        lock_service.set_pin(pin)
        self.unlocked = False

    def do_remove_pin(self, pin):
        lock_service.check(pin)
        lock_service.remove()

    def do_choose_mirror(self):
        folder = QFileDialog.getExistingDirectory(self.window, "Choose a USB drive or cloud folder")
        if folder:
            backup_service.mirror(self.projects, folder)
            appearance.settings().setValue("mirror", folder)

    def do_clear_mirror(self):
        appearance.settings().remove("mirror")

    def do_timer_start(self, title, minutes):
        if self.study:
            raise ValueError("A session is already running.")
        minutes = max(1, min(int(minutes), 180))
        clock = QTimer(self)
        clock.setSingleShot(True)
        clock.timeout.connect(self.do_timer_stop)
        clock.start(minutes * 60_000)
        self.study = {"title": title or "Study", "start": time.time(), "minutes": minutes,
                      "end": time.time() + minutes * 60, "clock": clock}

    def do_timer_stop(self):
        if not self.study:
            return
        study, self.study = self.study, None
        study["clock"].stop()
        spent = min(study["minutes"], round((time.time() - study["start"]) / 60))
        if spent >= 1:
            self.projects.save("sessions", {"title": study["title"], "minutes": spent,
                                            "date": time.strftime("%Y-%m-%d")})
        self.finished.emit(f"{study['title']}: {spent} minutes recorded")
