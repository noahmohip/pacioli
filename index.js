import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { openDb } from "./db.js";
import { signToken, requireAuth, requireRole } from "./auth.js";
import { explainMistake } from "./openai_explain.js";

dotenv.config();

const PORT = Number(process.env.PORT || 3001);
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || "*";

const db = openDb(process.env.DB_PATH || "./pacioli.db");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(cors({ origin: PUBLIC_ORIGIN === "*" ? true : PUBLIC_ORIGIN }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

function ensureProfile(uid) {
  const row = db.prepare("SELECT user_id FROM profiles WHERE user_id=?").get(uid);
  if (!row) db.prepare("INSERT INTO profiles(user_id, xp, level) VALUES(?,0,1)").run(uid);
}
function levelFromXp(xp) { return Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1); }
function awardXp(uid, delta) {
  ensureProfile(uid);
  const p = db.prepare("SELECT xp FROM profiles WHERE user_id=?").get(uid);
  const xp = (p?.xp || 0) + delta;
  const level = levelFromXp(xp);
  db.prepare("UPDATE profiles SET xp=?, level=? WHERE user_id=?").run(xp, level, uid);
  return { xp, level };
}

/* Auth */
app.post("/api/auth/register", (req, res) => {
  const { email, password, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "missing_fields" });
  const pass_hash = bcrypt.hashSync(String(password), 10);
  try {
    const info = db.prepare("INSERT INTO users(email, pass_hash, role, created_at) VALUES(?,?,?,?)")
      .run(String(email).toLowerCase(), pass_hash, role === "teacher" ? "teacher" : "student", Date.now());
    ensureProfile(info.lastInsertRowid);
    const user = db.prepare("SELECT id,email,role FROM users WHERE id=?").get(info.lastInsertRowid);
    const token = signToken(user, JWT_SECRET);
    res.json({ token, user });
  } catch {
    res.status(409).json({ error: "email_taken" });
  }
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare("SELECT id,email,role,pass_hash FROM users WHERE email=?").get(String(email).toLowerCase());
  if (!user) return res.status(401).json({ error: "bad_login" });
  if (!bcrypt.compareSync(String(password), user.pass_hash)) return res.status(401).json({ error: "bad_login" });
  ensureProfile(user.id);
  const token = signToken(user, JWT_SECRET);
  res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
});

app.get("/api/me", requireAuth(JWT_SECRET), (req, res) => {
  const u = db.prepare("SELECT id,email,role FROM users WHERE id=?").get(req.user.uid);
  const p = db.prepare("SELECT xp,level,display_name FROM profiles WHERE user_id=?").get(req.user.uid);
  res.json({ user: u, profile: p });
});

/* Tests */
app.post("/api/tests/submit", requireAuth(JWT_SECRET), (req, res) => {
  const { chapter, score, total, percent, detail } = req.body || {};
  if (!chapter || total == null || score == null) return res.status(400).json({ error: "missing_fields" });
  db.prepare("INSERT INTO test_attempts(user_id, chapter, score, total, percent, detail_json, created_at) VALUES(?,?,?,?,?,?,?)")
    .run(req.user.uid, Number(chapter), Number(score), Number(total), Number(percent || 0), JSON.stringify(detail || {}), Date.now());
  const bonus = (Number(percent || 0) >= 80) ? 50 : 0;
  const prof = awardXp(req.user.uid, Number(score) * 2 + bonus);
  res.json({ ok: true, profile: prof });
});

app.get("/api/tests/history", requireAuth(JWT_SECRET), (req, res) => {
  const rows = db.prepare("SELECT chapter, score, total, percent, created_at FROM test_attempts WHERE user_id=? ORDER BY created_at DESC LIMIT 50")
    .all(req.user.uid);
  res.json({ history: rows });
});

/* Study + mastery */
app.post("/api/study/event", requireAuth(JWT_SECRET), (req, res) => {
  const { chapter, topic, item_id, correct, mode } = req.body || {};
  if (!chapter || !topic || !item_id) return res.status(400).json({ error: "missing_fields" });
  db.prepare("INSERT INTO study_events(user_id, chapter, topic, item_id, correct, mode, created_at) VALUES(?,?,?,?,?,?,?)")
    .run(req.user.uid, Number(chapter), String(topic), String(item_id), correct ? 1 : 0, String(mode || "adaptive"), Date.now());
  const prof = awardXp(req.user.uid, correct ? 6 : 2);
  res.json({ ok: true, profile: prof });
});

app.get("/api/study/stats", requireAuth(JWT_SECRET), (req, res) => {
  const byTopic = db.prepare(`
    SELECT chapter, topic, SUM(correct) as c, COUNT(*) as t
    FROM study_events
    WHERE user_id=?
    GROUP BY chapter, topic
  `).all(req.user.uid);

  const totals = db.prepare("SELECT SUM(correct) as c, COUNT(*) as t FROM study_events WHERE user_id=?").get(req.user.uid);

  res.json({ totals, byTopic });
});

