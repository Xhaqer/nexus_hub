"""NEXUS HUB, version 4.1: bubble, tray, workspace and reminders."""
import os
import signal
import sys
from pathlib import Path

# Wayland does not let apps position themselves or stay on top, so use XWayland.
if sys.platform.startswith("linux") and os.environ.get("QT_QPA_PLATFORM") != "offscreen":
    os.environ["QT_QPA_PLATFORM"] = "xcb"

from PySide6.QtCore import QDate, QPoint, QSettings, Qt, QTime, QTimer, QUrl, Signal
from PySide6.QtGui import QColor, QGuiApplication, QIcon, QPainter
from PySide6.QtNetwork import QLocalServer, QLocalSocket
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QApplication, QInputDialog, QMainWindow, QMenu, QSystemTrayIcon, QWidget

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import appearance
from bridge import Bridge
from quickmenu import QuickMenu
from services import backup_service
from services.project_service import ProjectService

PAGE = Path(__file__).resolve().parent.parent / "frontend" / "index.html"
INSTANCE = f"nexus-hub-{os.getuid()}"


class Bubble(QWidget):
    clicked = Signal()
    hovered = Signal()
    pressed = Signal()
    unread = False

    def enterEvent(self, event):
        self.hovered.emit()

    def __init__(self):
        super().__init__(None, Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool)
        self.setAttribute(Qt.WA_TranslucentBackground)
        self.setFixedSize(64, 64)
        self.settings = QSettings("nexus-hub", "nexus-hub")
        self.press = self.offset = None
        self.dragged = False
        self.restore_position()

    def restore_position(self):
        area = QGuiApplication.primaryScreen().availableGeometry()
        fallback = QPoint(area.right() - 84, area.center().y())
        pos = self.settings.value("bubble_position", fallback)
        # A saved position can be off screen after unplugging a monitor.
        if not QGuiApplication.screenAt(pos + QPoint(32, 32)):
            pos = fallback
        self.move(pos)

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.drawPixmap(0, 0, appearance.icon_pixmap(self.width()))
        if self.unread:
            painter.setRenderHint(QPainter.Antialiasing)
            painter.setBrush(QColor("#ff3b4e"))
            painter.drawEllipse(self.width() - 18, 2, 16, 16)

    def mousePressEvent(self, event):
        self.pressed.emit()  # closes the quick menu before a drag
        if event.button() == Qt.LeftButton:
            self.press = event.globalPosition().toPoint()
            self.offset = self.press - self.pos()
            self.dragged = False

    def mouseMoveEvent(self, event):
        if self.press is None:
            return
        now = event.globalPosition().toPoint()
        if (now - self.press).manhattanLength() > QApplication.startDragDistance():
            self.dragged = True
        if self.dragged:
            self.move(now - self.offset)

    def mouseReleaseEvent(self, event):
        if event.button() != Qt.LeftButton or self.press is None:
            return
        self.press = None
        if self.dragged:
            self.settings.setValue("bubble_position", self.pos())
        else:
            self.clicked.emit()


class Workspace(QMainWindow):
    closed = Signal()

    def __init__(self, projects):
        super().__init__()
        self.resize(1100, 720)
        self.setMinimumSize(760, 520)
        self.view = QWebEngineView()
        self.channel = QWebChannel()
        self.bridge = Bridge(projects, self)
        self.channel.registerObject("bridge", self.bridge)
        self.view.page().setWebChannel(self.channel)
        self.view.load(QUrl.fromLocalFile(str(PAGE)))
        self.setCentralWidget(self.view)

    def closeEvent(self, event):
        # The window's X returns to the bubble. Only Exit quits.
        event.ignore()
        self.closed.emit()


def already_running():
    socket = QLocalSocket()
    socket.connectToServer(INSTANCE)
    if not socket.waitForConnected(300):
        return False
    socket.write(b"capture" if "--capture" in sys.argv else b"open")
    socket.waitForBytesWritten(500)
    return True


