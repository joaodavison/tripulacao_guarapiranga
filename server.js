const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA = path.join(ROOT, "data");
fs.mkdirSync(DATA, { recursive: true });

const databasePath = path.join(DATA, "app.db");
try {
  fs.chmodSync(DATA, 0o775);
  if (fs.existsSync(databasePath)) fs.chmodSync(databasePath, 0o664);
} catch (error) {
  console.error(`Não foi possível ajustar as permissões do banco de dados: ${error.message}`);
}

const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    nickname TEXT,
    age INTEGER,
    experience TEXT,
    photo TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS boats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    model TEXT,
    photo TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    classes TEXT NOT NULL,
    notice_url TEXT,
    created_by INTEGER,
    FOREIGN KEY(created_by) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS availability (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    role TEXT,
    presentation TEXT,
    days TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE,
    UNIQUE(user_id, event_id)
  );
  CREATE TABLE IF NOT EXISTS boat_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    boat_id INTEGER NOT NULL,
    confirmed_crew TEXT,
    looking_for_crew INTEGER DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY(boat_id) REFERENCES boats(id) ON DELETE CASCADE,
    UNIQUE(user_id, event_id)
  );
  CREATE TABLE IF NOT EXISTS invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inviter_id INTEGER NOT NULL,
    invitee_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    boat_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    FOREIGN KEY(inviter_id) REFERENCES users(id),
    FOREIGN KEY(invitee_id) REFERENCES users(id),
    FOREIGN KEY(event_id) REFERENCES events(id),
    FOREIGN KEY(boat_id) REFERENCES boats(id)
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    invitation_id INTEGER,
    read INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

try {
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)");
} catch {}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, derived] = stored.split(":");
  if (scheme !== "scrypt") return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(derived, "hex");
  return crypto.timingSafeEqual(actual, expected);
}

function seedDatabase() {
  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count > 0) return;
  const demo = db.prepare(
    "INSERT INTO users (email,password_hash,nickname,age,experience,photo) VALUES (?,?,?,?,?,?)"
  ).run(
    "demo@vela.br",
    hashPassword("demo123"),
    "Comandante Sol",
    34,
    "12 anos em vela oceânica",
    "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=300&h=300&fit=crop"
  );
  db.prepare("INSERT INTO boats (user_id,name,model,photo) VALUES (?,?,?,?)").run(
    demo.lastInsertRowid,
    "Brisa",
    "Hobiecat",
    "https://images.unsplash.com/photo-1530789253388-582c481c54b0?w=500&h=300&fit=crop"
  );
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const addEvent = db.prepare(
    "INSERT INTO events (name,start_date,end_date,classes,notice_url,created_by) VALUES (?,?,?,?,?,?)"
  );
  addEvent.run("Regata das Palmeiras", `${y}-${m}-08`, `${y}-${m}-09`, JSON.stringify(["Hobiecat", "Laser"]), "", demo.lastInsertRowid);
  addEvent.run("Copa Guarapiranga", `${y}-${m}-21`, `${y}-${m}-21`, JSON.stringify(["M.O.", "Star"]), "", demo.lastInsertRowid);
  addEvent.run("Maratona da Represa", `${y}-${m}-27`, `${y}-${m}-29`, JSON.stringify(["Star", "Laser"]), "", demo.lastInsertRowid);

  const users = [
    ["maria@vela.br", "Marina", 29, "6 anos em Laser"],
    ["joao@vela.br", "Joao do vento", 41, "20 anos em Star"],
    ["bia@vela.br", "Bia proa", 25, "4 anos em Hobiecat"]
  ];
  users.forEach((u) => db.prepare(
    "INSERT INTO users (email,password_hash,nickname,age,experience,photo) VALUES (?,?,?,?,?,?)"
  ).run(u[0], hashPassword("vela123"), u[1], u[2], u[3], ""));
}
seedDatabase();

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5_000_000) req.destroy();
    });
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("JSON inválido")); }
    });
  });
}

function getSession(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  return db.prepare(`
    SELECT u.id,u.email,u.nickname,u.age,u.experience,u.photo
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?
  `).get(token) || null;
}

function requireUser(req, res) {
  const user = getSession(req);
  if (!user) {
    sendJson(res, 401, { error: "Faça login para continuar" });
    return null;
  }
  return user;
}

function publicUser(row) {
  if (!row) return null;
  return { id: row.id, email: row.email, nickname: row.nickname || "", age: row.age, experience: row.experience || "", photo: row.photo || "" };
}

