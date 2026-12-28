const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const USE_NETLIFY_BLOBS = Boolean(
  process.env.NETLIFY === "true" ||
  process.env.NETLIFY_DEV === "true" ||
  process.env.SITE_ID ||
  process.env.NETLIFY_SITE_ID ||
  process.env.NETLIFY_BLOBS_SITE_ID ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.LAMBDA_TASK_ROOT
);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;
const INVITE_TTL_MS = 1000 * 60 * 60 * 24 * 7;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function inferCategory(name, fallback = "Autre") {
  const text = String(name || "").toLowerCase();
  const rules = [
    ["Frais", ["lait", "yaourt", "fromage", "beurre", "creme", "jambon", "oeuf", "salade", "tomate", "poulet", "viande", "poisson"]],
    ["Boissons", ["eau", "jus", "soda", "cafe", "the", "biere", "vin", "lait d'amande"]],
    ["Surgeles", ["surgele", "glace", "pizza surgelee", "legumes surgeles"]],
    ["Hygiene", ["dentifrice", "savon", "shampoing", "gel douche", "deodorant", "papier toilette"]],
    ["Maison", ["lessive", "essuie-tout", "eponge", "produit vaisselle", "sac poubelle"]],
    ["Bebe", ["couche", "lingette", "biberon", "petit pot"]],
    ["Animal", ["croquette", "patee", "litiere"]]
  ];
  for (const [category, keywords] of rules) {
    if (keywords.some((keyword) => text.includes(keyword))) return category;
  }
  return fallback;
}

let db = null;
let writeQueue = Promise.resolve();
let blobStorePromise = null;
let storageMode = "local";

function emptyDb() {
  return {
    users: [],
    families: [],
    memberships: [],
    invitations: [],
    sessions: [],
    groceryLists: [],
    items: [],
    recurringItems: [],
    trips: [],
    events: []
  };
}

function ensureListShareTokens() {
  let changed = false;
  for (const list of db?.groceryLists || []) {
    if (list.shareToken) continue;
    list.shareToken = token();
    changed = true;
  }
  return changed;
}

async function blobStore() {
  if (!blobStorePromise) {
    blobStorePromise = import("@netlify/blobs").then(({ getStore }) => {
      const options = {};
      const siteID = process.env.NETLIFY_BLOBS_SITE_ID || process.env.NETLIFY_SITE_ID || process.env.SITE_ID;
      const token = process.env.NETLIFY_BLOBS_TOKEN || process.env.NETLIFY_AUTH_TOKEN || process.env.NETLIFY_API_TOKEN;
      if (siteID) options.siteID = siteID;
      if (token) options.token = token;
      return getStore("application-course", options);
    });
  }
  return blobStorePromise;
}

function now() {
  return new Date().toISOString();
}

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}

function token() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), candidate);
}

async function ensureDb() {
  if (db) return db;
  if (USE_NETLIFY_BLOBS) {
    storageMode = "netlify";
    try {
      const store = await blobStore();
      db = await store.get("db.json", { type: "json" });
      if (!db) {
        db = emptyDb();
        await saveDb();
      }
      if (ensureListShareTokens()) await saveDb();
    } catch (error) {
      db = null;
      throw new ApiError(503, "Stockage indisponible.");
    }
    return db;
  }
  storageMode = "local";
  await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  try {
    db = JSON.parse(await fs.readFile(DB_FILE, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    db = emptyDb();
    await saveDb();
  }
  if (ensureListShareTokens()) await saveDb();
  return db;
}

async function saveDb() {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    if (storageMode === "netlify") {
      const store = await blobStore();
      await store.setJSON("db.json", db);
      return;
    }
    const temporary = DB_FILE + "." + crypto.randomUUID();
    await fs.writeFile(temporary, JSON.stringify(db, null, 2), { mode: 0o600, flag: "wx" });
    await fs.rename(temporary, DB_FILE);
  });
  return writeQueue;
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": typeof body === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    ...headers
  });
  res.end(payload);
}

function json(res, status, body) {
  send(res, status, body);
}

function pdfText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[\\()]/g, "\\$&");
}

function sendPdf(res, filename, buffer) {
  res.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Content-Length": buffer.length,
    "Cache-Control": "no-store"
  });
  res.end(buffer);
}

