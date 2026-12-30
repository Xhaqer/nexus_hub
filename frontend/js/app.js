const MENU = [
  ["", ["overview:Overview"]],
  ["Projects", ["all:All Projects", "active:Active", "upcoming:Upcoming", "completed:Completed", "archived:Archived"]],
  ["Organize", ["subjects:My Subjects", "skills:Skills", "timer:Study Timer", "timetable:Timetable", "ideas:Ideas Vault", "assignments:Assignments", "goals:Goals", "platforms:Study Resources", "knowledge:Knowledge Base"]],
  ["Plan", ["tasks:Tasks", "calendar:Calendar", "milestones:Milestones", "future:Future Plans"]],
  ["System", ["notifications:Notifications", "settings:Settings"]],
];
// Simple line icons drawn on a 24 x 24 grid.
const ICONS = {
  timer: "M12 8v5l3 2M9 2h6M12 5a8 8 0 100 16 8 8 0 000-16", search: "M11 4a7 7 0 100 14 7 7 0 000-14M16 16l5 5",
  skills: "M12 2l3 7h7l-6 4 2 8-6-5-6 5 2-8-6-4h7z",
  assignments: "M6 3h9l4 4v14H6zM9 13l2 2 4-4", goals: "M12 3a9 9 0 100 18 9 9 0 000-18M12 8a4 4 0 100 8 4 4 0 000-8",
  subjects: "M5 4h14v16H5zM9 4v16M12 9h4",
  platforms: "M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1", notifications: "M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4",
  overview: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10", all: "M3 6h7l2 3h9v10H3z", active: "M6 4l14 8-14 8z",
  upcoming: "M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18", completed: "M4 12l5 5L20 6", archived: "M3 4h18v4H3zM5 8v12h14V8M10 12h4",
  timetable: "M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5", ideas: "M9 18h6M10 21h4M8 14a6 6 0 118 0l-1 2H9z",
  experiments: "M9 3h6M10 3v6l-6 11h16L14 9V3", learning: "M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zM12 6v15",
  knowledge: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4", tasks: "M4 4h16v16H4zM8 12l3 3 5-6", calendar: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4",
  milestones: "M5 21V4h13l-3 4 3 4H5", future: "M4 20L20 4M9 4h11v11", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}
const FILTERS = {
  all: (p) => !p.archived,
  active: (p) => !p.archived && p.status === "active",
  upcoming: (p) => !p.archived && ["idea", "planned"].includes(p.status),
  completed: (p) => !p.archived && p.status === "completed",
  archived: (p) => p.archived,
};
const STATUS = ["idea", "planned", "active", "paused", "completed"];
const PRIORITY = ["low", "medium", "high", "critical"];
const CATEGORY = ["Software", "Hardware", "Research", "Cybersecurity", "Business", "Learning", "Other"];
let bridge = null, data = null;

// Builds an element. Typed text is only ever added as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== false));
  return node;
}
const button = (text, onclick, className = "") => el("button", { type: "button", textContent: text, onclick, className });

function call(action, args = {}) {
  return new Promise((resolve) => bridge.call(action, JSON.stringify(args), (reply) => {
    const answer = JSON.parse(reply);
    if (!answer.ok) alert(answer.error);
    resolve(answer.ok ? answer.result : undefined);
  }));
}
async function reload() { data = await call("load"); render(); }
async function save(table, values, id) { await call("save", { table, values, id }); await reload(); }
async function remove(table, id, what) {
  if (confirm(`Delete ${what}? This cannot be undone.`)) { await call("delete", { table, id }); await reload(); }
}

// fields: [name, label, type, options]
function form(fields, values, submitText, onSubmit) {
  const inputs = {};
  const parts = fields.map(([name, label, type = "text", options]) => {
    let input;
    if (type === "area") input = el("textarea", { rows: 3 });
    else if (type === "select") {
      input = el("select", {}, options.map((o) => {
        const [value, text] = Array.isArray(o) ? o : [o, o];
        return el("option", { value, textContent: text });
      }));
    } else input = el("input", { type });
    if (values[name] !== undefined && values[name] !== null) input.value = values[name];
    inputs[name] = input;
    return el("label", { className: type === "area" ? "wide" : "" }, label, input);
  });
  const box = el("form", { onsubmit: (event) => {
    event.preventDefault();
    box.closest("dialog")?.close();
    onSubmit(Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])));
  } }, parts, el("button", { textContent: submitText, className: "primary" }));
  if (!submitText.startsWith("Add")) return box;
  const what = submitText.slice(4);
  return popup("+ New " + (what || "item"), "New " + (what || "item"), box, "primary");
}
function popup(label, title, content, className = "") {
  const dialog = el("dialog", {}, el("h3", { textContent: title }), content);
  dialog.append(button("Cancel", () => dialog.close()));
  const opener = button(label, () => dialog.showModal(), className);
  const holder = el("div", { className: "adder" }, opener, dialog);
  holder.box = content;
  return holder;
}

const project = (id) => data.projects.find((p) => p.id === id);
const of = (table, id) => data[table].filter((row) => row.project_id === id);
const link = (p, tab = "overview") => el("a", { href: `#project/${p.id}/${tab}`, textContent: p.name });
const today = () => new Date().toLocaleDateString("en-CA");
function progress(id) {
  const tasks = of("tasks", id);
  return tasks.length ? Math.round(100 * tasks.filter((t) => t.done).length / tasks.length) : 0;
}

function checkRow(table, row, text, extra = [], className = "") {
  const box = el("input", { type: "checkbox", checked: !!row.done, onchange: () => save(table, { done: box.checked ? 1 : 0 }, row.id) });
  return el("div", { className: "row " + className }, box,
    el("div", { className: "grow" + (row.done ? " done" : "") }, text), extra);
}
function renameButton(table, row, key) {
  // A prompt keeps quick text edits small.
  return button("Edit", () => {
    const text = prompt("New text", row[key]);
    if (text !== null) save(table, { [key]: text }, row.id);
  });
}

