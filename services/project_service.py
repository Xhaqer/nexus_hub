"""Reads and writes NEXUS HUB data in SQLite."""
import json
import os
import sqlite3
from datetime import datetime
from pathlib import Path

SCHEMA = Path(__file__).resolve().parent.parent / "database" / "schema.sql"
# Kept outside the code folder, so replacing the code never deletes your data.
DATA_DIR = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "nexus-hub"

# Columns added to "projects" after stage 3.
NEW_PROJECT_COLUMNS = {
    "objectives": "TEXT NOT NULL DEFAULT ''",
    "vision": "TEXT NOT NULL DEFAULT ''",
    "resources": "TEXT NOT NULL DEFAULT ''",
    "category": "TEXT NOT NULL DEFAULT 'Software'",
    "priority": "TEXT NOT NULL DEFAULT 'medium'",
    "start_date": "TEXT NOT NULL DEFAULT ''",
    "target_date": "TEXT NOT NULL DEFAULT ''",
    "folder": "TEXT NOT NULL DEFAULT ''",
    "wiring": "TEXT NOT NULL DEFAULT ''",
    "sim_link": "TEXT NOT NULL DEFAULT ''",
    "parent_id": "INTEGER REFERENCES projects(id) ON DELETE SET NULL",
}

# Only these tables and columns can be written from the interface.
EDITABLE = {
    "projects": {"name", "description", "status", "archived", *NEW_PROJECT_COLUMNS},
    "tasks": {"project_id", "parent_id", "title", "notes", "priority", "deadline", "done"},
    "milestones": {"project_id", "title", "done", "deadline"},
    "ideas": {"title", "description", "category", "difficulty", "links"},
    "experiments": {"title", "objective", "procedure", "results"},
    "skills": {"title", "status", "resources", "project_id"},
    "notes": {"title", "body"},
    "sessions": {"title", "date", "minutes"},
    "topics": {"subject_id", "title", "done"},
    "assignments": {"title", "subject", "due", "status", "notes"},
    "goals": {"title", "due", "status", "notes"},
    "subjects": {"title", "code", "teacher", "notes", "track", "comes_after"},
    "plans": {"title", "date", "start", "notes"},
    "platforms": {"title", "url", "category", "note"},
    "alerts": {"title", "seen"},
    "slots": {"title", "kind", "day", "start", "finish", "place"},
    "exams": {"title", "date", "start", "place"},
    "uploads": {"title", "path"},
    "parts": {"project_id", "title", "quantity", "price", "done"},
    "phases": {"project_id", "title", "goals", "position", "done"},
    "journal": {"project_id", "entry"},
    "attachments": {"project_id", "path"},
}


class ProjectService:
    def __init__(self, path=None):
        self.path = Path(path or DATA_DIR / "nexus.db")
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.path)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.migrate()

    def migrate(self):
        self.db.executescript(SCHEMA.read_text())
        have = {row["name"] for row in self.db.execute("PRAGMA table_info(projects)")}
        with self.db:
            for column, kind in NEW_PROJECT_COLUMNS.items():
                if column not in have:
                    self.db.execute(f"ALTER TABLE projects ADD COLUMN {column} {kind}")

        have = {row["name"] for row in self.db.execute("PRAGMA table_info(milestones)")}
        if "deadline" not in have:
            with self.db:
                self.db.execute("ALTER TABLE milestones ADD COLUMN deadline TEXT NOT NULL DEFAULT ''")

        have = {row["name"] for row in self.db.execute("PRAGMA table_info(subjects)")}
        with self.db:
            for column, default in (("track", "everyday"), ("comes_after", "")):
                if column not in have:
                    self.db.execute(f"ALTER TABLE subjects ADD COLUMN {column} TEXT NOT NULL DEFAULT '{default}'")

    def everything(self):
        order = {"phases": "position, id", "projects": "id DESC", "journal": "id DESC"}
        return {table: [dict(r) for r in self.db.execute(
                    f"SELECT * FROM {table} ORDER BY {order.get(table, 'id')}")]
                for table in EDITABLE}

    def save(self, table, values, row_id=None):
        columns = EDITABLE[table]
        values = {k: v for k, v in values.items() if k in columns}
        for key in ("name", "title", "entry", "path"):
            if key in values:
                values[key] = str(values[key]).strip()
                if not values[key]:
                    raise ValueError("This field cannot be empty.")
        if table == "tasks" and "done" in values:
            values["completed_at"] = (
                datetime.now().isoformat(" ", "minutes") if values["done"] else "")
        if table == "projects" and row_id and values.get("parent_id"):
            # Walk up the parents so a project can never contain itself.
            parent = values["parent_id"]
            while parent:
                if int(parent) == int(row_id):
                    raise ValueError("That parent would create a loop.")
                parent = self.db.execute(
                    "SELECT parent_id FROM projects WHERE id = ?", (parent,)).fetchone()[0]
        names, data = list(values), list(values.values())
        with self.db:
            if row_id:
                sets = ", ".join(f"{n} = ?" for n in names)
                self.db.execute(f"UPDATE {table} SET {sets} WHERE id = ?", data + [row_id])
                return row_id
            marks = ", ".join("?" for _ in names)
            return self.db.execute(
                f"INSERT INTO {table} ({', '.join(names)}) VALUES ({marks})", data).lastrowid

    def notify(self, key, title):
        """Record a reminder once. True means it is new."""
        with self.db:
            return self.db.execute("INSERT OR IGNORE INTO alerts (key, title) VALUES (?, ?)",
                                   (key, title)).rowcount == 1

    def delete(self, table, row_id):
        if table not in EDITABLE:
            raise ValueError("Unknown table.")
        with self.db:
            self.db.execute(f"DELETE FROM {table} WHERE id = ?", (row_id,))
