const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");
require("dotenv").config();

const app = express();
const db = new Database("data.sqlite");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS requests (
  token TEXT PRIMARY KEY, label TEXT NOT NULL, created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL, accuracy REAL,
  captured_at TEXT NOT NULL, consent_text TEXT NOT NULL
);
`);

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!ADMIN_PASSWORD || !SESSION_SECRET) {
  console.error("Configure ADMIN_PASSWORD e SESSION_SECRET no arquivo .env");
  process.exit(1);
}

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "10kb" }));
app.use(session({
  name: "geo.sid", secret: SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 2 * 60 * 60 * 1000 }
}));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 30 }));
app.use(express.static(path.join(__dirname, "public")));

const adminOnly = (req, res, next) => req.session.admin ? next() : res.status(401).json({ error: "Faça login." });
const tokenHash = s => crypto.createHash("sha256").update(s).digest("hex");

app.post("/api/login", rateLimit({ windowMs: 15 * 60_000, limit: 8 }), async (req, res) => {
  const pass = String(req.body.password || "");
  const ok = await bcrypt.compare(pass, await bcrypt.hash(ADMIN_PASSWORD, 10));
  if (!ok) return res.status(401).json({ error: "Senha incorreta." });
  req.session.admin = true;
  res.json({ ok: true });
});
app.post("/api/logout", adminOnly, (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.post("/api/requests", adminOnly, (req, res) => {
  const label = String(req.body.label || "Compartilhamento").trim().slice(0, 80);
  if (!label) return res.status(400).json({ error: "Informe uma identificação." });
  const token = crypto.randomBytes(24).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  db.prepare("INSERT INTO requests(token,label,created_at,expires_at) VALUES(?,?,?,?)")
    .run(tokenHash(token), label, now.toISOString(), expires.toISOString());
  res.json({ url: `${process.env.BASE_URL || ""}/share.html?t=${token}`, expiresAt: expires.toISOString() });
});

app.get("/api/requests/:token", (req, res) => {
  const row = db.prepare("SELECT label,expires_at,used FROM requests WHERE token=?").get(tokenHash(req.params.token));
  if (!row || row.used || new Date(row.expires_at) < new Date()) return res.status(404).json({ error: "Link inválido, expirado ou já utilizado." });
  res.json({ label: row.label });
});

app.post("/api/location", (req, res) => {
  const { token, lat, lon, accuracy, consent } = req.body;
  if (typeof token !== "string" || consent !== true ||
      !Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lon) || lon < -180 || lon > 180 ||
      (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0))) {
    return res.status(400).json({ error: "Dados inválidos ou consentimento ausente." });
  }
  const key = tokenHash(token);
  const row = db.prepare("SELECT label,expires_at,used FROM requests WHERE token=?").get(key);
  if (!row || row.used || new Date(row.expires_at) < new Date()) return res.status(404).json({ error: "Link inválido, expirado ou já utilizado." });
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare("INSERT INTO locations(label,lat,lon,accuracy,captured_at,consent_text) VALUES(?,?,?,?,?,?)")
      .run(row.label, lat, lon, accuracy ?? null, now, "A pessoa autorizou o compartilhamento da localização nesta página.");
    db.prepare("UPDATE requests SET used=1 WHERE token=?").run(key);
  });
  tx();
  res.json({ ok: true });
});

app.get("/api/locations", adminOnly, (req, res) => {
  res.json(db.prepare("SELECT id,label,lat,lon,accuracy,captured_at FROM locations ORDER BY id DESC LIMIT 200").all());
});
app.delete("/api/locations/:id", adminOnly, (req, res) => {
  db.prepare("DELETE FROM locations WHERE id=?").run(Number(req.params.id));
  res.json({ ok: true });
});

app.listen(process.env.PORT || 3000, () => console.log(`Servidor ativo na porta ${process.env.PORT || 3000}`));
