import express from "express";
import cors from "cors";
import { query, transaction } from "./db.js";
import cookieParser from "cookie-parser";
import { authRouter, loadUser, requireAuth } from "./auth.js";

const MAX_IMAGE_DATA_URL_LENGTH = 100_000;
const JPEG_DATA_URL = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const app = express();

app.use(cors({ origin: "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(loadUser);
app.use("/api/auth", authRouter);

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

  if (
    image != null &&
    (image.length > MAX_IMAGE_DATA_URL_LENGTH || !JPEG_DATA_URL.test(image))
  ) return null;

  return {
    displayName,
    image: image ?? null,
    timeZone: timeZone ?? null,
    birthday: birthday ?? null,
  };
}

const validId = (n) => Number.isInteger(n) && n > 0 && n <= 2147483647;
const parseId = (req) => {
  const id = Number(req.params.id);
  return validId(id) ? id : null;
};

/**
 * GET /api/persons
 * Gets all person objects for the user.
 */
app.get("/api/persons", requireAuth, async (req, res) => {
  const { rows } = await query(
    "SELECT * FROM persons WHERE user_id = $1 ORDER BY id",
    [req.user.id]
  );
  res.json(rows.map(toApi));
});

/**
 * POST /api/persons
 * Creates a new person
 */
app.post("/api/persons", requireAuth, async (req, res) => {
  const p = parsePerson(req.body);
  if (!p) return res.status(400).json({ error: "Invalid person" });
  const { rows } = await query(
    `INSERT INTO persons (user_id, display_name, image, time_zone, birthday)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.user.id, p.displayName, p.image, p.timeZone, p.birthday]
  );
  res.status(201).json(toApi(rows[0]));   // RETURNING replaces the second SELECT
});

/**
 * POST /api/persons/sync
 * Applies a batch of edits and deletions in one transaction
 * body: { updates: [{ id, person }], deletes: [id] }
 */
app.post("/api/persons/sync", requireAuth, async (req, res) => {
  const { updates = [], deletes = [] } = req.body ?? {};
  if (!Array.isArray(updates) || !Array.isArray(deletes) || updates.length + deletes.length > 200)
    return res.status(400).json({ error: "Invalid request" });

  const parsed = [];
  for (const u of updates) {
    const person = parsePerson(u?.person);
    if (!validId(u?.id) || !person) return res.status(400).json({ error: "Invalid update" });
    parsed.push({ id: u.id, person });
  }
  if (!deletes.every(validId)) return res.status(400).json({ error: "Invalid delete" });

  await transaction(async (q) => {
    for (const { id, person: p } of parsed) {
      await q(
        `UPDATE persons SET display_name = $1, image = $2, time_zone = $3, birthday = $4
         WHERE id = $5 AND user_id = $6`,
        [p.displayName, p.image, p.timeZone, p.birthday, id, req.user.id]
      );
    }
    if (deletes.length) {
      await q("DELETE FROM persons WHERE id = ANY($1::int[]) AND user_id = $2", [deletes, req.user.id]);
    }
  });
  res.sendStatus(204);
});

// Catch-all for unexpected errors (e.g. malformed JSON bodies)
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status ?? 500).json({ error: "Server error" });
});

export default app;