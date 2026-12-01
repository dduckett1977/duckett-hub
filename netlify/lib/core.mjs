import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { MIGRATIONS, applyMigration } from "./migrations.mjs";
const scryptAsync = promisify(scrypt);

const KINDS = ["Rental License", "Property Registration", "Permit"];
const LIMITS = { kind: 40, status: 60, address: 200, number: 120, entity: 200, ptype: 60, issued: 10, expires: 10, link: 500, notes: 4000 };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_BODY = 200000;
const MAX_FAILS = 5, LOCK_MS = 5 * 60 * 1000;

export const SEED = [
  {id:"permit-BRCM-26-006886",kind:"Permit",status:"Issued",address:"1421 McCulloh St",number:"BRCM-26-006886",entity:"Druid Hill 3 LLC",ptype:"Building",issued:"2026-04-23",expires:"2027-04-28",link:"",notes:"Applicant Thomas Anderson. Prime contractor: owner. Work cost $10,000. Interior framing, drywall, trim, subfloor, insulation, and interior doors, plus front and rear facade work (masonry cleaning and repointing, new windows, railings, cornice repair, rear siding). Related permits: B-EXT-26-05486 (permit extension) and BRCM-26-021940 (one and two family combo permit). Block/Lot 0378 021. Fees $506, balance $0. Required inspections for alterations: framing, insulation, final."},
  {id:"permit-BRCM-26-019198",kind:"Permit",status:"Issued",address:"1421 McCulloh St",number:"BRCM-26-019198",entity:"Druid Hill 3 LLC",ptype:"Electrical and Plumbing",issued:"2026-09-19",expires:"2027-03-18",link:"",notes:"Applicant Stanley Harris. Plumbing contractor Darnell Winkey, license 6999. Electrical contractor William Thigpen, license M4789. Work cost $8,500. Two 200 amp services, 48 circuits, 75 fixtures and devices, 36 plumbing fixtures replaced, water and waste reconstruct, 3 electric hot water heaters. Block/Lot 0378 021. Fees $722, balance $0. Electrical and plumbing permits require rough in and final inspections."},
  {id:"permit-BRCM-26-019237",kind:"Permit",status:"Issued",address:"1937 Druid Hill Ave",number:"BRCM-26-019237",entity:"Druid Hill 3 LLC",ptype:"Building",issued:"2026-10-21",expires:"2027-04-19",link:"",notes:"Applicant Stanley Harris. Maryland Home Improvement Contractor: Danielle Duckett, license 170398. Work cost $15,000. Amendment of an original permit to add scope: category III demolition (removal and replacement of more than 1/3 of the structural components), removal of a portion of the exterior back wall, 3rd floor addition, and a 3 level deck with staircase. 964 sq ft. Block/Lot 0322 026. Fees $381, balance $0."},
  {id:"permit-BRCM-26-019238",kind:"Permit",status:"Issued",address:"1905 McCulloh St",number:"BRCM-26-019238",entity:"Druid Hill 5 LLC",ptype:"Building",issued:"2026-10-22",expires:"2027-04-20",link:"",notes:"Applicant Stanley Harris. Maryland Home Improvement Contractor: Danielle Duckett, license 170398. Work cost $15,000. Interior and exterior alterations: new partition walls, drywall, trim, interior doors, finishes, and a 3 level deck with staircase. 960 sq ft. Block/Lot 0323 031. Fees $380, balance $0. Required inspections: framing, insulation, final."},
  {id:"permit-BRCM-26-019239",kind:"Permit",status:"Issued",address:"1923 Druid Hill Ave",number:"BRCM-26-019239",entity:"Druid Hill 8 LLC",ptype:"Building",issued:"2026-10-21",expires:"2027-04-19",link:"",notes:"Applicant Stanley Harris. Maryland Home Improvement Contractor: Danielle Duckett, license 170398. Work cost $15,000. Interior category I demolition, new partition walls, drywall, trim, interior doors, finishes, removal of a portion of an exterior wall, and a 3 level deck with staircase at the rear addition. 950 sq ft. Block/Lot 0322 033. A $1,000 Work Without Permit Penalty is included in the fees. Fees $1,377, balance $0."},
  {id:"permit-BRCM-26-019563",kind:"Permit",status:"Issued",address:"1423 McCulloh St",number:"BRCM-26-019563",entity:"Albert Di Vittorio (as listed on permit)",ptype:"Demolition",issued:"2026-09-29",expires:"2027-03-28",link:"",notes:"Applicant Brandon Duckett. Prime contractor: owner. Cat 1 interior demo, removing trash and interior walls, 3,120 sq ft. Work cost $5,000. Block/Lot 0378 020. Fees $91, balance $0."},
  {id:"permit-BRCM-26-021634",kind:"Permit",status:"Issued",address:"1423 McCulloh St",number:"BRCM-26-021634",entity:"Druid Hill 11, LLC",ptype:"Electrical",issued:"2026-10-23",expires:"2027-04-21",link:"",notes:"Electrical contractor William Thigpen, license M4789. Replace 37 circuits, two 200 amp services, 75 fixtures and devices. Work cost $6,500. Block/Lot 0378 020. Fees $358, balance $0. Rough in and final inspections required."},
  {id:"seed_license_1927",kind:"Rental License",status:"Active",address:"1927 Druid Hill Ave",number:"183386",entity:"Charm Acquisitions, LLC",ptype:"",issued:"2026-02-17",expires:"2028-02-17",link:"",notes:"Block/Lot 0322 031. 2 dwelling units, 0 rooming units, 0 other units. Inspection date December 4, 2025. Linked to registration number R183386."},
  {id:"seed_registration_1927",kind:"Property Registration",status:"Active",address:"1927 Druid Hill Ave",number:"R183386",entity:"Charm Acquisitions, LLC",ptype:"",issued:"2026-02-17",expires:"2026-12-31",link:"",notes:"Confirmation letter dated February 17, 2026. Applicant: Danielle Duckett. The letter itself shows no expiration date. Per Danielle, all Baltimore property registrations expire 12/31 of the year registered, so this one is set to Dec 31, 2026. DHCD must be notified in writing through the online account message board within 10 days of any change to the registration."}
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

export function cleanItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "");
  if (!ID.test(id)) return null;
  const out = { id };
  for (const [k, max] of Object.entries(LIMITS)) {
    const v = raw[k] == null ? "" : String(raw[k]).trim();
    if (v.length > max) return null;
    out[k] = v;
  }
  if (!KINDS.includes(out.kind)) return null;
  if (!out.address) return null;
  if (out.issued && !DATE.test(out.issued)) return null;
  if (out.expires && !DATE.test(out.expires)) return null;
  if (out.link && !/^https:\/\//i.test(out.link)) return null;
  if (out.kind !== "Permit") out.ptype = "";
  return out;
}

