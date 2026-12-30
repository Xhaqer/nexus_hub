# NEXUS HUB

A desktop workspace for projects and studies on Ubuntu. It waits as a small floating bubble: click it, do your work, and send it back.

Your data stays on your computer. No account is needed, and internet is only used for Google Calendar and web links.

## Features

**Projects**
- A space for each project: tasks and subtasks, milestones, future plan, journal and linked files
- Folder browser with HTML preview that refreshes as you edit
- Hardware projects: parts list, costs, wiring notes and a BenchTwin link

**Studies**
- Class Subjects, Personal Studies and Future Studies, with topic checklists
- Skills and study progress worked out from the topics you tick
- Assignments, goals, timetable, exams and a focus timer
- Study Resources: profile links with an optional PIN lock

**Organising**
- Overview dashboard, search and Quick Capture
- Ideas Vault and Knowledge Base
- Calendar with day planning and optional two-way Google Calendar sync
- Reminders, themes, your own logo and wallpaper
- Backup, restore, JSON export and a second backup location

## What you need

Ubuntu Linux with Python 3.

## Install

The folder must be `~/nexus-hub`, because the update script expects it.

    sudo apt install git python3-venv libxcb-cursor0
    cd ~
    git clone https://github.com/Xhaqer/nexus_hub.git nexus-hub
    cd nexus-hub
    python3 -m venv .venv
    .venv/bin/pip install -r requirements.txt
    .venv/bin/python app/main.py

## Using it

1. Click the bubble to open the hub.
2. Add a project under **All Projects**, or a subject under **My Subjects**.
3. **Minimize to bubble** keeps it running. **Exit** closes it completely.
4. To start it at login, use **Settings > Behaviour**.

Quick Capture is in the tray menu. For a keyboard shortcut, add this command in Ubuntu's keyboard settings, with your own username:

    /home/USERNAME/nexus-hub/.venv/bin/python /home/USERNAME/nexus-hub/app/main.py --capture

## Google Calendar (optional)

1. In Google Cloud, create a project and enable the **Google Calendar API**.
2. Set up the Google Auth platform and add your Gmail as a test user.
3. Create a **Desktop app** client and download its JSON file.
4. In the hub, open **Calendar > Connect Google Calendar** and choose that file.

Never add that file to Git.

## Updating

If you cloned the repository, exit the app, then:

    cd ~/nexus-hub
    git pull
    .venv/bin/pip install -r requirements.txt

To install a downloaded release zip instead, put it in Downloads and run `bash update.sh`.

## Your data

Everything is in `~/.local/share/nexus-hub/`. Git does not include it.

- The database and backups are **not encrypted**. The PIN only hides links inside the app.
- Linked project files are not copied into backups.

## Project layout

    app/        window, bubble and the bridge to the interface
    frontend/   HTML, CSS and JavaScript
    services/   database, backup, calendar, lock and startup
    database/   schema.sql