def main():
    signal.signal(signal.SIGINT, signal.SIG_DFL)  # Ctrl+C stops it from a terminal
    app = QApplication(sys.argv)
    app.setQuitOnLastWindowClosed(False)
    if already_running():
        return 0
    QLocalServer.removeServer(INSTANCE)
    server = QLocalServer()
    server.listen(INSTANCE)

    projects = ProjectService()
    store = appearance.settings()
    if not store.value("look/shell34"):  # switch to the glass look once
        appearance.select_theme("holo")
        store.setValue("look/shell34", "1")
    if appearance.prefs()["auto_backup"] == "1":
        backup_service.daily(projects)

    bubble = Bubble()
    workspace = Workspace(projects)
    has_tray = QSystemTrayIcon.isSystemTrayAvailable()
    workspace.bridge.has_tray = has_tray

    def open_workspace():
        bubble.hide()
        workspace.showNormal()
        workspace.raise_()
        workspace.activateWindow()

    def to_bubble():
        workspace.hide()
        bubble.show()

    def command(name):
        if name == "minimize":
            to_bubble()
        elif name == "hide" and has_tray:  # no tray means no way back
            workspace.hide()
            bubble.hide()
        elif name == "exit":
            app.exit(0)

    bubble.clicked.connect(open_workspace)
    workspace.closed.connect(to_bubble)
    workspace.bridge.command.connect(command, Qt.QueuedConnection)
    def capture():
        text, ok = QInputDialog.getText(None, "Quick capture", "What is the idea?",
                                        flags=Qt.WindowStaysOnTopHint)
        if ok and text.strip():
            projects.save("ideas", {"title": text})
            tray.showMessage("Saved", "Added to your Ideas Vault.")
            workspace.view.page().runJavaScript("window.refresh && window.refresh()")

    def incoming():
        socket = server.nextPendingConnection()
        socket.waitForReadyRead(500)
        capture() if bytes(socket.readAll()) == b"capture" else open_workspace()

    quick = QuickMenu(bubble, lambda: workspace.bridge.study)

    def go(page):
        if page == "capture":
            capture()
            return
        open_workspace()
        workspace.view.page().runJavaScript(f"location.hash = '{page}'")

    quick.chosen.connect(go)
    bubble.hovered.connect(quick.open_menu)
    bubble.pressed.connect(quick.close_menu)

    server.newConnection.connect(incoming)  # a second launch talks to this one
    if "--capture" in sys.argv:
        QTimer.singleShot(1500, capture)

    tray = QSystemTrayIcon(QIcon(appearance.icon_pixmap()), app)
    menu = QMenu()
    menu.addAction("Open", open_workspace)
    menu.addAction("Show bubble", to_bubble)
    menu.addAction("Quick capture", capture)
    menu.addSeparator()
    menu.addAction("Exit", lambda: app.exit(0))
    tray.setContextMenu(menu)
    tray.show()

    def apply_look():
        look = appearance.prefs()
        size = int(look["bubble_size"])
        bubble.setFixedSize(size, size)
        on_top = look["on_top"] == "1"
        if bool(bubble.windowFlags() & Qt.WindowStaysOnTopHint) != on_top:
            visible = bubble.isVisible()
            bubble.setWindowFlag(Qt.WindowStaysOnTopHint, on_top)
            bubble.setVisible(visible)
        bubble.update()
        icon = QIcon(appearance.icon_pixmap())
        app.setWindowIcon(icon)
        tray.setIcon(icon)
        workspace.setWindowTitle(look["hub_name"])
        workspace.view.page().setBackgroundColor(QColor(appearance.colors()["back"]))
        appearance.update_menu_icon()
        dot()

    def dot():
        bubble.unread = projects.db.execute("SELECT 1 FROM alerts WHERE seen = 0").fetchone() is not None
        bubble.update()

    def alert(key, title):
        if projects.notify(key, title):
            tray.showMessage(appearance.prefs()["hub_name"], title)

    def finished(message):
        tray.showMessage("Study session", message)
        workspace.view.page().runJavaScript("window.refresh && window.refresh()")

    workspace.bridge.finished.connect(finished)

    def second_backup():
        store = appearance.settings()
        folder, today = str(store.value("mirror", "")), QDate.currentDate().toString(Qt.ISODate)
        if folder and store.value("mirror_day") != today:
            try:
                backup_service.mirror(projects, folder)
                store.setValue("mirror_day", today)
            except (OSError, ValueError):
                pass  # drive not plugged in; try again later

    def remind():
        second_backup()
        look = appearance.prefs()
        today = QDate.currentDate()
        day, tomorrow = today.toString(Qt.ISODate), today.addDays(1).toString(Qt.ISODate)
        data = projects.everything()
        minutes = int(look["class_reminder"])
        for slot in data["slots"]:
            start = QTime.fromString(slot["start"], "HH:mm")
            if (minutes and slot["day"] == today.dayOfWeek() and start.isValid()
                    and 0 <= QTime.currentTime().secsTo(start) <= minutes * 60):
                alert(f"slot-{slot['id']}-{day}-{slot['start']}", f"{slot['title']} starts at {slot['start']}")
        if look["exam_reminder"] == "1":
            for exam in data["exams"]:
                if exam["date"] in (day, tomorrow):
                    when = "today" if exam["date"] == day else "tomorrow"
                    alert(f"exam-{exam['id']}-{when}-{exam['date']}", f"Exam {when}: {exam['title']}")
        if look["reminders"] == "1":
            live = {p["id"] for p in data["projects"] if not p["archived"]}
            for kind in ("tasks", "milestones"):
                for r in data[kind]:
                    due = r["deadline"]
                    if r["project_id"] in live and not r["done"] and due and due <= tomorrow:
                        when = "overdue" if due < day else "due today" if due == day else "due tomorrow"
                        alert(f"{kind}-{r['id']}-{when}-{due}", f"{r['title']} is {when}")
            for r in data["assignments"]:
                due = r["due"]
                if r["status"] != "done" and due and due <= tomorrow:
                    when = "overdue" if due < day else "due today" if due == day else "due tomorrow"
                    alert(f"assignment-{r['id']}-{when}-{due}", f"{r['title']} is {when}")
        dot()

    workspace.bridge.look_changed.connect(apply_look)
    apply_look()
    timer = QTimer(app)
    timer.timeout.connect(remind)
    timer.start(30 * 1000)
    QTimer.singleShot(5000, remind)

    if appearance.prefs()["launch"] == "window":
        open_workspace()
    else:
        bubble.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
