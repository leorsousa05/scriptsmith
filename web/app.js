const token = new URLSearchParams(location.search).get("token") ?? "";
const $ = (id) => document.getElementById(id);
let scripts = [];
let selected = null;

const keyOf = (script) => `${script.scope}/${script.name}`;

async function call(path, method = "GET", body) {
  const response = await fetch(path, { method, headers: { "X-Token": token }, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json()).error);
  return response.status === 204 ? null : response.json();
}

const say = (message, isError = false) => {
  $("status").textContent = message;
  $("status").className = isError ? "error" : "";
};

const runs = (count) => (count === 1 ? "1 run" : `${count} runs`);

// Script data goes into textContent only: names, descriptions and code are untrusted.
const element = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });

function renderList() {
  const query = $("search").value.trim().toLowerCase();
  const shown = scripts.filter((s) => `${s.name} ${s.description}`.toLowerCase().includes(query));
  $("list").replaceChildren();
  for (const [scope, title] of [["project", "This project"], ["global", "All projects"]]) {
    const group = shown.filter((s) => s.scope === scope);
    if (!group.length) continue;
    const items = document.createElement("ul");
    for (const script of group) {
      const button = element("button", "");
      button.type = "button";
      button.setAttribute("aria-current", String(keyOf(script) === selected));
      button.append(
        element("span", script.name, "name"),
        element("span", runs(script.count), "count"),
        element("span", script.description || "No description", "summary"),
      );
      button.onclick = () => select(keyOf(script)).catch((error) => say(error.message, true));
      const item = document.createElement("li");
      item.append(button);
      items.append(item);
    }
    $("list").append(element("h2", title), items);
  }
  if (!shown.length) {
    $("list").append(element("p", scripts.length ? "No script matches that search." : "No scripts yet. Claude saves one after it repeats a task."));
  }
}

async function select(key) {
  const script = scripts.find((s) => keyOf(s) === key);
  selected = script ? key : null;
  renderList();
  $("detail").hidden = !script;
  if (!script) return;
  const { code } = await call(`/api/scripts/${key}`);
  if (selected !== key) return;
  $("name").textContent = script.name;
  $("meta").textContent = script.lastRun
    ? `${runs(script.count)}, last on ${new Date(script.lastRun).toLocaleString()}`
    : "Not run yet";
  $("description").value = script.description;
  $("path").textContent = script.path;
  $("promote").hidden = script.scope !== "project";
  $("code").textContent = code;
}

async function load(key = selected) {
  scripts = await call("/api/scripts");
  await select(key);
}

async function act(work, message) {
  try {
    const next = await work();
    await load(next);
    say(message);
  } catch (error) {
    say(error.message, true);
  }
}

$("search").oninput = renderList;

$("edit").onsubmit = (event) => {
  event.preventDefault();
  const key = selected;
  act(async () => {
    await call(`/api/scripts/${key}`, "PATCH", { description: $("description").value });
    return key;
  }, "Description saved");
};

$("promote").onclick = () => {
  const key = selected;
  act(async () => {
    await call(`/api/scripts/${key}/promote`, "POST");
    return key.replace("project/", "global/");
  }, "Moved to global");
};

$("delete").onclick = () => {
  const key = selected;
  if (!confirm(`Delete ${key.split("/")[1]}? The file is removed from disk.`)) return;
  act(async () => {
    await call(`/api/scripts/${key}`, "DELETE");
    return null;
  }, "Script deleted");
};

load().catch((error) => say(`Could not load scripts: ${error.message}. Open the link printed by "scriptsmith ui".`, true));