function generateListPdf(list, items, family) {
  const lines = [
    `Liste de courses - ${family?.name || "Famille"}`,
    list.shoppingDate ? `Date: ${new Date(`${list.shoppingDate}T00:00:00`).toLocaleDateString("fr-FR")}` : "Date: non definie",
    "",
    ...items.flatMap((item, index, array) => {
      const previous = array[index - 1];
      const categoryTitle = !previous || previous.category !== item.category ? [``, `${item.category || "Autre"}`] : [];
      const details = [item.quantity, item.unit, item.note].filter(Boolean).join(" - ");
      return [...categoryTitle, `[ ] ${item.name}${details ? ` (${details})` : ""}`];
    })
  ];
  const usableLines = lines.slice(0, 46);
  const text = usableLines.map((line, index) => `BT /F1 ${index < 1 ? 18 : 11} Tf 50 ${792 - 46 - index * 16} Td (${pdfText(line)}) Tj ET`).join("\n");
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${Buffer.byteLength(text, "ascii")} >> stream\n${text}\nendstream endobj`
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${object}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

function parseCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf("=");
        return [decodeURIComponent(part.slice(0, index)), decodeURIComponent(part.slice(index + 1))];
      })
  );
}

function sessionCookie(value, maxAge = SESSION_TTL_MS) {
  return `session=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax;${USE_NETLIFY_BLOBS ? " Secure;" : ""} Max-Age=${Math.floor(maxAge / 1000)}`;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new ApiError(413, "Requête trop volumineuse.");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "Corps JSON invalide.");
  }
}

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email || "", isGuest: Boolean(user.isGuest) };
}

function requireText(value, label, min = 1, max = 120) {
  const text = String(value || "").trim();
  if (text.length < min) throw new ApiError(400, `${label} est obligatoire.`);
  if (text.length > max) throw new ApiError(400, `${label} est trop long.`);
  return text;
}

function normalizeEmail(email) {
  const value = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new ApiError(400, "Email invalide.");
  return value;
}

function getFamilyForUser(userId) {
  const membership = db.memberships.find((entry) => entry.userId === userId);
  if (!membership) return null;
  return db.families.find((family) => family.id === membership.familyId) || null;
}

function getMembership(userId, familyId) {
  return db.memberships.find((entry) => entry.userId === userId && entry.familyId === familyId);
}

function assertFamily(userId) {
  const family = getFamilyForUser(userId);
  if (!family) throw new ApiError(403, "Aucune famille associee a ce compte.");
  family.settings = family.settings || {};
  return family;
}

function familyMembers(familyId) {
  return db.memberships
    .filter((membership) => membership.familyId === familyId)
    .map((membership) => {
      const user = db.users.find((candidate) => candidate.id === membership.userId);
      return { ...publicUser(user), role: membership.role, joinedAt: membership.joinedAt };
    });
}

function normalizedProductName(name) {
  return String(name || "").trim().toLowerCase();
}

function hasRecurringDuplicate(familyId, item) {
  const barcode = String(item.barcode || "").replace(/\D/g, "");
  const name = normalizedProductName(item.name);
  return db.recurringItems.some((recurring) => {
    const recurringBarcode = String(recurring.barcode || "").replace(/\D/g, "");
    return recurring.familyId === familyId && ((barcode && recurringBarcode === barcode) || normalizedProductName(recurring.name) === name);
  });
}

function addRecurringFromItem(familyId, item) {
  if (!item?.name || hasRecurringDuplicate(familyId, item)) return false;
  db.recurringItems.push({
    id: id("rec"),
    familyId,
    name: requireText(item.name, "Le produit recurrent", 1, 100),
    quantity: String(item.quantity || "1").trim(),
    unit: String(item.unit || "").trim(),
    category: inferCategory(item.name, String(item.category || "Autre").trim()),
    price: Math.max(0, Number(item.price || 0)),
    note: String(item.note || "").trim(),
    imageUrl: String(item.imageUrl || "").trim(),
    barcode: String(item.barcode || "").trim(),
    createdAt: now()
  });
  return true;
}

function magicAccessLink(req, accessToken) {
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  return `${proto}://${host}/?access=${encodeURIComponent(accessToken)}`;
}

function activeList(familyId) {
  let list = db.groceryLists.find((entry) => entry.familyId === familyId && entry.status === "active");
  if (!list) {
    list = {
      id: id("list"),
      familyId,
      title: "Liste de courses",
      status: "active",
      shoppingDate: "",
      responsibleUserId: "",
      budget: 0,
      mode: "planning",
      shareToken: token(),
      createdAt: now(),
      updatedAt: now()
    };
    db.groceryLists.push(list);
  }
  list.mode = list.mode || "planning";
  list.shareToken = list.shareToken || token();
  return list;
}

