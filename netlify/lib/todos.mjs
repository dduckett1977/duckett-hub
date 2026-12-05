import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const scryptAsync = promisify(scrypt);

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const GROUPS = ["Construction", "Maintenance & Upgrades"];
export const SEED_GROUPS = {
  "Construction": ["1905 McCulloh St", "1421 McCulloh St", "1423 McCulloh St", "2032 McCulloh St", "1713 Druid Hill Ave", "2120 Bolton St", "1937 Druid Hill Ave", "1923 Druid Hill Ave"],
  "Maintenance & Upgrades": ["1927 Druid Hill Ave", "731 Newington Ave"],
};
const MAX_BODY = 100000, MAX_ITEMS = 3000, MAX_FAILS = 5, LOCK_MS = 5 * 60 * 1000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

export function cleanTodo(raw, prev) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "");
  if (!ID.test(id)) return null;
  const group = String(raw.group == null ? "" : raw.group).trim();
  const property = String(raw.property == null ? "" : raw.property).trim();
  const text = String(raw.text == null ? "" : raw.text).trim();
  const due = String(raw.due == null ? "" : raw.due).trim();
  const who = String(raw.who == null ? "" : raw.who).trim();
  const notes = String(raw.notes == null ? "" : raw.notes).trim();
  if (!GROUPS.includes(group)) return null;
  if (!property || property.length > 120) return null;
  if (!text || text.length > 300) return null;
  if (due && !DATE.test(due)) return null;
  if (who.length > 40) return null;
  if (notes.length > 1500) return null;
  const by = String(raw.by == null ? "" : raw.by).trim();
  if (by && !["Danielle", "Brandon"].includes(by)) return null;
  const done = prev ? !!prev.done : false;
  return { id, group, property, text, due, who, notes, done, doneAt: prev ? prev.doneAt || 0 : 0, created: prev ? prev.created : Date.now(), by, upd: Date.now(), num: prev ? prev.num || 0 : 0 };
}