const TABS = {
  overview(p) {
    const parents = [["", "None"], ...data.projects.filter((o) => o.id !== p.id).map((o) => [o.id, o.name])];
    const fields = [["name", "Name"], ["category", "Category", "select", CATEGORY],
      ["status", "Status", "select", STATUS], ["priority", "Priority", "select", PRIORITY],
      ["start_date", "Start date", "date"], ["target_date", "Target date", "date"],
      ["parent_id", "Parent project", "select", parents],
      ["description", "Description", "area"], ["objectives", "Objectives", "area"]];
    return [el("p", { textContent: `Progress: ${progress(p.id)}% of tasks done` }),
      form(fields, p, "Save changes", (v) => save("projects", { ...v, parent_id: v.parent_id ? Number(v.parent_id) : null }, p.id)),
      el("h3", { textContent: "Manage" }),
      button(p.archived ? "Unarchive" : "Archive", () => save("projects", { archived: p.archived ? 0 : 1 }, p.id)), " ",
      button("Delete project", async () => {
        if (!confirm(`Delete ${p.name} with its tasks, plan and journal? Your real files stay.`)) return;
        await call("delete", { table: "projects", id: p.id });
        data = await call("load");
        location.hash = "all";
      })];
  },
  tasks(p) {
    const tasks = of("tasks", p.id);
    const row = (t, sub) => checkRow("tasks", t,
      [t.title, el("div", { className: "muted", textContent: [t.priority, t.deadline && "due " + t.deadline, t.completed_at && "done " + t.completed_at].filter(Boolean).join(" · ") }),
        t.notes && el("div", { className: "muted pre", textContent: t.notes })],
      [!sub && button("+ Subtask", () => {
        const title = prompt("Subtask name");
        if (title) save("tasks", { project_id: p.id, parent_id: t.id, title });
      }), renameButton("tasks", t, "title"), button("✕", () => remove("tasks", t.id, "this task"))],
      sub ? "sub" : "");
    return [form([["title", "New task"], ["priority", "Priority", "select", PRIORITY], ["deadline", "Deadline", "date"], ["notes", "Description", "area"]],
        { priority: "medium" }, "Add task", (v) => save("tasks", { ...v, project_id: p.id })),
      el("div", { className: "board" }, [0, 1].map((done) => el("div", {}, el("h3", { textContent: done ? "Done" : "To do" }),
        tasks.filter((t) => !t.parent_id && !!t.done === !!done).map((t) => [row(t), tasks.filter((s) => s.parent_id === t.id).map((s) => row(s, true))]))))];
  },
  milestones(p) {
    return [form([["title", "New milestone"], ["deadline", "Date", "date"]], {}, "Add milestone", (v) => save("milestones", { ...v, project_id: p.id })),
      of("milestones", p.id).map((m) => checkRow("milestones", m, m.deadline ? `${m.title} · ${m.deadline}` : m.title,
        [renameButton("milestones", m, "title"), button("✕", () => remove("milestones", m.id, "this milestone"))]))];
  },
  plan(p) {
    const phases = of("phases", p.id);
    async function move(index, step) {
      const order = [...phases];
      [order[index], order[index + step]] = [order[index + step], order[index]];
      for (const [position, phase] of order.entries()) await call("save", { table: "phases", values: { position }, id: phase.id });
      reload();
    }
    return [form([["vision", "Vision: where is this going?", "area"]], p, "Save vision", (v) => save("projects", v, p.id)),
      el("h3", { textContent: "Phases" }),
      phases.map((f, i) => el("div", { className: "card" },
        checkRow("phases", f, `Phase ${i + 1}`, [i > 0 && button("↑", () => move(i, -1)),
          i < phases.length - 1 && button("↓", () => move(i, 1)), button("✕", () => remove("phases", f.id, "this phase"))]),
        form([["title", "Title"], ["goals", "Goals, one per line", "area"]], f, "Save phase", (v) => save("phases", v, f.id)))),
      el("h3", { textContent: "Add a phase" }),
      form([["title", "Title"], ["goals", "Goals, one per line", "area"]], {}, "Add phase",
        (v) => save("phases", { ...v, project_id: p.id, position: Math.max(-1, ...phases.map((f) => f.position)) + 1 }))];
  },
  journal(p) {
    return [form([["entry", "What did you do, what broke, what is next?", "area"]], {}, "Add journal entry", (v) => save("journal", { ...v, project_id: p.id })),
      of("journal", p.id).map((j) => el("div", { className: "card" }, el("div", { className: "muted", textContent: j.created_at }),
        el("div", { className: "pre", textContent: j.entry }), renameButton("journal", j, "entry"), " ",
        button("✕", () => remove("journal", j.id, "this entry"))))];
  },
  hardware(p) {
    const parts = of("parts", p.id);
    const cost = (list) => list.reduce((sum, x) => sum + x.quantity * x.price, 0).toLocaleString("en", { maximumFractionDigits: 2 });
    const fields = [["title", "Part"], ["quantity", "Quantity", "number"], ["price", "Price each", "number"]];
    const clean = (v) => ({ ...v, quantity: Math.max(0, Math.round(Number(v.quantity) || 0)), price: Math.max(0, Number(v.price) || 0) });
    const add = form(fields, { quantity: 1, price: 0 }, "Add part", (v) => save("parts", { ...clean(v), project_id: p.id }));
    add.querySelectorAll("input[type=number]").forEach((i) => { i.min = 0; i.step = "any"; });
    return [el("h3", { textContent: "Simulation" }),
      button("Open BenchTwin", () => call("open_url", { url: p.sim_link || "https://benchtwin.com/" })),
      form([["sim_link", "Your design link (optional)"]], p, "Save link", (v) => save("projects", v, p.id)),
      el("h3", { textContent: "Parts (tick when bought)" }), add,
      parts.map((x) => checkRow("parts", x, `${x.quantity} × ${x.title} @ ${x.price}`,
        [button("Edit", () => {
          const quantity = prompt("Quantity", x.quantity); if (quantity === null) return;
          const price = prompt("Price each", x.price); if (price === null) return;
          save("parts", clean({ quantity, price }), x.id);
        }), button("✕", () => remove("parts", x.id, "this part"))])),
      el("p", { textContent: `Total: ${cost(parts)} · Still to buy: ${cost(parts.filter((x) => !x.done))}` }),
      el("h3", { textContent: "Wiring notes" }),
      form([["wiring", "Pins, connections and power", "area"]], p, "Save wiring", (v) => save("projects", v, p.id))];
  },
  files(p) {
    return [el("h3", { textContent: "Project folder" }), el("p", { textContent: p.folder || "No folder linked." }),
      button("Choose folder", async () => { const folder = await call("choose_folder"); if (folder) save("projects", { folder }, p.id); }), " ",
      p.folder && button("Open folder", () => call("open", { path: p.folder })),
      p.folder && browser(p),
      el("h3", { textContent: "Files" }),
      button("Attach a file", async () => { const path = await call("choose_file"); if (path) save("attachments", { project_id: p.id, path }); }),
      el("p", { textContent: "Files stay where they are. Only their location is saved." }),
      of("attachments", p.id).map((a) => el("div", { className: "row" }, el("div", { className: "grow", textContent: a.path }),
        button("Open", () => call("open", { path: a.path })), button("Remove link", () => remove("attachments", a.id, "this link (the file stays)")))),
      el("h3", { textContent: "Resources" }),
      form([["resources", "Links, documentation and tutorials", "area"]], p, "Save resources", (v) => save("projects", v, p.id))];
  },
};