function parseJsonField(value, fallback) {
  try { return JSON.parse(value); } catch { return fallback; }
}

const mime = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".ico": "image/x-icon"
};

async function handleApi(req, res, url) {
  const method = req.method;
  if (method === "POST" && url.pathname === "/api/register") {
    const data = await readJson(req);
    if (!data.email || !data.password) return sendJson(res, 400, { error: "Informe email e senha" });
    if (String(data.password).length < 6) return sendJson(res, 400, { error: "A senha deve ter pelo menos 6 caracteres" });
    const existing = db.prepare("SELECT id FROM users WHERE email=?").get(String(data.email).trim().toLowerCase());
    if (existing) return sendJson(res, 409, { error: "Este email já está cadastrado" });
    const result = db.prepare(
      "INSERT INTO users (email,password_hash,nickname,age,experience,photo) VALUES (?,?,?,?,?,?)"
    ).run(String(data.email).trim().toLowerCase(), hashPassword(String(data.password)), data.nickname || "", Number(data.age) || null, data.experience || "", data.photo || "");
    const token = crypto.randomUUID();
    db.prepare("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)").run(token, result.lastInsertRowid, new Date().toISOString());
    return sendJson(res, 201, { token, user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(result.lastInsertRowid)) });
  }

  if (method === "POST" && url.pathname === "/api/login") {
    const data = await readJson(req);
    const row = db.prepare("SELECT * FROM users WHERE email=?").get(String(data.email || "").trim().toLowerCase());
    if (!row || !verifyPassword(String(data.password || ""), row.password_hash)) return sendJson(res, 401, { error: "Email ou senha inválidos" });
    const token = crypto.randomUUID();
    db.prepare("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)").run(token, row.id, new Date().toISOString());
    return sendJson(res, 200, { token, user: publicUser(row) });
  }

  if (method === "POST" && url.pathname === "/api/logout") {
    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) db.prepare("DELETE FROM sessions WHERE token=?").run(auth.slice(7));
    return sendJson(res, 200, { ok: true });
  }

  if (method === "GET" && url.pathname === "/api/session") {
    const user = getSession(req);
    return sendJson(res, 200, { user: user ? publicUser(user) : null });
  }

  if (method === "PUT" && url.pathname === "/api/profile") {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    db.prepare("UPDATE users SET nickname=?,age=?,experience=?,photo=? WHERE id=?").run(
      data.nickname || "", Number(data.age) || null, data.experience || "", data.photo || "", user.id
    );
    return sendJson(res, 200, { user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(user.id)) });
  }

  if (method === "GET" && url.pathname === "/api/events") {
    const month = url.searchParams.get("month");
    let rows;
    if (month) {
      rows = db.prepare("SELECT * FROM events WHERE substr(start_date,1,7)<=? AND substr(end_date,1,7)>=? ORDER BY start_date").all(month, month);
    } else {
      rows = db.prepare("SELECT * FROM events ORDER BY start_date").all();
    }
    return sendJson(res, 200, { events: rows.map((e) => ({ ...e, classes: parseJsonField(e.classes, []) })) });
  }

  if (method === "POST" && url.pathname === "/api/events") {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    if (!data.name || !data.startDate || !data.endDate || !data.classes?.length) return sendJson(res, 400, { error: "Preencha nome, datas e classes" });
    if (data.endDate < data.startDate) return sendJson(res, 400, { error: "A data final não pode ser anterior à inicial" });
    const result = db.prepare(
      "INSERT INTO events (name,start_date,end_date,classes,notice_url,created_by) VALUES (?,?,?,?,?,?)"
    ).run(data.name, data.startDate, data.endDate, JSON.stringify(data.classes), data.noticeUrl || "", user.id);
    const event = db.prepare("SELECT * FROM events WHERE id=?").get(result.lastInsertRowid);
    return sendJson(res, 201, { event: { ...event, classes: parseJsonField(event.classes, []) } });
  }

  if (method === "GET" && url.pathname === "/api/boats") {
    const user = requireUser(req, res);
    if (!user) return;
    const rows = db.prepare("SELECT * FROM boats WHERE user_id=? ORDER BY name").all(user.id);
    return sendJson(res, 200, { boats: rows });
  }

  if (method === "POST" && url.pathname === "/api/boats") {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    if (!data.name) return sendJson(res, 400, { error: "Informe o nome do barco" });
    const result = db.prepare("INSERT INTO boats (user_id,name,model,photo) VALUES (?,?,?,?)").run(user.id, data.name, data.model || "", data.photo || "");
    return sendJson(res, 201, { boat: db.prepare("SELECT * FROM boats WHERE id=?").get(result.lastInsertRowid) });
  }

  if (method === "GET" && url.pathname === "/api/users") {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const rows = q
      ? db.prepare("SELECT id,email,nickname,age,experience,photo FROM users WHERE lower(nickname) LIKE ? OR lower(email) LIKE ? ORDER BY nickname").all(`%${q}%`, `%${q}%`)
      : db.prepare("SELECT id,email,nickname,age,experience,photo FROM users ORDER BY nickname").all();
    return sendJson(res, 200, { users: rows.map(publicUser) });
  }

  const userMatch = url.pathname.match(/^\/api\/users\/(\d+)$/);
  if (method === "GET" && userMatch) {
    const row = db.prepare("SELECT id,email,nickname,age,experience,photo FROM users WHERE id=?").get(Number(userMatch[1]));
    if (!row) return sendJson(res, 404, { error: "Usuário não encontrado" });
    const boats = db.prepare("SELECT id,name,model,photo FROM boats WHERE user_id=?").all(row.id);
    return sendJson(res, 200, { user: publicUser(row), boats });
  }

  if (method === "POST" && url.pathname === "/api/availability") {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    db.prepare(`
      INSERT INTO availability (user_id,event_id,role,presentation,days) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id,event_id) DO UPDATE SET role=excluded.role,presentation=excluded.presentation,days=excluded.days
    `).run(user.id, data.eventId, data.role || "", data.presentation || "", JSON.stringify(data.days || []));
    return sendJson(res, 200, { ok: true });
  }

  if (method === "POST" && url.pathname === "/api/boat-entry") {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    db.prepare(`
      INSERT INTO boat_entries (user_id,event_id,boat_id,confirmed_crew,looking_for_crew) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id,event_id) DO UPDATE SET boat_id=excluded.boat_id,confirmed_crew=excluded.confirmed_crew,looking_for_crew=excluded.looking_for_crew
    `).run(user.id, data.eventId, data.boatId, data.confirmedCrew || "", data.lookingForCrew ? 1 : 0);
    return sendJson(res, 200, { ok: true });
  }

  if (method === "GET" && url.pathname === "/api/notifications") {
    const user = requireUser(req, res);
    if (!user) return;
    const rows = db.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC").all(user.id);
    return sendJson(res, 200, { notifications: rows, unread: rows.filter((n) => !n.read).length });
  }

  if (method === "POST" && url.pathname === "/api/notifications/read") {
    const user = requireUser(req, res);
    if (!user) return;
    db.prepare("UPDATE notifications SET read=1 WHERE user_id=?").run(user.id);
    return sendJson(res, 200, { ok: true });
  }

  if (method === "POST" && url.pathname === "/api/invitations") {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    if (!data.inviteeId || !data.eventId || !data.boatId) return sendJson(res, 400, { error: "Convite incompleto" });
    const existing = db.prepare(
      "SELECT id FROM invitations WHERE inviter_id=? AND invitee_id=? AND event_id=? AND boat_id=? AND status='pending'"
    ).get(user.id, data.inviteeId, data.eventId, data.boatId);
    if (existing) return sendJson(res, 409, { error: "Convite já enviado" });
    const result = db.prepare(
      "INSERT INTO invitations (inviter_id,invitee_id,event_id,boat_id,status,created_at) VALUES (?,?,?,?,?,?)"
    ).run(user.id, data.inviteeId, data.eventId, data.boatId, "pending", new Date().toISOString());
    const event = db.prepare("SELECT name FROM events WHERE id=?").get(data.eventId);
    const boat = db.prepare("SELECT name FROM boats WHERE id=?").get(data.boatId);
    db.prepare(
      "INSERT INTO notifications (user_id,type,title,message,invitation_id,read,created_at) VALUES (?,?,?,?,?,?,?)"
    ).run(data.inviteeId, "invitation", "Novo convite para tripulação", `${user.nickname || user.email} convidou você para ${event?.name || "um evento"} no barco ${boat?.name || ""}`, result.lastInsertRowid, 0, new Date().toISOString());
    return sendJson(res, 201, { invitationId: result.lastInsertRowid });
  }

  const inviteMatch = url.pathname.match(/^\/api\/invitations\/(\d+)\/respond$/);
  if (method === "POST" && inviteMatch) {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readJson(req);
    const invitation = db.prepare("SELECT * FROM invitations WHERE id=?").get(Number(inviteMatch[1]));
    if (!invitation) return sendJson(res, 404, { error: "Convite não encontrado" });
    if (invitation.invitee_id !== user.id) return sendJson(res, 403, { error: "Este convite não pertence a você" });
    if (!["accepted", "declined"].includes(data.status)) return sendJson(res, 400, { error: "Resposta inválida" });
    db.prepare("UPDATE invitations SET status=? WHERE id=?").run(data.status, invitation.id);
    if (data.status === "accepted") {
      const entry = db.prepare("SELECT confirmed_crew FROM boat_entries WHERE user_id=? AND event_id=?").get(invitation.inviter_id, invitation.event_id);
      let crew = entry?.confirmed_crew ? entry.confirmed_crew.split(",").map((v) => v.trim()).filter(Boolean) : [];
      const accepted = db.prepare("SELECT nickname,email FROM users WHERE id=?").get(user.id);
      const name = accepted.nickname || accepted.email;
      if (!crew.includes(name)) crew.push(name);
      if (entry) {
        db.prepare("UPDATE boat_entries SET confirmed_crew=? WHERE user_id=? AND event_id=?").run(crew.join(", "), invitation.inviter_id, invitation.event_id);
      }
    }
    const event = db.prepare("SELECT name FROM events WHERE id=?").get(invitation.event_id);
    db.prepare(
      "INSERT INTO notifications (user_id,type,title,message,invitation_id,read,created_at) VALUES (?,?,?,?,?,?,?)"
    ).run(invitation.inviter_id, "invitation_response", data.status === "accepted" ? "Convite aceito" : "Convite recusado", `${user.nickname || user.email} ${data.status === "accepted" ? "aceitou" : "recusou"} o convite para ${event?.name || "o evento"}`, invitation.id, 0, new Date().toISOString());
    return sendJson(res, 200, { ok: true, status: data.status });
  }

  const eventMatch = url.pathname.match(/^\/api\/events\/(\d+)\/details$/);
  if (method === "GET" && eventMatch) {
    const event = db.prepare("SELECT * FROM events WHERE id=?").get(Number(eventMatch[1]));
    if (!event) return sendJson(res, 404, { error: "Evento não encontrado" });
    const availability = db.prepare(`
      SELECT u.id,u.nickname,u.email,u.photo,a.role,a.presentation,a.days
      FROM availability a JOIN users u ON u.id=a.user_id WHERE a.event_id=?
    `).all(event.id).map((row) => ({ ...row, days: parseJsonField(row.days, []) }));
    const boats = db.prepare(`
      SELECT e.id,e.confirmed_crew,e.looking_for_crew,b.id AS boat_id,b.name AS boat_name,b.model,b.photo,u.id AS owner_id,u.nickname
      FROM boat_entries e JOIN boats b ON b.id=e.boat_id JOIN users u ON u.id=e.user_id WHERE e.event_id=?
    `).all(event.id);
    const user = getSession(req);
    let myAvailability = null;
    let myBoatEntry = null;
    if (user) {
      myAvailability = db.prepare("SELECT * FROM availability WHERE user_id=? AND event_id=?").get(user.id, event.id);
      if (myAvailability) myAvailability.days = parseJsonField(myAvailability.days, []);
      myBoatEntry = db.prepare("SELECT * FROM boat_entries WHERE user_id=? AND event_id=?").get(user.id, event.id);
    }
    return sendJson(res, 200, {
      event: { ...event, classes: parseJsonField(event.classes, []) },
      availability,
      boats,
      myAvailability,
      myBoatEntry
    });
  }

  return sendJson(res, 404, { error: "Rota não encontrada" });
}

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || "localhost";
    const url = new URL(req.url, `http://${host}`);
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/") pathname = "/index.html";
    const file = path.normalize(path.join(PUBLIC, pathname));
    if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) return sendJson(res, 403, { error: "Acesso negado" });
    fs.readFile(file, (err, content) => {
      if (err) return fs.readFile(path.join(PUBLIC, "index.html"), (fallbackErr, fallback) => {
        if (fallbackErr) return sendJson(res, 404, { error: "Página não encontrada" });
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(fallback);
      });
      res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
      res.end(content);
    });
  } catch (error) {
    console.error(error);
    sendJson(res, error.message === "JSON inválido" ? 400 : 500, { error: error.message || "Erro interno" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Tripulação Guarapiranga rodando em http://localhost:${PORT}`);
});