function assertResponsible(user, list) {
  if (!list.responsibleUserId) throw new ApiError(400, "Aucun responsable n'est defini pour cette liste.");
  if (list.responsibleUserId !== user.id) throw new ApiError(403, "Seul le responsable des courses peut faire cette action.");
}

function listPayload(familyId) {
  const list = activeList(familyId);
  const members = familyMembers(familyId);
  const items = db.items
    .filter((item) => item.listId === list.id)
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.createdAt.localeCompare(b.createdAt))
    .map((item) => ({
      ...item,
      addedByName: members.find((member) => member.id === item.addedBy)?.name || "Membre"
    }));
  return { list, items };
}

function dashboard(user) {
  const family = getFamilyForUser(user.id);
  if (!family) return { user: publicUser(user), family: null };
  const membership = getMembership(user.id, family.id);
  const { list, items } = listPayload(family.id);
  const recurringItems = db.recurringItems.filter((item) => item.familyId === family.id);
  const invitations = db.invitations
    .filter((invite) => invite.familyId === family.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const trips = db.trips.filter((trip) => trip.familyId === family.id).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const events = db.events.filter((event) => event.familyId === family.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
  return {
    user: publicUser(user),
    family,
    membership,
    members: familyMembers(family.id),
    list,
    items,
    recurringItems,
    invitations,
    trips,
    events
  };
}

async function getCurrentUser(req) {
  await ensureDb();
  const cookie = parseCookies(req).session;
  if (!cookie) return null;
  const session = db.sessions.find((entry) => entry.token === cookie && new Date(entry.expiresAt) > new Date());
  if (!session) return null;
  return db.users.find((user) => user.id === session.userId) || null;
}

async function createSession(user, res) {
  const session = { id: id("sess"), userId: user.id, token: token(), createdAt: now(), expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() };
  db.sessions.push(session);
  await saveDb();
  res.setHeader("Set-Cookie", sessionCookie(session.token));
}

function addEvent(familyId, userId, type, message) {
  db.events.push({ id: id("evt"), familyId, userId, type, message, createdAt: now() });
}

async function requireUser(req) {
  const user = await getCurrentUser(req);
  if (!user) throw new ApiError(401, "Connexion requise.");
  return user;
}

async function handleApi(req, res, url) {
  const method = req.method;
  const route = url.pathname;

  if (method === "GET" && route === "/api/health") {
    await ensureDb();
    return json(res, 200, { ok: true });
  }

  await ensureDb();

  if (method === "GET" && route.startsWith("/api/list/pdf/")) {
    const shareToken = route.split("/").pop();
    const list = db.groceryLists.find((entry) => entry.shareToken === shareToken);
    if (!list) throw new ApiError(404, "PDF introuvable.");
    const family = db.families.find((entry) => entry.id === list.familyId);
    const items = db.items
      .filter((item) => item.listId === list.id && item.familyId === list.familyId)
      .sort((a, b) => String(a.category || "").localeCompare(String(b.category || "")) || String(a.name || "").localeCompare(String(b.name || "")));
    return sendPdf(res, "liste-courses.pdf", generateListPdf(list, items, family));
  }

  if (method === "GET" && route === "/api/me") {
    const user = await getCurrentUser(req);
    return json(res, 200, user ? dashboard(user) : { user: null });
  }

  if (method === "POST" && route.startsWith("/api/access/")) {
    const accessToken = route.split("/").pop();
    const user = db.users.find((candidate) => candidate.isGuest && candidate.accessToken === accessToken);
    if (!user) throw new ApiError(404, "Lien d'acces invalide.");
    await createSession(user, res);
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/register") {
    const body = await readBody(req);
    const name = requireText(body.name, "Le nom", 2);
    const email = normalizeEmail(body.email);
    const password = requireText(body.password, "Le mot de passe", 8, 200);
    if (db.users.some((user) => user.email === email)) throw new ApiError(409, "Un compte existe deja avec cet email.");
    const user = { id: id("usr"), name, email, passwordHash: hashPassword(password), createdAt: now() };
    db.users.push(user);
    if (body.inviteToken) {
      const invite = db.invitations.find((entry) => entry.token === String(body.inviteToken) && entry.status === "active");
      if (!invite || new Date(invite.expiresAt) < new Date()) throw new ApiError(404, "Invitation invalide ou expiree.");
      db.memberships.push({ id: id("mem"), userId: user.id, familyId: invite.familyId, role: "member", joinedAt: now() });
      invite.status = "accepted";
      invite.acceptedBy = user.id;
      invite.acceptedAt = now();
      addEvent(invite.familyId, user.id, "invite", `${name} a rejoint la famille.`);
    } else {
      const familyName = requireText(body.familyName, "Le nom de la famille", 2);
      const family = { id: id("fam"), name: familyName, createdAt: now(), createdBy: user.id };
      db.families.push(family);
      db.memberships.push({ id: id("mem"), userId: user.id, familyId: family.id, role: "admin", joinedAt: now() });
      activeList(family.id);
      addEvent(family.id, user.id, "family", `${name} a cree la famille ${familyName}.`);
    }
    await saveDb();
    await createSession(user, res);
    return json(res, 201, dashboard(user));
  }

  if (method === "POST" && route === "/api/login") {
    const body = await readBody(req);
    const email = normalizeEmail(body.email);
    const password = requireText(body.password, "Le mot de passe", 1, 200);
    const user = db.users.find((candidate) => candidate.email === email);
    if (!user || user.isGuest || !verifyPassword(password, user.passwordHash)) throw new ApiError(401, "Identifiants invalides.");
    await createSession(user, res);
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/logout") {
    const cookie = parseCookies(req).session;
    db.sessions = db.sessions.filter((session) => session.token !== cookie);
    await saveDb();
    res.setHeader("Set-Cookie", sessionCookie("", 0));
    return json(res, 200, { ok: true });
  }

  if (method === "GET" && route.startsWith("/api/invitations/")) {
    const inviteToken = route.split("/").pop();
    const invite = db.invitations.find((entry) => entry.token === inviteToken && entry.status === "active");
    if (!invite || new Date(invite.expiresAt) < new Date()) throw new ApiError(404, "Invitation invalide ou expiree.");
    const family = db.families.find((entry) => entry.id === invite.familyId);
    return json(res, 200, { token: invite.token, familyName: family?.name, expiresAt: invite.expiresAt });
  }

  if (method === "POST" && route.startsWith("/api/invitations/") && route.endsWith("/accept")) {
    const user = await requireUser(req);
    const inviteToken = route.split("/")[3];
    const invite = db.invitations.find((entry) => entry.token === inviteToken && entry.status === "active");
    if (!invite || new Date(invite.expiresAt) < new Date()) throw new ApiError(404, "Invitation invalide ou expiree.");
    if (getFamilyForUser(user.id)) throw new ApiError(409, "Ce compte appartient deja a une famille.");
    db.memberships.push({ id: id("mem"), userId: user.id, familyId: invite.familyId, role: "member", joinedAt: now() });
    invite.status = "accepted";
    invite.acceptedBy = user.id;
    invite.acceptedAt = now();
    addEvent(invite.familyId, user.id, "invite", `${user.name} a rejoint la famille.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  const user = await requireUser(req);
  const family = assertFamily(user.id);

  if (method === "PATCH" && route === "/api/family") {
    const membership = getMembership(user.id, family.id);
    if (membership?.role !== "admin") throw new ApiError(403, "Seul un administrateur peut modifier la famille.");
    const body = await readBody(req);
    family.name = requireText(body.name || family.name, "Le nom de la famille", 2, 80);
    family.settings = {
      preferredStore: String(body.preferredStore || "").trim().slice(0, 120),
      defaultBudget: Math.max(0, Number(body.defaultBudget || 0)),
      notes: String(body.notes || "").trim().slice(0, 500)
    };
    if (family.settings.defaultBudget && !Number(activeList(family.id).budget || 0)) {
      activeList(family.id).budget = family.settings.defaultBudget;
    }
    addEvent(family.id, user.id, "family", `${user.name} a mis a jour les parametres famille.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/invitations") {
    const invite = {
      id: id("inv"),
      familyId: family.id,
      token: token(),
      status: "active",
      createdBy: user.id,
      createdAt: now(),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS).toISOString()
    };
    db.invitations.push(invite);
    addEvent(family.id, user.id, "invite", `${user.name} a genere un lien d'invitation.`);
    await saveDb();
    return json(res, 201, { invite, app: dashboard(user) });
  }

  if (method === "POST" && route === "/api/members/guest") {
    const membership = getMembership(user.id, family.id);
    if (membership?.role !== "admin") throw new ApiError(403, "Seul un administrateur peut ajouter un acces famille.");
    const body = await readBody(req);
    const name = requireText(body.name, "Le nom", 2, 80);
    const guest = {
      id: id("usr"),
      name,
      email: "",
      passwordHash: "",
      isGuest: true,
      accessToken: token(),
      createdAt: now()
    };
    db.users.push(guest);
    db.memberships.push({ id: id("mem"), userId: guest.id, familyId: family.id, role: "member", joinedAt: now() });
    addEvent(family.id, user.id, "family", `${user.name} a cree un acces pour ${name}.`);
    await saveDb();
    return json(res, 201, { accessLink: magicAccessLink(req, guest.accessToken), guest: publicUser(guest), app: dashboard(user) });
  }

  if (method === "POST" && route.startsWith("/api/members/") && route.endsWith("/access")) {
    const membership = getMembership(user.id, family.id);
    if (membership?.role !== "admin") throw new ApiError(403, "Seul un administrateur peut generer un acces famille.");
    const memberId = route.split("/")[3];
    const targetMembership = getMembership(memberId, family.id);
    const targetUser = db.users.find((candidate) => candidate.id === memberId);
    if (!targetMembership || !targetUser?.isGuest) throw new ApiError(404, "Acces famille introuvable.");
    targetUser.accessToken = token();
    addEvent(family.id, user.id, "family", `${user.name} a regenere un acces pour ${targetUser.name}.`);
    await saveDb();
    return json(res, 200, { accessLink: magicAccessLink(req, targetUser.accessToken), app: dashboard(user) });
  }

  if (method === "DELETE" && route.startsWith("/api/invitations/")) {
    const inviteId = route.split("/").pop();
    const invite = db.invitations.find((entry) => entry.id === inviteId && entry.familyId === family.id);
    if (!invite) throw new ApiError(404, "Invitation introuvable.");
    invite.status = "revoked";
    addEvent(family.id, user.id, "invite", `${user.name} a desactive une invitation.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "DELETE" && route.startsWith("/api/members/")) {
    const membership = getMembership(user.id, family.id);
    if (membership?.role !== "admin") throw new ApiError(403, "Seul un administrateur peut supprimer un membre.");
    const memberId = route.split("/").pop();
    if (memberId === user.id) throw new ApiError(409, "Tu ne peux pas supprimer ton propre compte ici.");
    const targetMembership = getMembership(memberId, family.id);
    if (!targetMembership) throw new ApiError(404, "Membre introuvable.");
    const targetUser = db.users.find((candidate) => candidate.id === memberId);
    db.sessions = db.sessions.filter((session) => session.userId !== memberId);
    db.memberships = db.memberships.filter((entry) => entry.userId !== memberId);
    db.users = db.users.filter((candidate) => candidate.id !== memberId);
    db.invitations = db.invitations.map((invite) =>
      invite.acceptedBy === memberId ? { ...invite, acceptedBy: "", status: invite.status === "accepted" ? "revoked" : invite.status } : invite
    );
    for (const list of db.groceryLists.filter((entry) => entry.responsibleUserId === memberId)) {
      list.responsibleUserId = "";
      list.updatedAt = now();
    }
    addEvent(family.id, user.id, "family", `${user.name} a supprime ${targetUser?.name || "un membre"} de la famille.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "PATCH" && route === "/api/list") {
    const body = await readBody(req);
    const list = activeList(family.id);
    if (list.mode === "shopping") throw new ApiError(409, "La liste est en cours de courses.");
    list.shoppingDate = String(body.shoppingDate || "");
    list.responsibleUserId = String(body.responsibleUserId || "");
    list.budget = Math.max(0, Number(body.budget || 0));
    list.title = requireText(body.title || list.title, "Le titre", 1, 80);
    list.updatedAt = now();
    addEvent(family.id, user.id, "planning", `${user.name} a mis a jour le planning des courses.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/list/start-shopping") {
    const list = activeList(family.id);
    assertResponsible(user, list);
    if (!list.shoppingDate) throw new ApiError(400, "La date des courses doit etre definie.");
    if (list.mode === "shopping") return json(res, 200, dashboard(user));
    list.mode = "shopping";
    list.shoppingStartedAt = now();
    list.updatedAt = now();
    addEvent(family.id, user.id, "shopping", `${user.name} est passe en magasin.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/list/finish-shopping") {
    const list = activeList(family.id);
    assertResponsible(user, list);
    if (list.mode !== "shopping") throw new ApiError(409, "Les courses n'ont pas ete demarrees.");
    const items = db.items.filter((item) => item.listId === list.id);
    const total = items.reduce((sum, item) => sum + Number(item.price || 0), 0);
    const trip = {
      id: id("trip"),
      familyId: family.id,
      title: list.title,
      shoppingDate: list.shoppingDate,
      responsibleUserId: list.responsibleUserId,
      completedBy: user.id,
      completedAt: now(),
      budget: list.budget,
      total,
      items: items.map((item) => ({ ...item }))
    };
    db.trips.push(trip);
    const addedRecurringCount = items.filter((item) => item.scannedDuringShopping).reduce((count, item) => count + Number(addRecurringFromItem(family.id, item)), 0);
    list.status = "archived";
    list.mode = "finished";
    list.shoppingFinishedAt = now();
    const nextList = {
      id: id("list"),
      familyId: family.id,
      title: "Liste de courses",
      status: "active",
      shoppingDate: "",
      responsibleUserId: "",
      budget: list.budget,
      mode: "planning",
      shareToken: token(),
      createdAt: now(),
      updatedAt: now()
    };
    db.groceryLists.push(nextList);
    addEvent(family.id, user.id, "trip", `${user.name} a termine les courses.${addedRecurringCount ? ` ${addedRecurringCount} produit(s) scanne(s) ajoute(s) aux habituels.` : ""}`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/items/scan-shopping") {
    const body = await readBody(req);
    const list = activeList(family.id);
    assertResponsible(user, list);
    if (list.mode !== "shopping") throw new ApiError(409, "Cette action est disponible seulement pendant les courses.");
    const item = {
      id: id("item"),
      listId: list.id,
      familyId: family.id,
      name: requireText(body.name, "Le produit", 1, 100),
      quantity: String(body.quantity || "1").trim(),
      unit: String(body.unit || "").trim(),
      category: inferCategory(body.name, String(body.category || "Autre").trim()),
      priority: String(body.priority || "normal").trim(),
      note: String(body.note || "Ajoute pendant les courses").trim(),
      price: Math.max(0, Number(body.price || 0)),
      imageUrl: String(body.imageUrl || "").trim(),
      barcode: String(body.barcode || "").trim(),
      checked: true,
      scannedDuringShopping: true,
      addedBy: user.id,
      createdAt: now(),
      updatedAt: now()
    };
    db.items.push(item);
    list.updatedAt = now();
    addEvent(family.id, user.id, "item", `${user.name} a scanne et ajoute ${item.name} pendant les courses.`);
    await saveDb();
    return json(res, 201, dashboard(user));
  }

  if (method === "POST" && route === "/api/items") {
    const body = await readBody(req);
    const list = activeList(family.id);
    if (list.mode === "shopping") throw new ApiError(409, "Impossible d'ajouter un produit pendant les courses.");
    const item = {
      id: id("item"),
      listId: list.id,
      familyId: family.id,
      name: requireText(body.name, "Le produit", 1, 100),
      quantity: String(body.quantity || "1").trim(),
      unit: String(body.unit || "").trim(),
      category: inferCategory(body.name, String(body.category || "Autre").trim()),
      priority: String(body.priority || "normal").trim(),
      note: String(body.note || "").trim(),
      price: Math.max(0, Number(body.price || 0)),
      imageUrl: String(body.imageUrl || "").trim(),
      barcode: String(body.barcode || "").trim(),
      checked: false,
      addedBy: user.id,
      createdAt: now(),
      updatedAt: now()
    };
    db.items.push(item);
    list.updatedAt = now();
    addEvent(family.id, user.id, "item", `${user.name} a ajoute ${item.name}.`);
    await saveDb();
    return json(res, 201, dashboard(user));
  }

  if (method === "DELETE" && route === "/api/items") {
    const list = activeList(family.id);
    if (list.mode === "shopping") throw new ApiError(409, "Impossible de vider la liste pendant les courses.");
    const count = db.items.filter((item) => item.listId === list.id && item.familyId === family.id).length;
    db.items = db.items.filter((item) => item.listId !== list.id || item.familyId !== family.id);
    list.updatedAt = now();
    addEvent(family.id, user.id, "item", `${user.name} a vide la liste de courses (${count} produit${count > 1 ? "s" : ""}).`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "PATCH" && route.startsWith("/api/items/")) {
    const body = await readBody(req);
    const list = activeList(family.id);
    const itemId = route.split("/").pop();
    const item = db.items.find((entry) => entry.id === itemId && entry.familyId === family.id);
    if (!item) throw new ApiError(404, "Produit introuvable.");
    if (list.mode === "shopping") {
      assertResponsible(user, list);
      const fields = Object.keys(body);
      if (fields.some((field) => !["checked", "barcode", "scannedDuringShopping"].includes(field))) throw new ApiError(409, "Pendant les courses, seul le cochage est autorise.");
    } else if ("checked" in body) {
      throw new ApiError(409, "Le cochage sera disponible quand le responsable sera en magasin.");
    }
    if ("checked" in body) item.checked = Boolean(body.checked);
    if ("scannedDuringShopping" in body) item.scannedDuringShopping = Boolean(body.scannedDuringShopping);
    if ("barcode" in body && !item.barcode) item.barcode = String(body.barcode || "").trim();
    for (const field of ["name", "quantity", "unit", "category", "priority", "note", "imageUrl", "barcode"]) {
      if (field in body) item[field] = String(body[field] || "").trim();
    }
    if ("price" in body) item.price = Math.max(0, Number(body.price || 0));
    item.updatedAt = now();
    activeList(family.id).updatedAt = now();
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "DELETE" && route.startsWith("/api/items/")) {
    const itemId = route.split("/").pop();
    const item = db.items.find((entry) => entry.id === itemId && entry.familyId === family.id);
    if (!item) throw new ApiError(404, "Produit introuvable.");
    db.items = db.items.filter((entry) => entry.id !== itemId || entry.familyId !== family.id);
    addEvent(family.id, user.id, "item", `${user.name} a supprime ${item.name}.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/recurring") {
    const body = await readBody(req);
    const duplicateCandidate = { name: body.name, barcode: body.barcode };
    if (hasRecurringDuplicate(family.id, duplicateCandidate)) return json(res, 200, dashboard(user));
    const item = {
      id: id("rec"),
      familyId: family.id,
      name: requireText(body.name, "Le produit recurrent", 1, 100),
      quantity: String(body.quantity || "1").trim(),
      unit: String(body.unit || "").trim(),
      category: inferCategory(body.name, String(body.category || "Autre").trim()),
      price: Math.max(0, Number(body.price || 0)),
      note: String(body.note || "").trim(),
      imageUrl: String(body.imageUrl || "").trim(),
      barcode: String(body.barcode || "").trim(),
      createdAt: now()
    };
    db.recurringItems.push(item);
    await saveDb();
    return json(res, 201, dashboard(user));
  }

  if (method === "POST" && route === "/api/recurring/apply") {
    const list = activeList(family.id);
    const existing = new Set(db.items.filter((item) => item.listId === list.id).map((item) => item.name.toLowerCase()));
    for (const recurring of db.recurringItems.filter((item) => item.familyId === family.id)) {
      if (existing.has(recurring.name.toLowerCase())) continue;
      db.items.push({
        id: id("item"),
        listId: list.id,
        familyId: family.id,
        name: recurring.name,
        quantity: recurring.quantity,
        unit: recurring.unit,
        category: recurring.category,
        priority: "normal",
        note: recurring.note || "Habituel",
        price: recurring.price,
        imageUrl: recurring.imageUrl || "",
        barcode: recurring.barcode || "",
        checked: false,
        addedBy: user.id,
        createdAt: now(),
        updatedAt: now()
      });
    }
    addEvent(family.id, user.id, "recurring", `${user.name} a ajoute les produits habituels.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "DELETE" && route.startsWith("/api/recurring/")) {
    const recurringId = route.split("/").pop();
    db.recurringItems = db.recurringItems.filter((item) => item.id !== recurringId || item.familyId !== family.id);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route === "/api/trips/complete") {
    const list = activeList(family.id);
    if (list.mode === "shopping") throw new ApiError(409, "Utilise le bouton Finir les courses.");
    const items = db.items.filter((item) => item.listId === list.id);
    const total = items.reduce((sum, item) => sum + Number(item.price || 0), 0);
    const trip = {
      id: id("trip"),
      familyId: family.id,
      title: list.title,
      shoppingDate: list.shoppingDate,
      responsibleUserId: list.responsibleUserId,
      completedBy: user.id,
      completedAt: now(),
      budget: list.budget,
      total,
      items: items.map((item) => ({ ...item }))
    };
    db.trips.push(trip);
    list.status = "archived";
    const nextList = {
      id: id("list"),
      familyId: family.id,
      title: "Liste de courses",
      status: "active",
      shoppingDate: "",
      responsibleUserId: "",
      budget: list.budget,
      mode: "planning",
      shareToken: token(),
      createdAt: now(),
      updatedAt: now()
    };
    db.groceryLists.push(nextList);
    addEvent(family.id, user.id, "trip", `${user.name} a archive une liste de courses.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  if (method === "POST" && route.startsWith("/api/trips/") && route.endsWith("/duplicate")) {
    const tripId = route.split("/")[3];
    const trip = db.trips.find((entry) => entry.id === tripId && entry.familyId === family.id);
    if (!trip) throw new ApiError(404, "Historique introuvable.");
    const list = activeList(family.id);
    const existing = new Set(db.items.filter((item) => item.listId === list.id).map((item) => item.name.toLowerCase()));
    for (const oldItem of trip.items) {
      if (existing.has(oldItem.name.toLowerCase())) continue;
      db.items.push({
        ...oldItem,
        id: id("item"),
        listId: list.id,
        familyId: family.id,
        checked: false,
        addedBy: user.id,
        createdAt: now(),
        updatedAt: now()
      });
    }
    addEvent(family.id, user.id, "trip", `${user.name} a recopie une ancienne liste.`);
    await saveDb();
    return json(res, 200, dashboard(user));
  }

  throw new ApiError(404, "Route introuvable.");
}

async function serveStatic(req, res, url) {
  let filePath = url.pathname === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, decodeURIComponent(url.pathname));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, "Acces refuse.");
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, "index.html");
    const ext = path.extname(filePath);
    const content = await fs.readFile(filePath);
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  } catch {
    const content = await fs.readFile(path.join(PUBLIC_DIR, "index.html"));
    res.writeHead(200, { "Content-Type": MIME_TYPES[".html"] });
    res.end(content);
  }
}

async function handleRequest(req, res) {
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store");
      return await handleApi(req, res, url);
    }
    return await serveStatic(req, res, url);
  } catch (error) {
    if (error instanceof ApiError) return json(res, error.status, { error: error.message });
    console.error("Request failed");
    return json(res, 500, { error: "Erreur serveur." });
  }
}

function netlifyPath(event) {
  let route = event.path || "/api/me";
  if (route.startsWith("/.netlify/functions/api/")) route = `/api/${route.slice("/.netlify/functions/api/".length)}`;
  if (route === "/.netlify/functions/api") route = "/api";
  if (!route.startsWith("/api/") && route !== "/api") route = `/api${route.startsWith("/") ? route : `/${route}`}`;
  const query = event.rawQuery ? `?${event.rawQuery}` : "";
  return `${route}${query}`;
}

async function netlifyHandler(event) {
  const bodyBuffer = event.body
    ? Buffer.from(event.body, event.isBase64Encoded ? "base64" : "utf8")
    : Buffer.alloc(0);
  const headers = { ...(event.headers || {}), host: event.headers?.host || "localhost" };
  const req = {
    method: event.httpMethod,
    url: netlifyPath(event),
    headers,
    async *[Symbol.asyncIterator]() {
      if (bodyBuffer.length) yield bodyBuffer;
    }
  };
  let statusCode = 200;
  const responseHeaders = {};
  let responseBody = "";
  const res = {
    setHeader(name, value) {
      responseHeaders[name] = value;
    },
    writeHead(status, nextHeaders = {}) {
      statusCode = status;
      Object.assign(responseHeaders, nextHeaders);
    },
    end(payload = "") {
      responseBody = String(payload);
    }
  };
  await handleRequest(req, res);
  return { statusCode, headers: responseHeaders, body: responseBody };
}

if (require.main === module) {
  const server = http.createServer(handleRequest);
  ensureDb().then(() => {
    server.listen(PORT, "127.0.0.1", () => {
      console.log(`Application prete sur http://localhost:${PORT}`);
    });
  });
}

module.exports = { handleRequest, netlifyHandler };
