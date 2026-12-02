import pg from "pg";
import { schema } from "./schema.js";

let query;        // (text, params?) => Promise<{ rows, rowCount }>
let transaction;  // (fn) => Promise; fn receives a query function bound to the transaction

if (process.env.VITEST) {
  // Tests: in-memory Postgres, a fresh one per test file
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = new PGlite();
  await lite.exec(schema);

  const wrap = (runner) => async (text, params) => {
    const r = await runner.query(text, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? 0 };
  };
  query = wrap(lite);
  transaction = (fn) => lite.transaction((tx) => fn(wrap(tx)));
} else {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

  query = (text, params) => pool.query(text, params);

  transaction = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn((text, params) => client.query(text, params));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  };

  // tidy up on startup
  query("DELETE FROM sessions WHERE expires_at < $1", [Date.now()]).catch(console.error);
}

export { query, transaction };