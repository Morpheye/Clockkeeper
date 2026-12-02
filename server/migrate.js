import pg from "pg";
import { schema } from "./schema.js";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query(schema);
await pool.end();
console.log("Schema is up to date");