/* Spaced repetition */
function nowMs() { return Date.now(); }
function ensureCard(uid, chapter, topic, item_id) {
  const row = db.prepare("SELECT * FROM cards WHERE user_id=? AND item_id=?").get(uid, item_id);
  if (row) return row;
  db.prepare("INSERT INTO cards(user_id, chapter, topic, item_id, ease, interval_days, reps, due_at) VALUES(?,?,?,?,2.5,0,0,?)")
    .run(uid, Number(chapter), String(topic), String(item_id), nowMs());
  return db.prepare("SELECT * FROM cards WHERE user_id=? AND item_id=?").get(uid, item_id);
}

app.get("/api/study/next", requireAuth(JWT_SECRET), (req, res) => {
  const chapter = Number(req.query.chapter || 0);
  const topic = String(req.query.topic || "");
  const params = [req.user.uid, nowMs()];
  let where = "user_id=? AND due_at<=?";
  if (chapter) { where += " AND chapter=?"; params.push(chapter); }
  if (topic && topic !== "all") { where += " AND topic=?"; params.push(topic); }
  const card = db.prepare(`SELECT chapter, topic, item_id, ease, interval_days, reps, due_at FROM cards WHERE ${where} ORDER BY due_at ASC LIMIT 1`)
    .get(...params);
  res.json({ card: card || null });
});

app.post("/api/study/review", requireAuth(JWT_SECRET), (req, res) => {
  const { chapter, topic, item_id, grade } = req.body || {};
  if (!item_id || grade == null) return res.status(400).json({ error: "missing_fields" });
  const g = Math.max(0, Math.min(5, Number(grade)));
  let card = ensureCard(req.user.uid, chapter || 0, topic || "all", item_id);

  let ease = card.ease;
  let interval = card.interval_days;
  let reps = card.reps;

  if (g < 3) {
    reps = 0;
    interval = 0.15;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 3;
    else interval = interval * ease;
    reps += 1;
    ease = Math.max(1.3, ease + (0.1 - (5 - g) * (0.08 + (5 - g) * 0.02)));
  }
  const due = nowMs() + Math.round(interval * 86400000);
  db.prepare("UPDATE cards SET ease=?, interval_days=?, reps=?, due_at=?, last_grade=? WHERE user_id=? AND item_id=?")
    .run(ease, interval, reps, due, g, req.user.uid, item_id);

  res.json({ ok: true, card: { item_id, ease, interval_days: interval, reps, due_at: due } });
});

/* AI explain */
app.post("/api/explain", requireAuth(JWT_SECRET), async (req, res) => {
  const { question, yourAnswer, correctAnswer, topic, chapter } = req.body || {};
  if (!question || !correctAnswer) return res.status(400).json({ error: "missing_fields" });
  try {
    const out = await explainMistake({ question, yourAnswer, correctAnswer, topic, chapter });
    const prof = awardXp(req.user.uid, 8);
    res.json({ ok: true, ...out, profile: prof });
  } catch {
    res.status(500).json({ error: "explain_failed" });
  }
});

/* Teacher mode */
function makeJoinCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i=0;i<6;i++) s += alphabet[Math.floor(Math.random()*alphabet.length)];
  return s;
}

app.post("/api/teacher/classes", requireAuth(JWT_SECRET), requireRole("teacher"), (req, res) => {
  const { name } = req.body || {};
  if (!name) return res.status(400).json({ error: "missing_name" });
  let code = makeJoinCode();
  const info = db.prepare("INSERT INTO classes(teacher_id, name, join_code, created_at) VALUES(?,?,?,?)")
    .run(req.user.uid, String(name), code, Date.now());
  res.json({ ok: true, class: { id: info.lastInsertRowid, name, join_code: code }});
});

app.get("/api/teacher/classes", requireAuth(JWT_SECRET), requireRole("teacher"), (req, res) => {
  const rows = db.prepare("SELECT id,name,join_code,created_at FROM classes WHERE teacher_id=? ORDER BY created_at DESC")
    .all(req.user.uid);
  res.json({ classes: rows });
});

app.post("/api/classes/join", requireAuth(JWT_SECRET), (req, res) => {
  const { join_code } = req.body || {};
  const cls = db.prepare("SELECT id FROM classes WHERE join_code=?").get(String(join_code||"").toUpperCase());
  if (!cls) return res.status(404).json({ error: "bad_code" });
  db.prepare("INSERT OR IGNORE INTO enrollments(class_id, student_id, created_at) VALUES(?,?,?)")
    .run(cls.id, req.user.uid, Date.now());
  res.json({ ok: true, class_id: cls.id });
});

app.listen(PORT, () => console.log(`Pacioli server on http://localhost:${PORT}`));
