import crypto from "node:crypto";
import { Router } from "express";
import db from "./db.js";

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const MAX_NAME_LENGTH = 100;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 200;

// --- passwords: scrypt with a random salt per user ---
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

function verifyPassword(pw, stored) {
  const [saltHex, hashHex] = stored.split(":");
  const hash = crypto.scryptSync(pw, Buffer.from(saltHex, "hex"), 64);
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, "hex"));
}

// Used when the email doesn't exist, so "no such user" takes as long as "wrong password"
const DUMMY_HASH = hashPassword("not-a-real-password");

const normalizeEmail = (e) => String(e ?? "").normalize("NFKC").trim().toLowerCase();
const validEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// --- sessions ---
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(sha(token), userId, Date.now() + THIRTY_DAYS);
  res.cookie("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: THIRTY_DAYS,
  });
}

// Runs on every request: attaches req.user if the cookie is valid
export function loadUser(req, res, next) {
  const token = req.cookies.sid;
  if (token) {
    req.user = db.prepare(`
      SELECT u.id, u.name, u.email FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(sha(token), Date.now());
  }
  next();
}

/**
 * Checks to make sure that a valid user session exists for a request.
 * @param {*} req 
 * @param {*} res 
 * @param {*} next 
 * @returns 
 */
export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });
  next();
}

// --- routes ---
export const authRouter = Router();

/**
 * POST /signup
 * Signs up a new user
 */
authRouter.post("/signup", (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const name = String(req.body?.name ?? "").trim();
  const password = String(req.body?.password ?? "");

  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email" });
  if (!name || name.length < 1 || name.length > MAX_NAME_LENGTH)
    return res.status(400).json({ error: "Enter a name (1-100 characters)" });
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH)
    return res.status(400).json({ error: `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters` });

  const id = crypto.randomUUID();
  try {
    db.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(id, email, name, hashPassword(password), Date.now());
  } catch {
    return res.status(409).json({ error: "Email already registered" });
  }
  startSession(res, id);
  res.status(201).json({ name });
});

/**
 * POST /login
 * Logs into an existing user
 */
authRouter.post("/login", (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password ?? "");
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

  const ok = verifyPassword(password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) return res.status(401).json({ error: "Wrong email or password" });

  startSession(res, row.id);
  res.json({ name: row.name });
});

/**
 * POST /logout
 * Logs out an existing user
 */
authRouter.post("/logout", (req, res) => {
  if (req.cookies.sid) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(req.cookies.sid));
  res.clearCookie("sid");
  res.sendStatus(204);
});

/**
 * GET /me
 * Gets the logged in user
 */
authRouter.get("/me", (req, res) =>
  req.user ? res.json({ name: req.user.name }) : res.sendStatus(401));

/**
 * PATCH /name
 * Updates the display name
 */
authRouter.patch("/name", requireAuth, (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (name.length < 1 || name.length > 100) {
    return res.status(400).json({ error: "Enter a name (1-100 characters)" });
  }
  db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, req.user.id);
  res.json({ name });
});

/**
 * PUT /password
 * Updates the password
 */
authRouter.put("/password", requireAuth, (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newPassword = String(req.body?.newPassword ?? "");

  if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH)
    return res.status(400).json({ error: `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters` });

  if (newPassword === currentPassword) {
    return res.status(400).json({ error: "New password must be different" });
  }

  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(req.user.id);
  if (!verifyPassword(currentPassword, row.password_hash)) {
    return res.status(403).json({ error: "Current password is incorrect" });
  }

  db.transaction(() => {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?")
      .run(hashPassword(newPassword), req.user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(req.user.id);
  })();

  startSession(res, req.user.id); // fresh session for this device, so the user stays logged in
  res.sendStatus(204);
});