const PAGES = {
  overview() {
    const live = data.projects.filter(FILTERS.all), ids = new Set(live.map((p) => p.id));
    const open = data.tasks.filter((t) => !t.done && ids.has(t.project_id));
    const pending = data.assignments.filter((x) => x.status !== "done");
    const now = new Date(), hour = now.getHours(), day = ((now.getDay() + 6) % 7) + 1;
    const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const time = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const clock = el("div", { className: "clock", textContent: time() });
    const tick = setInterval(() => (clock.isConnected ? (clock.textContent = time()) : clearInterval(tick)), 5000);
    const go = (text, hash, primary) => button(text, () => (location.hash = hash), primary ? "primary" : "");
    const stat = (name, number, text, hash) => el("a", { className: "card stat", href: "#" + hash }, icon(name), el("div", {}, el("strong", { textContent: number }), el("span", { textContent: text })));
    const panel = (title, rows, empty) => el("section", { className: "card panel" }, el("h3", { textContent: title }), rows.length ? rows : el("p", { textContent: empty }));
    const line = (when, text, hash) => el("a", { className: "line", href: "#" + hash }, el("b", { textContent: when }), el("span", { textContent: text }));
    const agenda = [...data.slots.filter((x) => x.day === day).map((x) => [x.start, x.title, "timetable"]),
      ...data.plans.filter((x) => x.date === today()).map((x) => [x.start || "Plan", x.title, "calendar"])].sort((x, y) => x[0].localeCompare(y[0]));
    const due = [...open.filter((t) => t.deadline).map((t) => [t.deadline, t.title, `project/${t.project_id}/tasks`]),
      ...pending.filter((x) => x.due).map((x) => [x.due, x.title, "assignments"]),
      ...data.exams.filter((x) => x.date >= today()).map((x) => [x.date, x.title, "timetable"])].sort((x, y) => x[0].localeCompare(y[0])).slice(0, 6);
    return [el("div", { className: "hero" }, el("div", {}, el("h2", { textContent: hello + (data.prefs.name ? ", " + data.prefs.name : "") }),
          el("div", { className: "muted", textContent: now.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" }) }),
          el("div", { className: "quick" }, go("Open projects", "all", true), go("My subjects", "subjects"), go("Calendar", "calendar"))), clock),
      el("div", { className: "tiles" }, stat("all", live.length, "Projects", "all"), stat("tasks", open.length, "Pending tasks", "tasks"),
        stat("assignments", pending.length, "Assignments", "assignments"), stat("milestones", data.milestones.filter((m) => m.done).length, "Milestones done", "milestones")),
      el("div", { className: "dash" }, panel("Today", agenda.map((x) => line(...x)), "Nothing planned today."),
        panel("Coming up", due.map((x) => line(...x)), "No deadlines ahead."),
        data.subjects.length ? coverage() : "",
        panel("Active projects", live.filter(FILTERS.active).map((p) => line(progress(p.id) + "%", p.name, `project/${p.id}/overview`)), "No active projects."),
        panel("Recent journal", data.journal.filter((j) => ids.has(j.project_id)).slice(0, 4).map((j) => line(j.created_at.slice(5, 10), j.entry.slice(0, 70), `project/${j.project_id}/journal`)), "No entries yet."))];
  },
  settings: settingsPage,
};

const bar = (percent) => { const fill = el("i"); fill.style.width = percent + "%"; return el("div", { className: "bar" }, fill); };

let newFolder = "";
function newProject() {
  const pick = button(newFolder ? "Folder: " + newFolder : "Add project folder (optional)", async () => {
    const folder = await call("choose_folder");
    if (!folder) return;
    newFolder = folder;
    pick.textContent = "Folder: " + folder;
    const name = box.box.querySelector("input");
    if (!name.value) name.value = folder.split("/").pop();
  });
  const box = form([["name", "New project name"], ["category", "Category", "select", CATEGORY], ["status", "Status", "select", STATUS],
    ["description", "What are you trying to build?", "area"]], { category: "Software" }, "Add project",
    (v) => { const folder = newFolder; newFolder = ""; save("projects", { ...v, folder }); });
  box.box.lastChild.before(pick);
  return box;
}

function projectList(filter) {
  const list = data.projects.filter(filter);
  if (!list.length) return el("p", { textContent: "Nothing here yet." });
  return el("div", { className: "grid" }, list.map((p) => el("div", { className: "card project", onclick: () => { location.hash = `project/${p.id}/overview`; } },
    el("span", { className: "chip", textContent: p.category }), el("div", {}, link(p)),
    el("div", { className: "muted", textContent: `${p.status} · ${p.priority} · ${progress(p.id)}%` }), bar(progress(p.id)),
    el("p", { textContent: p.description.slice(0, 140) }),
    p.folder && button("Browse files", (e) => { e.stopPropagation(); location.hash = `project/${p.id}/files`; }))));
}

// Folder browser for a project's linked folder.
const browse = {};
function browser(p) {
  const at = (browse[p.id] ||= { dir: "", file: "" });
  const list = el("div", { className: "tree" }), view = el("div", { className: "viewer" }, el("p", { textContent: "Click a file to view it." }));
  const join = (name) => (at.dir ? at.dir + "/" : "") + name;
  const act = (action, relative) => call(action, { project_id: p.id, relative });
  let seen = "", listed = "";
  async function show(relative) {
    at.file = relative;
    const content = await act("read_file", relative);
    if (at.file !== relative || !content) return;
    seen = relative + JSON.stringify(content);
    const tools = el("div", {}, el("strong", { textContent: relative }), " ", button("Open", () => act("open_in_project", relative)),
      /\.html?$/i.test(relative) && button("Preview page", () => act("preview_html", relative), "primary"));
    view.replaceChildren(tools, content.image ? el("img", { src: content.image + "?" + content.stamp, className: "preview" }) : el("pre", { textContent: content.text }));
  }
  async function fill() {
    const entries = await act("list_dir", at.dir);
    if (!entries) { at.dir = ""; return; }
    listed = at.dir + JSON.stringify(entries);
    list.replaceChildren(...[at.dir && button("← Back", () => { at.dir = at.dir.split("/").slice(0, -1).join("/"); fill(); }),
      ...entries.map((e) => button((e.dir ? "▸ " : "· ") + e.name, () => { if (e.dir) { at.dir = join(e.name); fill(); } else show(join(e.name)); }))].filter(Boolean));
  }
  fill();
  if (at.file) show(at.file);
  // Ask quietly every 2 seconds; redraw only when something changed.
  const quiet = (action, relative) => new Promise((done) => bridge.call(action, JSON.stringify({ project_id: p.id, relative }), (r) => done(JSON.parse(r))));
  const timer = setInterval(async () => {
    if (!list.isConnected) return clearInterval(timer);
    const dir = await quiet("list_dir", at.dir);
    if (dir.ok && at.dir + JSON.stringify(dir.result) !== listed) fill();
    if (!at.file) return;
    const file = await quiet("read_file", at.file);
    if (file.ok && at.file + JSON.stringify(file.result) !== seen) show(at.file);
  }, 2000);
  return el("div", { className: "browser" }, list, view);
}

// Cross-project lists for Tasks, Milestones and Future Plans, with an add form.
function across(table, tab, fields, extra = () => ({})) {
  const live = data.projects.filter(FILTERS.all);
  if (!live.length) return el("p", {}, "Add a project first: ", el("a", { href: "#all", textContent: "All Projects" }));
  const add = form([["project_id", "Project", "select", live.map((p) => [p.id, p.name])], ...fields], {}, "Add " + ({ tasks: "task", milestones: "milestone", phases: "phase" })[table],
    (v) => save(table, { ...v, ...extra(Number(v.project_id)), project_id: Number(v.project_id) }));
  const rows = data[table].filter((r) => live.some((p) => p.id === r.project_id));
  if (table === "tasks") return [add, el("div", { className: "board" }, [0, 1].map((done) => el("div", {}, el("h3", { textContent: done ? "Done" : "To do" }),
    rows.filter((r) => !!r.done === !!done).map((r) => checkRow(table, r, [link(project(r.project_id), tab), " · " + r.title, r.deadline ? " · " + r.deadline : ""])))))];
  return [add, rows.map((r) => table === "phases"
    ? el("div", { className: "card" + (r.done ? " done" : "") }, link(project(r.project_id), tab), " · " + r.title)
    : checkRow(table, r, [link(project(r.project_id), tab), " · " + r.title, r.deadline ? " · " + r.deadline : ""],
        [button("✕", () => remove(table, r.id, "this item"))]))];
}

// Ideas, experiments, skills and notes all work the same way.
const TRACKS = { everyday: "Class Subjects", goal: "Personal Studies", future: "Future Studies" };
const COLLECTIONS = {
  subjects: { table: "subjects", noun: "subject", fields: () => [["title", "Subject"], ["code", "Course code"], ["teacher", "Lecturer or teacher"], ["track", "Track", "select", Object.entries(TRACKS)], ["comes_after", "Start after finishing (for Future Studies)"], ["notes", "Topics and notes", "area"]] },
  ideas: { table: "ideas", noun: "idea", fields: () => [["title", "Idea"], ["category", "Category", "select", CATEGORY],
    ["difficulty", "Difficulty", "select", ["easy", "medium", "hard"]], ["description", "Description and uses", "area"], ["links", "Links", "area"]] },
  assignments: { table: "assignments", noun: "assignment", fields: () => [["title", "Assignment"],
    ["subject", "Subject", "select", [["", "None"], ...data.subjects.map((x) => [x.title, x.title])]], ["due", "Due date", "date"],
    ["status", "Status", "select", ["to do", "doing", "done"]], ["notes", "Details", "area"]] },
  goals: { table: "goals", noun: "goal", fields: () => [["title", "Goal"], ["due", "Target date", "date"],
    ["status", "Status", "select", ["planned", "working on it", "achieved"]], ["notes", "Why and how", "area"]] },
  knowledge: { table: "notes", noun: "note", fields: () => [["title", "Title"], ["body", "What did you learn?", "area"]] },
};
const opened = new Set();

async function toProject(idea) {
  if (!confirm(`Turn "${idea.title}" into a project?`)) return;
  const id = await call("save", { table: "projects", values: { name: idea.title, category: idea.category,
    description: idea.description, resources: idea.links } });
  if (!id) return;
  await call("delete", { table: "ideas", id: idea.id });
  data = await call("load");
  location.hash = `project/${id}/overview`;
}

function collection(page) {
  const { table, noun, fields } = COLLECTIONS[page];
  const clean = (v) => ("project_id" in v ? { ...v, project_id: v.project_id ? Number(v.project_id) : null } : v);
  const cards = [...data[table]].reverse().map((row) => el("article", { className: "card tile" },
    el("span", { className: "chip", textContent: row.code || row.category || row.status || noun }), row.difficulty && el("span", { className: "chip", textContent: row.difficulty }),
    el("h3", { textContent: row.title }), row.due && el("div", { className: "muted", textContent: [row.subject, "Due " + row.due].filter(Boolean).join(" · ") }),
    el("p", { className: "pre", textContent: (row.description || row.objective || row.body || row.resources || row.notes || (row.teacher && "Lecturer: " + row.teacher) || "No details yet.").slice(0, 220) }),
    popup("Open", row.title, form(fields(), row, "Save", (v) => save(table, clean(v), row.id))),
    page === "ideas" && button("Turn into project", () => toProject(row)),
    button("Delete", () => remove(table, row.id, "this " + noun))));
  return [form(fields(), {}, "Add " + noun, (v) => save(table, clean(v))),
    cards.length ? el("div", { className: "grid" }, cards) : el("p", { textContent: "Nothing here yet." })];
}

let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let google = null;
async function syncGoogle(sync) {
  google = await call("calendar", { sync });
  data = await call("load");
  if (location.hash === "#calendar" && !document.querySelector("dialog[open]")) render();
  if (google.waiting) setTimeout(() => syncGoogle(false).then(() => { if (!google.waiting) syncGoogle(true); }), 2000);
}
function googlePanel() {
  if (!google) { google = { events: [] }; syncGoogle(false).then(() => syncGoogle(true)); }
  return el("div", {},
    google.connected ? [button("Sync now", () => syncGoogle(true), "primary"), " ",
        button("Disconnect Google", async () => { await call("google_disconnect"); google = null; render(); })]
      : button(google.waiting ? "Waiting for sign-in in your browser…" : "Connect Google Calendar",
          async () => { await call("google_connect"); syncGoogle(false); }, "primary"),
    google.connected ? el("p", { textContent: `${google.events.length} Google entries loaded.` }) : "",
    google.problem ? el("p", { textContent: google.problem }) : "");
}

// Everything on one date, plus a form to plan something new.
function openDay(date, items) {
  const dialog = el("dialog", { onclose: () => dialog.remove() });
  const after = async () => { dialog.close(); await syncGoogle(true); render(); };
  const rows = items.map((item) => el("div", { className: "row" }, el("div", { className: "grow", textContent: item.text }),
    item.plan && button("Delete", async () => { await call("delete", { table: "plans", id: item.plan }); after(); }),
    item.google && item.writable && [button("Rename", async () => { const title = prompt("New title", item.title); if (title) { await call("google_change", { event_id: item.google, calendar: item.calendar, title }); after(); } }),
      button("Delete", async () => { if (confirm("Delete this from Google Calendar too?")) { await call("google_change", { event_id: item.google, calendar: item.calendar }); after(); } })],
    item.href && button("Go", () => { dialog.close(); location.hash = item.href; })));
  dialog.append(...[el("h3", { textContent: new Date(date + "T00:00").toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" }) }),
    ...rows, form([["title", "Plan something"], ["start", "Time (optional)", "time"], ["notes", "Notes", "area"]], {}, "Save plan",
      async (v) => { await call("save", { table: "plans", values: { ...v, date } }); after(); }),
    button("Close", () => dialog.close())]);
  document.body.append(dialog);
  dialog.showModal();
}

function calendar() {
  const events = {};
  const push = (date, item) => date && (events[date] ||= []).push(item);
  const add = (date, p, tab, text) => !p.archived && push(date, { href: `#project/${p.id}/${tab}`, text: `${text} (${p.name})` });
  for (const t of data.tasks) if (!t.done) add(t.deadline, project(t.project_id), "tasks", t.title);
  for (const m of data.milestones) if (!m.done) add(m.deadline, project(m.project_id), "milestones", "★ " + m.title);
  for (const p of data.projects) if (p.status !== "completed") add(p.target_date, p, "overview", "Target date");
  for (const x of data.exams) push(x.date, { href: "#timetable", text: "✎ " + x.title });
  for (const x of data.assignments) if (x.status !== "done") push(x.due, { href: "#assignments", text: "✍ " + x.title });
  for (const x of data.goals) if (x.status !== "achieved") push(x.due, { href: "#goals", text: "◎ " + x.title });
  const panel = googlePanel();
  for (const g of google.events) push(g.date, { google: g.id, calendar: g.calendar, writable: g.writable, title: g.title, text: `${g.start} ${g.title}`.trim() });
  for (const x of data.plans) push(x.date, { plan: x.id, text: `${x.start} ${x.title}`.trim() });
  const turn = (step) => { month = new Date(month.getFullYear(), month.getMonth() + step, 1); render(); };
  const cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => el("strong", { textContent: d }));
  for (let i = 0; i < (month.getDay() + 6) % 7; i++) cells.push(el("div"));
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const date = new Date(month.getFullYear(), month.getMonth(), d).toLocaleDateString("en-CA");
    const items = events[date] || [];
    cells.push(el("button", { type: "button", className: "day" + (date === today() ? " today" : ""), onclick: () => openDay(date, items) },
      el("div", { textContent: d }), items.slice(0, 3).map((e) => el("small", { textContent: e.text })),
      items.length > 3 && el("small", { textContent: `+${items.length - 3} more` })));
  }
  return [panel, el("div", { className: "tabs" }, button("‹", () => turn(-1)), button("›", () => turn(1)),
      el("h3", { textContent: month.toLocaleDateString("en", { month: "long", year: "numeric" }), className: "month" })),
    el("div", { className: "calendar" }, cells),
    el("p", { textContent: "Click a date to see it and plan it." })];
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function timetable() {
  const slotFields = [["title", "Subject"], ["kind", "Type", "select", ["Class", "Study", "Other"]],
    ["day", "Day", "select", DAYS.map((d, i) => [i + 1, d])], ["start", "Starts", "time"], ["finish", "Ends", "time"], ["place", "Room or place"]];
  const examFields = [["title", "Exam or test"], ["date", "Date", "date"], ["start", "Time", "time"], ["place", "Room"]];
  const todayNumber = ((new Date().getDay() + 6) % 7) + 1;
  const editable = (table, row, fields, text) => el("details", { className: "card" },
    el("summary", { textContent: text }),
    form(fields, row, "Save", (v) => save(table, v.day ? { ...v, day: Number(v.day) } : v, row.id)),
    button("Delete", () => remove(table, row.id, "this entry")));
  return [el("h3", { textContent: "Uploaded timetables" }),
    button("Upload a timetable", async () => { await call("upload"); reload(); }),
    data.uploads.map((u) => el("div", { className: "card" }, el("div", { textContent: u.title }),
      /\.(png|jpe?g)$/i.test(u.path) && el("img", { src: "file://" + encodeURI(u.path), alt: u.title, className: "preview" }),
      button("Open", () => call("open", { path: u.path })), " ",
      button("Delete", async () => { if (confirm("Delete this upload? Your original file stays.")) { await call("remove_upload", { id: u.id }); reload(); } }))),
    el("h3", { textContent: "My week" }),
    form(slotFields, { day: todayNumber }, "Add to week", (v) => save("slots", { ...v, day: Number(v.day) })),
    DAYS.map((name, i) => {
      const rows = data.slots.filter((s) => s.day === i + 1).sort((a, b) => a.start.localeCompare(b.start));
      return rows.length && [el("h3", { textContent: name + (i + 1 === todayNumber ? " (today)" : "") }),
        rows.map((s) => editable("slots", s, slotFields, [`${s.start}–${s.finish}`, s.title, s.kind, s.place].filter(Boolean).join(" · ")))];
    }),
    el("h3", { textContent: "Exams and tests" }),
    form(examFields, {}, "Add exam", (v) => save("exams", v)),
    [...data.exams].sort((a, b) => a.date.localeCompare(b.date)).map((x) =>
      editable("exams", x, examFields, [x.date, x.start, x.title, x.place].filter(Boolean).join(" · ")))];
}

function themeSection() {
  const choose = async (name) => { preview = null; await call("select_theme", { name }); await reload(); };
  const MAIN = ["holo", "titanium", "tactical", "industrial", "darkops", "noir"];
  const cards = MAIN.map((k) => [k, data.themes[k]]).map(([key, t]) => {
    const sample = el("div", { className: "sample" }, el("i"), el("i"), el("i"));
    const swatches = el("div", { className: "swatches" }, ["back", "card", "line", "accent", "accent2", "text"].map((k) => { const dot = el("b", { title: t[k] }); dot.style.background = t[k]; return dot; }));
    for (const [k, v] of Object.entries(t)) sample.style.setProperty("--p-" + k, v);
    const active = data.prefs.theme === key;
    return el("article", { className: "card tile" + (active ? " active-theme" : "") }, sample, swatches, el("h3", { textContent: t.name }),
      el("p", { textContent: t.about }), active ? el("span", { className: "chip", textContent: "✓ Active" })
        : el("div", {}, button("Preview", () => { preview = key; render(); }), " ", button("Apply", () => choose(key), "primary")));
  });
  const classic = el("select", { onchange: () => classic.value && choose(classic.value) },
    [["", "None"], ...Object.entries(data.themes).filter(([k]) => !MAIN.includes(k)).map(([k, t]) => [k, t.name]), ["dark", "Midnight"], ["graphite", "Graphite"], ["light", "Light"], ["paper", "Paper"], ["ocean", "Ocean"], ["forest", "Forest"], ["sunset", "Plum"], ["carbon", "Carbon black"]]
      .map(([value, textContent]) => el("option", { value, textContent })));
  classic.value = MAIN.includes(data.prefs.theme) ? "" : data.prefs.theme;
  return el("section", { className: "card" }, el("h3", { textContent: "Appearance / Themes" }),
    preview && el("div", { className: "row" }, el("div", { className: "grow", textContent: "Previewing " + data.themes[preview].name }),
      button("Keep it", () => choose(preview), "primary"), button("Cancel", () => { preview = null; render(); })),
    el("div", { className: "grid" }, cards), el("form", {}, el("label", {}, "Classic themes", classic)),
    button("Reset to default", () => choose("titanium")));
}

function settingsPage() {
  const set = async (key, value) => { await call("set_pref", { key, value }); await reload(); };
  const pick = (key, label, options) => {
    const select = el("select", { onchange: () => set(key, select.value) }, options.map(([value, textContent]) => el("option", { value, textContent })));
    select.value = data.prefs[key];
    return el("label", {}, label, select);
  };
  const typed = (key, label, type = "text") => {
    const input = el("input", { type, value: data.prefs[key], onchange: () => set(key, input.value.trim()) });
    return el("label", {}, label, input);
  };
  const yesNo = [["1", "On"], ["0", "Off"]];
  const action = (text, name) => button(text, async () => { await call(name); await reload(); });
  const section = (title, ...children) => el("section", { className: "card" }, el("h3", { textContent: title }), children);
  const fields = (...items) => el("form", { onsubmit: (e) => e.preventDefault() }, items);
  const auto = el("select", { onchange: async () => { await call("autostart", { enabled: auto.value === "1" }); await reload(); } },
    yesNo.map(([value, textContent]) => el("option", { value, textContent })));
  auto.value = data.autostart ? "1" : "0";
  return [
    section("Profile and logo", el("div", { className: "logo-row" }, el("img", { src: data.logo, alt: "Current logo" }),
        el("div", {}, action("Upload my logo", "choose_icon"), " ", button("Use default", () => set("icon", "")),
          el("p", { textContent: "A square PNG or SVG with a transparent background works best. It is used in the side panel, bubble and tray." }))),
      fields(typed("name", "Your name"), typed("hub_name", "App name"))),
    themeSection(),
    section("Fine tuning (optional)", fields(...[["glow", "Glow", 0, 100], ["glass", "Glass transparency", 0, 40], ["anim", "Animation", 0, 200], ["border", "Border strength", 0, 200]]
      .map(([key, label, min, max]) => {
        const input = el("input", { type: "range", min, max, onchange: () => set(key, input.value) });
        input.value = data.prefs[key];
        return el("label", {}, label, input);
      })), button("Reset fine tuning", async () => { for (const [key, value] of [["glow", "25"], ["glass", "8"], ["anim", "100"], ["border", "100"]]) await call("set_pref", { key, value }); reload(); })),
    section("Style", fields(
      typed("accent", "Accent colour", "color"),
      pick("font", "Font", [["system-ui", "System"], ["serif", "Serif"], ["monospace", "Monospace"]]),
      pick("text_size", "Text size", [["13", "Small"], ["15", "Normal"], ["18", "Large"], ["21", "Extra large"]]),
      pick("density", "Spacing", [["compact", "Compact"], ["normal", "Comfortable"]]),
      pick("corners", "Corners", [["4", "Sharp"], ["14", "Rounded"], ["22", "Very round"]]),
      pick("sidebar", "Side panel", [["full", "Icons and names"], ["icons", "Icons only"]]),
      pick("motion", "Animations", yesNo))),
    section("Wallpaper", action("Choose wallpaper", "choose_wallpaper"), " ", button("Remove", () => set("wallpaper", "")),
      fields(pick("fit", "Picture style", [["cover", "Fill the window"], ["contain", "Show whole picture"], ["100% 100%", "Stretch"], ["auto", "Original size, tiled"]]),
        pick("dim", "Dimming (higher is easier to read)", [["50", "Light"], ["70", "Medium"], ["85", "Strong"]]),
        pick("blur", "Blur", [["0", "None"], ["4", "Soft"], ["10", "Strong"]]))),
    section("Behaviour", fields(el("label", {}, "Start when I log in", auto),
      pick("launch", "When the app starts", [["bubble", "Show the bubble"], ["window", "Open the window"]]),
      pick("start_page", "First page", [["overview", "Overview"], ["all", "All Projects"], ["timetable", "Timetable"], ["tasks", "Tasks"], ["calendar", "Calendar"]]),
      pick("bubble_size", "Bubble size", [["48", "Small"], ["64", "Normal"], ["88", "Large"]]),
      pick("on_top", "Bubble stays on top", yesNo))),
    section("Notifications", fields(pick("reminders", "Due tasks and milestones", yesNo),
      pick("exam_reminder", "Exams", yesNo), pick("class_reminder", "Before a class or study session", [["0", "Off"], ["5", "5 minutes"], ["10", "10 minutes"], ["30", "30 minutes"]]))),
    section("Second backup location", el("p", { textContent: data.mirror || "Not set. Choose a USB drive or a folder that syncs to the cloud." }),
      action("Choose folder", "choose_mirror"), " ", data.mirror && action("Stop copying", "clear_mirror")),
    section("Data and backup", fields(pick("auto_backup", "Daily automatic backup", yesNo)),
      button("Back up now", async () => { const path = await call("backup"); if (path) alert("Saved: " + path); }), " ",
      button("Restore a backup", async () => { if (await call("restore")) { await reload(); alert("Restored."); } }), " ",
      button("Export JSON", async () => { const path = await call("export"); if (path) alert("Exported: " + path); }), " ",
      button("Open data folder", () => call("open_data"))),
  ];
}

let preview = null;
function applyLook() {
  const root = document.documentElement;
  const name = preview || data.prefs.theme, theme = data.themes[name];
  const look = preview ? { ...data.prefs, accent: theme.accent } : data.prefs;
  const colors = preview ? Object.fromEntries(["back", "card", "field", "line", "text", "muted", "scheme"].map((k) => [k, theme[k]])) : data.colors;
  root.dataset.look = theme ? name : "classic";
  root.style.setProperty("--accent2", theme ? theme.accent2 : look.accent);
  root.style.setProperty("--accent3", theme ? theme.accent3 : look.accent);
  for (const [key, value] of Object.entries(colors)) root.style.setProperty("--" + key, value);
  root.style.colorScheme = colors.scheme;
  root.style.setProperty("--accent", look.accent);
  // Black or white text on the accent, whichever is easier to read.
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(look.accent.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  root.style.setProperty("--on-accent", 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#000" : "#fff");
  const strength = Number(look.border);
  root.style.setProperty("--line", strength <= 100 ? `color-mix(in srgb, ${colors.line} ${strength}%, ${colors.card})`
    : `color-mix(in srgb, ${colors.text} ${(strength - 100) / 3}%, ${colors.line})`);
  root.style.setProperty("--glow", look.glow + "%");
  root.style.setProperty("--glass", 100 - look.glass + "%");
  root.style.setProperty("--anim", look.anim / 100);
  root.style.setProperty("--radius", look.corners + "px");
  root.style.setProperty("--gap", look.density === "compact" ? "8px" : "14px");
  root.classList.toggle("still", look.motion === "0" || look.anim === "0");
  document.body.classList.toggle("icons", look.sidebar === "icons");
  document.body.style.font = `${look.text_size}px/1.5 ${look.font}, sans-serif`;
  const wall = document.getElementById("wall"), veil = document.getElementById("veil");
  wall.style.backgroundImage = data.wallpaper_url ? `url("${data.wallpaper_url}")` : "none";
  wall.style.backgroundSize = look.fit;
  wall.style.backgroundRepeat = look.fit === "auto" ? "repeat" : "no-repeat";
  wall.style.filter = `blur(${look.blur}px)`;
  veil.style.opacity = data.wallpaper_url ? look.dim / 100 : 0;
  document.getElementById("brand").replaceChildren(el("img", { src: data.logo, alt: "Logo" }),
    el("div", {}, el("strong", { textContent: look.hub_name }), el("small", { textContent: "Welcome" + (look.name ? ", " + look.name : "") })));
  const control = (text, name) => button(text, () => call("window", { name }));
  const find = el("input", { type: "search", placeholder: "Search everything, then press Enter", ariaLabel: "Search",
    onkeydown: (e) => { if (e.key === "Enter" && find.value.trim()) location.hash = "search/" + encodeURIComponent(find.value.trim()); } });
  document.getElementById("top").replaceChildren(button("← Back", () => history.back(), "back"), find, control("Minimize to bubble", "minimize"),
    data.tray ? control("Hide bubble", "hide") : "", control("Exit", "exit"));
}

function platformList() {
  const fields = [["title", "Platform name"], ["url", "Your profile link (https://...)"], ["category", "Category"], ["note", "Note", "area"]];
  return [form(fields, {}, "Add platform", (v) => save("platforms", v)),
    el("p", { textContent: "Save links only, never passwords." }),
    el("div", { className: "grid" }, data.platforms.map((x) => el("article", { className: "card tile" },
      el("span", { className: "chip", textContent: x.category || "Study" }), el("h3", { textContent: x.title }), el("p", { textContent: x.note }),
      el("div", { className: "actions" }, button("Open profile", () => call("open_url", { url: x.url }), "primary"),
        popup("Edit", x.title, form(fields, x, "Save", (v) => save("platforms", v, x.id))),
        button("Remove", () => remove("platforms", x.id, "this link"), "danger")))))];
}
// PIN gate in front of the study links.
function pinForm(fields, text, action) {
  return form(fields.map(([name, label]) => [name, label, "password"]), {}, text, async (v) => { await call(action, v); reload(); });
}
function lockCard() {
  const make = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const art = make("svg", { viewBox: "0 0 120 120", class: "lock-art", "aria-hidden": "true" });
  art.append(make("circle", { cx: 60, cy: 60, r: 54, class: "orbit" }), make("circle", { cx: 60, cy: 60, r: 44, class: "orbit back" }),
    make("path", { d: "M46 57V46a14 14 0 0128 0v11", class: "shackle" }), make("rect", { x: 38, y: 56, width: 44, height: 34, rx: 8, class: "body" }),
    make("path", { d: "M60 68v10", class: "key" }));
  const pin = el("input", { type: "password", placeholder: "• • • •", autocomplete: "off", ariaLabel: "PIN" });
  const note = el("p", { textContent: "Enter your PIN to open your links.", role: "status" });
  const card = el("div", { className: "lock-card" }, art, el("h2", { textContent: "Secure vault" }), note,
    el("form", { onsubmit: (e) => {
      e.preventDefault();
      bridge.call("unlock", JSON.stringify({ pin: pin.value }), (reply) => {
        const answer = JSON.parse(reply);
        if (answer.ok) { card.classList.add("open"); note.textContent = "Access granted"; setTimeout(reload, 800); return; }
        note.textContent = answer.error; pin.value = "";
        card.classList.remove("wrong"); void card.offsetWidth; card.classList.add("wrong");
      });
    } }, pin, el("button", { textContent: "Unlock", className: "primary" })));
  setTimeout(() => pin.focus(), 50);
  return card;
}
function countUp(page) {
  if (data.prefs.motion === "0" || data.prefs.anim === "0") return;
  for (const node of page.querySelectorAll(".tiles strong")) {
    const goal = Number(node.textContent), begin = performance.now();
    const step = (now) => { const part = Math.max(0, Math.min(1, (now - begin) / 700)); node.textContent = Math.round(goal * part); if (part < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}
function platforms() {
  if (data.locked) return lockCard();
  if (!data.has_pin) return [popup("Set a PIN", "Set a PIN", pinForm([["pin", "New PIN (4 or more characters)"]], "Save PIN", "set_pin")), platformList()];
  return [button("Lock now", async () => { await call("lock"); reload(); }), " ",
    popup("Change PIN", "Change PIN", pinForm([["old", "Current PIN"], ["pin", "New PIN"]], "Save PIN", "set_pin")),
    popup("Remove PIN", "Remove PIN", pinForm([["pin", "Current PIN"]], "Remove", "remove_pin")), platformList()];
}
// Lock again on leaving the page or hiding the window.
async function relock() {
  if (data?.has_pin && !data.locked) { await call("lock"); await reload(); }
}
window.addEventListener("hashchange", () => location.hash !== "#platforms" && relock());
document.addEventListener("visibilitychange", () => document.hidden && relock());

function notifications() {
  const list = [...data.alerts].reverse();
  return [button("Mark all as read", async () => { await call("read_alerts"); reload(); }),
    list.length ? list.map((a) => el("div", { className: "card" }, el("strong", { textContent: (a.seen ? "" : "● ") + a.title }),
      el("div", { className: "muted", textContent: a.created }))) : el("p", { textContent: "No notifications yet." })];
}
const ABOUT = { timer: "Focus on one thing and see the hours add up.", search: "Matches from across the hub.", skills: "Built from your subject topics. Tick topics to raise your coverage.", assignments: "Coursework to hand in, with due dates.", goals: "What you are aiming for and by when.", subjects: "Your subjects and the topics in each. Tick what you have covered.", overview: "Your day at a glance.", all: "Every project you are building. Open one to work on it.", active: "Projects in progress now.",
  upcoming: "Ideas and plans waiting to start.", completed: "Work you have finished.", archived: "Projects set aside.",
  timetable: "Your classes, study sessions and exams.", ideas: "Catch ideas early and grow the good ones into projects.",
  experiments: "Small tests: what you tried and what happened.", learning: "Skills you are building.", knowledge: "Notes worth keeping.",
  platforms: "One-click links to your study profiles.", tasks: "What needs doing across projects.", calendar: "Your deadlines and exams by date.",
  milestones: "Big achievements to aim for.", future: "Where each project is heading.", notifications: "Reminders you may have missed.",
  settings: "Make the hub yours.", project: "Everything about this project in one place." };

// One source of truth: subjects and their topics feed Subjects, Skills and Overview.
const topicsOf = (s) => data.topics.filter((t) => t.subject_id === s.id);
const percentOf = (list) => (list.length ? Math.round((100 * list.filter((t) => t.done).length) / list.length) : 0);
function ring(percent) {
  const make = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const svg = make("svg", { viewBox: "0 0 36 36", class: "ring", role: "img", "aria-label": percent + "% covered" });
  const circle = { cx: 18, cy: 18, r: 15.9155 };
  const text = make("text", { x: 18, y: 21 });
  text.textContent = percent + "%";
  svg.append(make("circle", { ...circle, class: "track" }), make("circle", { ...circle, class: "value", "stroke-dasharray": `${percent} 100`, opacity: percent ? 1 : 0 }), text);
  return svg;
}
// Long topic lists stay folded, then scroll and filter inside the card.
const topicView = {};
function topicPanel(s, skillView) {
  const key = (skillView ? "skill" : "topic") + s.id;
  const view = (topicView[key] ||= { open: false, text: "", show: "all", top: 0 });
  const topics = topicsOf(s);
  const items = topics.map((t) => skillView
    ? el("span", { className: "skill" + (t.done ? " got" : ""), textContent: (t.done ? "✓ " : "○ ") + t.title })
    : checkRow("topics", t, t.title, [button("✕", () => remove("topics", t.id, "this topic"))]));
  const list = el("div", { className: "scroll" + (skillView ? "" : " columns"), onscroll: () => (view.top = list.scrollTop) }, items);
  const search = el("input", { placeholder: "Search topics", value: view.text });
  const show = el("select", {}, [["all", "All"], ["todo", "To do"], ["done", "Done"]].map(([value, textContent]) => el("option", { value, textContent })));
  show.value = view.show;
  const filter = () => {
    view.text = search.value; view.show = show.value;
    topics.forEach((t, i) => (items[i].hidden = !t.title.toLowerCase().includes(view.text.toLowerCase())
      || (view.show === "todo" && !!t.done) || (view.show === "done" && !t.done)));
  };
  search.oninput = show.onchange = filter;
  filter();
  const input = el("input", { placeholder: "Add topics, separated by commas" });
  const add = !skillView && el("form", { onsubmit: async (e) => {
    e.preventDefault();
    for (const title of input.value.split(",").map((x) => x.trim()).filter(Boolean)) await call("save", { table: "topics", values: { subject_id: s.id, title } });
    reload();
  } }, input, el("button", { textContent: "Add" }));
  const panel = el("details", { className: "topics", open: view.open, ontoggle: () => {
      view.open = panel.open;
      if (panel.open) list.scrollTop = view.top;
    } },
    el("summary", { textContent: `Topics: ${topics.filter((t) => t.done).length} of ${topics.length} done` }),
    topics.length > 8 && el("div", { className: "filters" }, search, show), list, add);
  requestAnimationFrame(() => (list.scrollTop = view.top));
  return panel;
}
function links(s) {
  const has = (text) => text.toLowerCase().includes(s.title.toLowerCase());
  const chip = (count, word, page) => count > 0 && el("a", { className: "chip", href: "#" + page, textContent: `${count} ${word}` });
  return el("div", {}, chip(data.assignments.filter((a) => a.subject === s.title && a.status !== "done").length, "open assignments", "assignments"),
    chip(data.slots.filter((x) => has(x.title)).length, "weekly sessions", "timetable"),
    chip(data.exams.filter((x) => has(x.title) && x.date >= today()).length, "coming exams", "timetable"));
}
const shownTracks = () => data.prefs.tracks.split(",");
const counted = () => data.subjects.filter((s) => s.track !== "future" && shownTracks().includes(s.track));
function subjectCard(s, skillView) {
  const { fields } = COLLECTIONS.subjects;
  const future = s.track === "future";
  const facts = future ? [s.comes_after && "After " + s.comes_after, `${topicsOf(s).length} topics planned`]
    : [s.code, s.teacher, `${topicsOf(s).filter((t) => t.done).length} of ${topicsOf(s).length} topics`];
  return el("article", { className: "card tile" },
    el("div", { className: "head" }, !future && ring(percentOf(topicsOf(s))), el("div", {}, el("h3", { textContent: s.title }),
      el("div", { className: "muted", textContent: facts.filter(Boolean).join(" · ") }))),
    !future && links(s),
    topicPanel(s, skillView),
    !skillView && el("div", { className: "actions" }, future && button("Start now", () => save("subjects", { track: "goal" }, s.id), "primary"),
      popup("Edit", s.title, form(fields(), s, "Save", (v) => save("subjects", v, s.id))),
      button("Delete", () => remove("subjects", s.id, "this subject and its topics"), "danger")));
}
const gridOf = (list, skillView) => el("div", { className: "grid wide-grid" }, list.map((s) => subjectCard(s, skillView)));
function subjectsPage(skillView) {
  if (skillView) return [coverage(), counted().length ? gridOf(counted(), true)
    : el("p", { textContent: "Nothing to show. Choose a track above or add a subject under My Subjects." })];
  return [form(COLLECTIONS.subjects.fields(), { track: "everyday" }, "Add subject", (v) => save("subjects", v)),
    Object.entries(TRACKS).map(([key, label]) => {
      const list = data.subjects.filter((s) => s.track === key);
      return [el("h3", { textContent: label }), list.length ? gridOf(list, false) : el("p", { textContent: "No subjects here yet." })];
    })];
}
function coverage() {
  const toggle = (key) => {
    const on = shownTracks().includes(key);
    return button(TRACKS[key], async () => {
      const value = on ? shownTracks().filter((k) => k !== key) : [...shownTracks(), key];
      await call("set_pref", { key: "tracks", value: value.join(",") });
      reload();
    }, on ? "on" : "");
  };
  const all = counted().flatMap(topicsOf), done = all.filter((t) => t.done).length;
  const figure = (number, text) => el("div", {}, el("strong", { textContent: number }), el("span", { textContent: text }));
  const row = (s) => {
    const topics = topicsOf(s), percent = percentOf(topics), next = topics.find((t) => !t.done);
    const state = !topics.length ? "No topics" : percent === 100 ? "Complete" : percent >= 70 ? "Almost there" : percent ? "In progress" : "Not started";
    return el("div", { className: "subject-line" + (percent === 100 ? " full" : "") },
      el("div", { className: "subject-top" }, el("b", { textContent: s.title }), el("span", { className: "state", textContent: state }), el("strong", { textContent: percent + "%" })),
      bar(percent),
      el("small", { textContent: `${topics.filter((t) => t.done).length} of ${topics.length} topics` + (next ? " · Next: " + next.title : "") }));
  };
  return el("section", { className: "card progress-card" },
    el("div", { className: "progress-title" }, el("h3", { textContent: "Study progress" }), el("div", { className: "segmented" }, toggle("everyday"), toggle("goal"))),
    el("div", { className: "progress-body" },
      el("div", { className: "gauge" }, ring(percentOf(all)), el("div", { className: "figures" }, figure(done, "covered"), figure(all.length - done, "left"), figure(counted().length, "subjects"))),
      el("div", { className: "lines" }, counted().length ? [...counted()].sort((x, y) => percentOf(topicsOf(y)) - percentOf(topicsOf(x))).map(row)
        : el("p", { textContent: "Choose a track above, or add a subject under My Subjects." }))));
}

window.refresh = () => { if (!document.querySelector("dialog[open]")) reload(); };
function timerPage() {
  const running = data.timer;
  const week = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i);
    return { name: d.toLocaleDateString("en", { weekday: "short" }), date: d.toLocaleDateString("en-CA") }; });
  week.forEach((d) => (d.minutes = data.sessions.filter((x) => x.date === d.date).reduce((sum, x) => sum + x.minutes, 0)));
  const most = Math.max(60, ...week.map((d) => d.minutes)), total = week.reduce((sum, d) => sum + d.minutes, 0);
  let top;
  if (running) {
    const face = el("div", { className: "clock" });
    const tick = () => { const left = Math.max(0, Math.round(running.end - Date.now() / 1000));
      face.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`; };
    tick();
    const beat = setInterval(() => (face.isConnected ? tick() : clearInterval(beat)), 500);
    setTimeout(() => {}, 0);
    top = [el("h3", { textContent: "Studying: " + running.title }), face,
      button("Stop and save", async () => { await call("timer_stop"); reload(); }, "primary")];
  } else {
    const names = ["General study", ...data.subjects.flatMap((s) => [s.title, ...topicsOf(s).filter((t) => !t.done).map((t) => `${s.title}: ${t.title}`)])];
    const what = el("select", {}, names.map((n) => el("option", { value: n, textContent: n })));
    const long = el("input", { type: "number", min: 1, max: 180, value: 25 });
    top = el("form", { onsubmit: async (e) => { e.preventDefault(); await call("timer_start", { title: what.value, minutes: long.value || 25 }); reload(); } },
      el("label", {}, "What are you studying?", what), el("label", {}, "Minutes", long), el("button", { textContent: "Start focus", className: "primary" }));
  }
  return [el("section", { className: "card focus" }, top),
    el("section", { className: "card" }, el("h3", { textContent: `Last 7 days: ${(total / 60).toFixed(1)} hours` }),
      el("div", { className: "week" }, week.map((d) => { const column = el("i"); column.style.height = (100 * d.minutes) / most + "%";
        return el("div", {}, el("small", { textContent: d.minutes + "m" }), el("span", {}, column), el("small", { textContent: d.name })); })))];
}
function searchPage(query) {
  const words = query.toLowerCase();
  const places = [["projects", "Project", (r) => `project/${r.id}/overview`], ["tasks", "Task", (r) => `project/${r.project_id}/tasks`],
    ["journal", "Journal", (r) => `project/${r.project_id}/journal`], ["ideas", "Idea", () => "ideas"], ["notes", "Note", () => "knowledge"],
    ["subjects", "Subject", () => "subjects"], ["topics", "Topic", () => "subjects"], ["assignments", "Assignment", () => "assignments"], ["goals", "Goal", () => "goals"]];
  const found = places.flatMap(([table, kind, to]) => data[table]
    .filter((r) => [r.title, r.name, r.description, r.body, r.notes, r.entry, r.code].some((v) => String(v || "").toLowerCase().includes(words)))
    .map((r) => el("a", { className: "card line", href: "#" + to(r) }, el("b", { textContent: kind }), el("span", { textContent: r.title || r.name || r.entry }))));
  return found.length ? found : el("p", { textContent: "Nothing found." });
}

function render() {
  const [id, projectId, tab = "overview"] = (location.hash.slice(1) || "overview").split("/");
  const page = document.getElementById("page");
  applyLook();
  // Animate only when moving to another page, not on every save.
  if (page.dataset.at !== location.hash) {
    page.dataset.at = location.hash;
    page.classList.remove("enter"); void page.offsetWidth; page.classList.add("enter");
    setTimeout(() => countUp(page), 0);
  }
  const titles = Object.fromEntries(MENU.flatMap(([, items]) => items.map((i) => i.split(":"))));
  titles.project = "Overview";
  for (const a of document.querySelectorAll("nav a")) a.classList.toggle("active", a.hash === "#" + id);
  let title = titles[id] || "Overview", body;
  const p = id === "project" && project(Number(projectId));
  if (p) {
    title = p.name;
    body = [el("div", { className: "tabs" }, Object.keys(TABS).filter((name) => name !== "hardware" || p.category === "Hardware").map((name) =>
      button(name === "plan" ? "Future Plan" : name === "files" ? "Files & Resources" : name[0].toUpperCase() + name.slice(1),
        () => { location.hash = `project/${p.id}/${name}`; }, name === tab ? "on" : ""))), (TABS[tab] || TABS.overview)(p)];
  } else if (id in FILTERS) {
    body = [id === "all" && newProject(), projectList(FILTERS[id])];
  } else if (id === "subjects" || id === "skills") body = subjectsPage(id === "skills");
  else if (id in COLLECTIONS) body = collection(id);
  else if (id === "platforms") body = platforms();
  else if (id === "timer") body = timerPage();
  else if (id === "search") { title = "Search"; body = searchPage(decodeURIComponent(projectId || "")); }
  else if (id === "notifications") body = notifications();
  else if (id === "calendar") body = calendar();
  else if (id === "timetable") body = timetable();
  else if (id === "tasks") body = across("tasks", "tasks", [["title", "New task"], ["priority", "Priority", "select", PRIORITY], ["deadline", "Deadline", "date"]]);
  else if (id === "milestones") body = across("milestones", "milestones", [["title", "New milestone"], ["deadline", "Date", "date"]]);
  else if (id === "future") body = across("phases", "plan", [["title", "New phase"], ["goals", "Goals", "area"]],
    (id) => ({ position: Math.max(-1, ...of("phases", id).map((f) => f.position)) + 1 }));
  else body = (PAGES[id] || PAGES.overview)();
  page.replaceChildren(el("div", { className: "page-head" }, icon(ICONS[id] ? id : "all"), el("div", {}, el("h1", { textContent: title }), el("p", { textContent: ABOUT[id] || "" }))), ...[body].flat(Infinity).filter(Boolean));
}

for (const [group, items] of MENU) {
  const sidebar = document.getElementById("sidebar");
  if (group) sidebar.append(el("h2", { textContent: group }));
  for (const item of items) {
    const [id, title] = item.split(":");
    sidebar.append(el("a", { href: "#" + id, title }, icon(id), el("span", { textContent: title })));
  }
}
window.addEventListener("hashchange", () => {
  if (location.hash !== "#settings") preview = null;  // an unsaved preview ends on leaving
  if (data) render();
});
new QWebChannel(qt.webChannelTransport, (channel) => { bridge = channel.objects.bridge;
  call("load").then((loaded) => {
    data = loaded;
    if (!location.hash) history.replaceState(null, "", "#" + data.prefs.start_page);
    render();
  });
});
