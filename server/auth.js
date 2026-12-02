import crypto from "node:crypto";
import { Router } from "express";
import { query, transaction } from "./db.js";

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
async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  await query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [sha(token), userId, Date.now() + THIRTY_DAYS]
  );
  res.cookie("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: THIRTY_DAYS,
  });
}

// Runs on every request: attaches req.user if the cookie is valid
export async function loadUser(req, res, next) {
  const token = req.cookies.sid;
  if (token) {
    const { rows } = await query(
      `SELECT u.id, u.name, u.email FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > $2`,
      [sha(token), Date.now()]
    );
    req.user = rows[0];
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
authRouter.post("/signup", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const name = String(req.body?.name ?? "").trim();
  const password = String(req.body?.password ?? "");

  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email" });
  if (!name || name.length < 1 || name.length > MAX_NAME_LENGTH)
    return res.status(400).json({ error: "Enter a name (1-100 characters)" });
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH)
    return res.status(400).json({ error: `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters` });

  const id = crypto.randomUUID();
  const { rowCount } = await query(
    `INSERT INTO users (id, email, name, password_hash, created_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO NOTHING`,
    [id, email, name, hashPassword(password), Date.now()]
  );
  if (rowCount === 0) return res.status(409).json({ error: "Email already registered" });

  await startSession(res, id);
  res.status(201).json({ name });
});

/**
 * POST /login
 * Logs into an existing user
 */
authRouter.post("/login", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password ?? "");
  const { rows } = await query("SELECT * FROM users WHERE email = $1", [email]);
  const row = rows[0];

  const ok = verifyPassword(password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) return res.status(401).json({ error: "Wrong email or password" });

  await startSession(res, row.id);
  res.json({ name: row.name });
});

/**
 * POST /logout
 * Logs out an existing user
 */
authRouter.post("/logout", async (req, res) => {
  if (req.cookies.sid) await query("DELETE FROM sessions WHERE token_hash = $1", [sha(req.cookies.sid)]);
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
authRouter.patch("/name", requireAuth, async (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    return res.status(400).json({ error: "Enter a name (1-100 characters)" });
  }
  await query("UPDATE users SET name = $1 WHERE id = $2", [name, req.user.id]);
  res.json({ name });
});

/**
 * PUT /password
 * Updates the password
 */
authRouter.put("/password", requireAuth, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newPassword = String(req.body?.newPassword ?? "");

  if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH)
    return res.status(400).json({ error: `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters` });

  if (newPassword === currentPassword) {
    return res.status(400).json({ error: "New password must be different" });
  }

  const { rows } = await query("SELECT password_hash FROM users WHERE id = $1", [req.user.id]);
  if (!verifyPassword(currentPassword, rows[0].password_hash)) {
    return res.status(403).json({ error: "Current password is incorrect" });
  }

  await transaction(async (q) => {
    await q("UPDATE users SET password_hash = $1 WHERE id = $2", [hashPassword(newPassword), req.user.id]);
    await q("DELETE FROM sessions WHERE user_id = $1", [req.user.id]);
  });

  await startSession(res, req.user.id);
  res.sendStatus(204);
});