async function hashPass(pass, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : randomBytes(16);
  const key = await scryptAsync(pass, salt, 32);
  return { salt: salt.toString("hex"), hash: Buffer.from(key).toString("hex") };
}
async function checkPass(pass, auth) {
  if (!auth || typeof pass !== "string" || !pass) return false;
  const { hash } = await hashPass(pass, auth.salt);
  const a = Buffer.from(hash, "hex"), b = Buffer.from(auth.hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// Loads the list, seeds it if empty, and applies any one time updates that have not run yet.
async function loadItems(store) {
  let items = await store.get("items");
  let changed = false;
  if (!Array.isArray(items)) { items = SEED.map((x) => ({ ...x })); changed = true; }
  const done = (await store.get("migrations")) || [];
  for (const m of MIGRATIONS) {
    if (done.includes(m.key)) continue;
    applyMigration(items, m);
    done.push(m.key);
    changed = true;
  }
  if (changed) { await store.set("items", items); await store.set("migrations", done); }
  return items;
}

// store: { get(key) -> value|null, set(key, value) }
export async function handle(req, store, now = Date.now()) {
  const method = req.method.toUpperCase();
  if (method === "GET") {
    const items = await loadItems(store);
    const auth = await store.get("auth");
    return json({ items, configured: !!auth, serverTime: now });
  }
  if (method !== "POST") return json({ error: "method" }, 405);

  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: "too_big" }, 413);
  let body; try { body = JSON.parse(text); } catch { return json({ error: "bad_json" }, 400); }
  const action = body && body.action;
  const auth = await store.get("auth");

  if (action === "setup") {
    if (auth) return json({ error: "already_configured" }, 409);
    const p = String(body.passphrase || "");
    if (p.length < 6 || p.length > 200) return json({ error: "weak_passphrase" }, 400);
    await store.set("auth", await hashPass(p));
    const items = await loadItems(store);
    return json({ ok: true, items });
  }

  if (!auth) return json({ error: "not_configured" }, 409);
  const fails = (await store.get("fails")) || { count: 0, until: 0 };
  if (fails.until && now < fails.until) return json({ error: "locked", retryAfterSec: Math.ceil((fails.until - now) / 1000) }, 429);
  if (!(await checkPass(body.passphrase, auth))) {
    const c = (fails.count || 0) + 1;
    await store.set("fails", c >= MAX_FAILS ? { count: 0, until: now + LOCK_MS } : { count: c, until: 0 });
    return json({ error: "bad_passphrase" }, 401);
  }
  if (fails.count || fails.until) await store.set("fails", { count: 0, until: 0 });

  if (action === "verify") return json({ ok: true });

  let items = await loadItems(store);

  if (action === "save") {
    const it = cleanItem(body.item);
    if (!it) return json({ error: "bad_item" }, 400);
    const i = items.findIndex((x) => x.id === it.id);
    if (i > -1) items[i] = it; else items.push(it);
    await store.set("items", items);
    return json({ ok: true, items });
  }
  if (action === "delete") {
    const id = String(body.id || "");
    if (!ID.test(id)) return json({ error: "bad_id" }, 400);
    items = items.filter((x) => x.id !== id);
    await store.set("items", items);
    return json({ ok: true, items });
  }
  if (action === "change") {
    const p = String(body.newPassphrase || "");
    if (p.length < 6 || p.length > 200) return json({ error: "weak_passphrase" }, 400);
    await store.set("auth", await hashPass(p));
    return json({ ok: true });
  }
  return json({ error: "bad_action" }, 400);
}
