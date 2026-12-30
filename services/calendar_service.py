"""Two-way Google Calendar sync using Google's official API."""
import json
import os
import threading
from datetime import date, datetime, timedelta

SCOPES = ["https://www.googleapis.com/auth/calendar.events",
          "https://www.googleapis.com/auth/calendar.calendarlist.readonly"]
status = {"waiting": False, "problem": ""}


def connected(folder):
    return (folder / "google_token.json").exists()


def sign_in(folder):
    """Open the browser for Google sign-in without freezing the window."""
    from google_auth_oauthlib.flow import InstalledAppFlow
    flow = InstalledAppFlow.from_client_secrets_file(str(folder / "google_credentials.json"), SCOPES)

    def run():
        try:
            creds = flow.run_local_server(port=0, timeout_seconds=180)
            save_token(folder, creds)
            status["problem"] = ""
        except Exception:
            status["problem"] = "Sign-in was not completed. Try again."
        status["waiting"] = False

    status.update(waiting=True, problem="")
    threading.Thread(target=run, daemon=True).start()


def save_token(folder, creds):
    path = folder / "google_token.json"
    path.touch(mode=0o600)
    os.chmod(path, 0o600)
    path.write_text(creds.to_json())


def client(folder):
    import google_auth_httplib2
    import httplib2
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    creds = Credentials.from_authorized_user_file(str(folder / "google_token.json"), SCOPES)
    if not creds.valid:
        creds.refresh(Request())
        save_token(folder, creds)
    http = google_auth_httplib2.AuthorizedHttp(creds, http=httplib2.Http(timeout=10))
    return build("calendar", "v3", http=http, cache_discovery=False)


def events_api(folder):
    return client(folder).events()


def body(title, day, start):
    if not start:
        end = date.fromisoformat(day) + timedelta(days=1)
        return {"summary": title, "start": {"date": day}, "end": {"date": str(end)}}
    begin = datetime.fromisoformat(f"{day}T{start}").astimezone()
    return {"summary": title, "start": {"dateTime": begin.isoformat()},
            "end": {"dateTime": (begin + timedelta(hours=1)).isoformat()}}


def sync(service, folder):
    """Send new hub plans to Google, then read every calendar back."""
    google = client(folder)
    api = google.events()
    for plan in service.everything()["plans"]:
        new = body(plan["title"], plan["date"], plan["start"])
        new["description"] = plan["notes"]
        api.insert(calendarId="primary", body=new).execute()
        service.delete("plans", plan["id"])  # Google holds it now
    calendars, page = [], None
    while True:
        reply = google.calendarList().list(pageToken=page).execute()
        calendars += reply.get("items", [])
        page = reply.get("nextPageToken")
        if not page:
            break
    events = []
    today = datetime.now().astimezone()
    for calendar in calendars:
        page = None
        while True:
            reply = api.list(calendarId=calendar["id"], singleEvents=True, maxResults=2500, pageToken=page,
                             timeMin=(today - timedelta(days=60)).isoformat(),
                             timeMax=(today + timedelta(days=365)).isoformat()).execute()
            for item in reply.get("items", []):
                events += days_of(item, calendar)
            page = reply.get("nextPageToken")
            if not page:
                break
    (folder / "calendar.json").write_text(json.dumps(events))
    return len(calendars)


def days_of(item, calendar):
    """One entry for each day an event covers."""
    start = item["start"]
    if "dateTime" in start:
        local = datetime.fromisoformat(start["dateTime"].replace("Z", "+00:00")).astimezone()
        days, time_text = [local.date()], f"{local:%H:%M}"
    else:
        first, end = date.fromisoformat(start["date"]), date.fromisoformat(item["end"]["date"])
        days = [first + timedelta(days=n) for n in range(min((end - first).days, 60))]
        time_text = ""
    writable = (calendar.get("accessRole") in ("owner", "writer")
                and item.get("eventType", "default") == "default")
    return [{"id": item["id"], "calendar": calendar["id"], "writable": writable, "date": str(day),
             "start": time_text, "title": item.get("summary", "Busy")} for day in days]


def cached(folder):
    path = folder / "calendar.json"
    return json.loads(path.read_text()) if path.exists() else []
