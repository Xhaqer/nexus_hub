"""The menu that slides out when the pointer rests on the bubble."""
import time

from PySide6.QtCore import QByteArray, QEasingCurve, QPoint, QPropertyAnimation, QSize, Qt, QTimer, Signal
from PySide6.QtGui import QCursor, QGuiApplication, QIcon, QPainter, QPixmap
from PySide6.QtSvg import QSvgRenderer
from PySide6.QtWidgets import QFrame, QPushButton, QVBoxLayout, QWidget

import appearance

ITEMS = (
    ("timer", "Study Timer", "M12 8v5l3 2M9 2h6M12 5a8 8 0 100 16 8 8 0 000-16"),
    ("all", "Projects", "M3 6h7l2 3h9v10H3z"),
    ("subjects", "My Subjects", "M5 4h14v16H5zM9 4v16M12 9h4"),
    ("assignments", "Assignments", "M6 3h9l4 4v14H6zM9 13l2 2 4-4"),
    ("calendar", "Calendar", "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"),
    ("capture", "Quick capture", "M12 5v14M5 12h14"),
)


def line_icon(path, color):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="{color}" '
           f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="{path}"/></svg>')
    pixmap = QPixmap(40, 40)
    pixmap.fill(Qt.transparent)
    painter = QPainter(pixmap)
    QSvgRenderer(QByteArray(svg.encode())).render(painter)
    painter.end()
    return QIcon(pixmap)


class QuickMenu(QWidget):
    chosen = Signal(str)

    def __init__(self, bubble, study):
        super().__init__(None, Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool)
        self.setAttribute(Qt.WA_TranslucentBackground)
        self.setAttribute(Qt.WA_ShowWithoutActivating)
        self.bubble, self.study = bubble, study
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        self.panel = QFrame(objectName="panel")
        outer.addWidget(self.panel)
        layout = QVBoxLayout(self.panel)
        layout.setContentsMargins(8, 8, 8, 8)
        layout.setSpacing(4)
        self.buttons = {}
        for page, label, _ in ITEMS:
            button = QPushButton(label)
            button.setCursor(Qt.PointingHandCursor)
            button.setIconSize(QSize(20, 20))
            button.clicked.connect(lambda _=False, p=page: self.pick(p))
            layout.addWidget(button)
            self.buttons[page] = button
        self.slide = QPropertyAnimation(self, b"pos", self)
        self.fade = QPropertyAnimation(self, b"windowOpacity", self)
        for animation in (self.slide, self.fade):
            animation.setDuration(220)
            animation.setEasingCurve(QEasingCurve.OutCubic)
        self.away = 0
        self.watch = QTimer(self)
        self.watch.timeout.connect(self.check)

    def pick(self, page):
        self.close_menu()
        self.chosen.emit(page)

    def restyle(self):
        c, accent = appearance.colors(), appearance.prefs()["accent"]
        self.setStyleSheet(
            f"#panel {{ background:{c['card']}; border:1px solid {accent}; border-radius:18px; }}"
            f"QPushButton {{ color:{c['text']}; background:transparent; border:1px solid transparent;"
            " border-radius:11px; padding:9px 18px 9px 12px; text-align:left; font-size:14px; }"
            f"QPushButton:hover {{ background:{c['field']}; border-color:{accent}; }}")
        for page, _, path in ITEMS:
            self.buttons[page].setIcon(line_icon(path, accent))

    def countdown(self):
        session = self.study()
        label = "Study Timer"
        if session:
            left = max(0, int(session["end"] - time.time()))
            label = f"Focus  {left // 60:02d}:{left % 60:02d}"
        self.buttons["timer"].setText(label)

    def open_menu(self):
        if self.isVisible():
            return
        self.restyle()
        self.countdown()
        self.adjustSize()
        ball = self.bubble.frameGeometry()
        screen = (QGuiApplication.screenAt(ball.center()) or QGuiApplication.primaryScreen()).availableGeometry()
        # Open toward the middle of the screen.
        side = -1 if ball.center().x() > screen.center().x() else 1
        x = ball.left() - self.width() - 10 if side < 0 else ball.right() + 10
        y = min(max(ball.center().y() - self.height() // 2, screen.top() + 8),
                screen.bottom() - self.height() - 8)
        self.setWindowOpacity(0)
        self.move(x - side * 24, y)
        self.show()
        self.slide.setStartValue(QPoint(x - side * 24, y))
        self.slide.setEndValue(QPoint(x, y))
        self.fade.setStartValue(0.0)
        self.fade.setEndValue(1.0)
        self.slide.start()
        self.fade.start()
        self.away = 0
        self.watch.start(150)

    def close_menu(self):
        self.watch.stop()
        self.hide()

    def check(self):
        """Close shortly after the pointer leaves both the bubble and the menu."""
        self.countdown()
        # The united rectangle covers the small gap between the two.
        area = self.frameGeometry().united(self.bubble.frameGeometry())
        self.away = 0 if area.contains(QCursor.pos()) else self.away + 1
        if self.away >= 3 or not self.bubble.isVisible():
            self.close_menu()
