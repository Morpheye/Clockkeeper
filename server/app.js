import express from "express";
import cors from "cors";
import db from "./db.js";
import cookieParser from "cookie-parser";
import { authRouter, loadUser, requireAuth } from "./auth.js";

const app = express();
app.use(cors({ origin: "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(loadUser);
app.use("/api/auth", authRouter);

// Prepare statements once, reuse them on every request
const listAll   = db.prepare("SELECT * FROM persons WHERE user_id = ? ORDER BY id");
const getOne    = db.prepare("SELECT * FROM persons WHERE id = ? AND user_id = ?");
const insert    = db.prepare("INSERT INTO persons (user_id, display_name, image, time_zone, birthday) VALUES (?, ?, ?, ?, ?)");
const updateOne = db.prepare("UPDATE persons SET display_name = ?, image = ?, time_zone = ?, birthday = ? WHERE id = ? AND user_id = ?");
const deleteOne = db.prepare("DELETE FROM persons WHERE id = ? AND user_id = ?");

// DB row -> API shape. null becomes undefined, so JSON omits the key
const toApi = (r) => ({
  id: r.id,
  person: {
    displayName: r.display_name,
    image: r.image ?? undefined,
    timeZone: r.time_zone ?? undefined,
    birthday: r.birthday ?? undefined,
  },
});

// Validate and normalize an incoming person; returns null if it's unusable
function parsePerson(body) {
  if (!body || typeof body !== "object") return null;
  const { displayName = "", image, timeZone, birthday } = body;
  if (typeof displayName !== "string" || displayName.length > 100) return null;
  for (const v of [image, timeZone, birthday]) {
    if (v !== undefined && v !== null && typeof v !== "string") return null;
  }
  return {
    displayName,
    image: image ?? null,
    timeZone: timeZone ?? null,
    birthday: birthday ?? null,
  };
}

const parseId = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) ? id : null;
};

/**
 * GET /api/persons
 * Gets all person objects for the user.
 */
app.get("/api/persons", requireAuth, (req, res) => {
  res.json(listAll.all(req.user.id).map(toApi));
});

/**
 * POST /api/persons
 * Creates a new person
 */
app.post("/api/persons", requireAuth, (req, res) => {
  const p = parsePerson(req.body);
  if (!p) return res.status(400).json({ error: "Invalid person" });
  const info = insert.run(req.user.id, p.displayName, p.image, p.timeZone, p.birthday);
  res.status(201).json(toApi(getOne.get(info.lastInsertRowid, req.user.id)));
});

/**
 * PUT /api/persons/:id
 * Updates an existing person
 */
app.put("/api/persons/:id", requireAuth, (req, res) => {
  const id = parseId(req);
  const p = parsePerson(req.body);
  if (id === null || !p) return res.status(400).json({ error: "Invalid request" });
  const info = updateOne.run(p.displayName, p.image, p.timeZone, p.birthday, id, req.user.id);
  res.sendStatus(info.changes ? 204 : 404); // 404 for "not yours" too, so ids aren't confirmed to exist
});

/**
 * DELETE /api/persons/:id
 * Deletes an existing person
 */
app.delete("/api/persons/:id", requireAuth, (req, res) => {
  const id = parseId(req);
  if (id === null) return res.status(400).json({ error: "Invalid id" });
  const info = deleteOne.run(id, req.user.id);
  res.sendStatus(info.changes ? 204 : 404);
});

// Catch-all for unexpected errors (e.g. malformed JSON bodies)
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status ?? 500).json({ error: "Server error" });
});

export default app;