# NEXUS HUB 1.8

## Run on Ubuntu
    sudo apt install python3-venv libxcb-cursor0
    cd nexus-hub
    python3 -m venv .venv
    .venv/bin/pip install -r requirements.txt
    .venv/bin/python app/main.py

## Check
- [ ] Old projects are still listed
- [ ] Open a project: edit it, add a task, subtask, milestone, phase and journal entry
- [ ] Link its folder and open it
- [ ] Settings: back up, and turn on start at login
- [ ] Restart the computer: bubble appears and everything is there

Data: ~/.local/share/nexus-hub/  (backups in the backups folder)
Turn start at login off and on again if you move this folder.