async function hashPass(pass, saltHex) {
  return Buffer.from(await scryptAsync(pass, Buffer.from(saltHex, "hex"), 32)).toString("hex");
}
async function checkPass(pass, auth) {
  if (!auth || typeof pass !== "string" || !pass) return false;
  const a = Buffer.from(await hashPass(pass, auth.salt), "hex"), b = Buffer.from(auth.hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function seedCopy() { return { "Construction": SEED_GROUPS["Construction"].slice(), "Maintenance & Upgrades": SEED_GROUPS["Maintenance & Upgrades"].slice() }; }
function cleanGroups(g) {
  const out = seedCopy();
  if (g && typeof g === "object") for (const k of GROUPS) if (Array.isArray(g[k])) out[k] = g[k].map(String);
  return out;
}
// Old tasks have no group: they belong to the first group whose property list holds their address.
function groupOf(t, groups) {
  if (GROUPS.includes(t.group)) return t.group;
  for (const g of GROUPS) if (groups[g].some((p) => same(p, t.property))) return g;
  return "";
}

// store: { get(key), set(key, value) }. Uses the same shared passphrase as Permits and Licenses.
export async function handleTodos(req, store, now = Date.now()) {
  const method = req.method.toUpperCase();
  if (method === "GET") {
    const todos = (await store.get("todos")) || [];
    const groups = cleanGroups(await store.get("todoGroups"));
    return json({ todos: Array.isArray(todos) ? todos : [], groups, configured: !!(await store.get("auth")), serverTime: now });
  }
  if (method !== "POST") return json({ error: "method" }, 405);
  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: "too_big" }, 413);
  let body; try { body = JSON.parse(text); } catch { return json({ error: "bad_json" }, 400); }
  const auth = await store.get("auth");
  if (!auth) return json({ error: "not_configured" }, 409);
  const fails = (await store.get("fails")) || { count: 0, until: 0 };
  if (fails.until && now < fails.until) return json({ error: "locked", retryAfterSec: Math.ceil((fails.until - now) / 1000) }, 429);
  if (!(await checkPass(body.passphrase, auth))) {
    const c = (fails.count || 0) + 1;
    await store.set("fails", c >= MAX_FAILS ? { count: 0, until: now + LOCK_MS } : { count: c, until: 0 });
    return json({ error: "bad_passphrase" }, 401);
  }
  if (fails.count || fails.until) await store.set("fails", { count: 0, until: 0 });

  let todos = (await store.get("todos")) || [];
  if (!Array.isArray(todos)) todos = [];
  let groups = cleanGroups(await store.get("todoGroups"));
  const action = body.action;
  // Give every task a permanent number (oldest first), so you can say "do #12".
  let maxNum = todos.reduce((m, t) => Math.max(m, t.num || 0), 0);
  todos.filter((t) => !t.num).sort((a, b) => (a.created || 0) - (b.created || 0)).forEach((t) => { t.num = ++maxNum; });
  const save = async () => { await store.set("todos", todos); await store.set("todoGroups", groups); return json({ ok: true, todos, groups }); };

  if (action === "verify") return json({ ok: true });
  if (action === "save") {
    const i = todos.findIndex((x) => x.id === (body.item && body.item.id));
    const it = cleanTodo(body.item, i > -1 ? todos[i] : null);
    if (!it) return json({ error: "bad_item" }, 400);
    if (i > -1) todos[i] = it; else { if (todos.length >= MAX_ITEMS) return json({ error: "full" }, 400); it.num = maxNum + 1; todos.push(it); }
    return save();
  }
  if (action === "save_many") {
    const list = Array.isArray(body.items) ? body.items : [];
    if (!list.length || list.length > 60) return json({ error: "bad_item" }, 400);
    const staged = [];
    for (const raw of list) {
      const i = todos.findIndex((x) => x.id === (raw && raw.id));
      const it = cleanTodo(raw, i > -1 ? todos[i] : null);
      if (!it) return json({ error: "bad_item" }, 400);
      staged.push({ i, it });
    }
    if (todos.length + staged.length > MAX_ITEMS) return json({ error: "full" }, 400);
    for (const { i, it } of staged) { if (i > -1) todos[i] = it; else { it.num = ++maxNum; todos.push(it); } }
    return save();
  }
  if (action === "toggle") {
    const t = todos.find((x) => x.id === body.id);
    if (!t) return json({ error: "not_found", todos, groups }, 404);
    t.done = !!body.done; t.doneAt = t.done ? now : 0;
    const by = String(body.by || ""); t.by = ["Danielle", "Brandon"].includes(by) ? by : ""; t.upd = now;
    return save();
  }
  if (action === "delete") {
    if (!ID.test(String(body.id || ""))) return json({ error: "bad_id" }, 400);
    todos = todos.filter((x) => x.id !== body.id);
    return save();
  }
  if (action === "add_prop") {
    const g = String(body.group || ""), name = String(body.name || "").trim();
    if (!GROUPS.includes(g) || !name || name.length > 120) return json({ error: "bad_item" }, 400);
    if (!groups[g].some((p) => same(p, name))) { if (groups[g].length >= 200) return json({ error: "full" }, 400); groups[g].push(name); }
    return save();
  }
  if (action === "del_prop") {
    const g = String(body.group || ""), name = String(body.name || "");
    if (!GROUPS.includes(g)) return json({ error: "bad_item" }, 400);
    if (todos.some((t) => groupOf(t, groups) === g && same(t.property, name))) return json({ error: "not_empty" }, 400);
    groups[g] = groups[g].filter((p) => !same(p, name));
    return save();
  }
  if (action === "move_prop") {
    const from = String(body.from || ""), to = String(body.to || ""), name = String(body.name || "");
    if (!GROUPS.includes(from) || !GROUPS.includes(to) || from === to || !name) return json({ error: "bad_item" }, 400);
    const exact = groups[from].find((p) => same(p, name)) || todos.find((t) => groupOf(t, groups) === from && same(t.property, name))?.property;
    if (!exact) return json({ error: "bad_item" }, 400);
    // Tasks keep working: stamp the old group onto untagged tasks first, then switch them over.
    todos.forEach((t) => { if (same(t.property, name) && groupOf(t, groups) === from) t.group = to; });
    groups[from] = groups[from].filter((p) => !same(p, name));
    if (!groups[to].some((p) => same(p, name))) groups[to].push(exact);
    return save();
  }
  if (action === "clear_done") {
    const g = String(body.group || ""), p = String(body.property || "");
    todos = todos.filter((x) => !(x.done && same(x.property, p) && groupOf(x, groups) === g));
    return save();
  }
  return json({ error: "bad_action" }, 400);
}
