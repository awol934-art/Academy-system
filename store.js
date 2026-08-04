// Storage layer.
// In production on Railway, DATABASE_URL points at Postgres.
// With no DATABASE_URL, it falls back to a local SQLite file so the
// system also runs on a plain machine for testing.

const databaseUrl = process.env.DATABASE_URL;

let impl;

if (databaseUrl) {
  // ---- Postgres (production) ----
  const pg = await import("pg");
  const pool = new pg.default.Pool({
    connectionString: databaseUrl,
    ssl: process.env.PGSSL === "disable" ? false : { rejectUnauthorized: false },
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS runs (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT now(),
      kind TEXT NOT NULL,
      agent_id TEXT,
      pillar TEXT,
      topic TEXT,
      input TEXT,
      output TEXT,
      citations JSONB,
      status TEXT
    );
  `);

  impl = {
    async saveRun(r) {
      const res = await pool.query(
        `INSERT INTO runs (kind, agent_id, pillar, topic, input, output, citations, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, created_at`,
        [r.kind, r.agent_id || null, r.pillar || null, r.topic || null, r.input || null, r.output || null, JSON.stringify(r.citations || []), r.status || null]
      );
      return res.rows[0];
    },
    async recentRuns(limit = 50) {
      const res = await pool.query(`SELECT * FROM runs ORDER BY id DESC LIMIT $1`, [limit]);
      return res.rows;
    },
    kind: "postgres",
  };
} else {
  // ---- SQLite (local testing) ----
  const { default: Database } = await import("better-sqlite3");
  const db = new Database(process.env.SQLITE_PATH || "academy.db");
  db.exec(`
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT (datetime('now')),
      kind TEXT NOT NULL,
      agent_id TEXT,
      pillar TEXT,
      topic TEXT,
      input TEXT,
      output TEXT,
      citations TEXT,
      status TEXT
    );
  `);

  impl = {
    async saveRun(r) {
      const stmt = db.prepare(
        `INSERT INTO runs (kind, agent_id, pillar, topic, input, output, citations, status)
         VALUES (@kind,@agent_id,@pillar,@topic,@input,@output,@citations,@status)`
      );
      const info = stmt.run({
        kind: r.kind, agent_id: r.agent_id || null, pillar: r.pillar || null,
        topic: r.topic || null, input: r.input || null, output: r.output || null,
        citations: JSON.stringify(r.citations || []), status: r.status || null,
      });
      return { id: info.lastInsertRowid };
    },
    async recentRuns(limit = 50) {
      const rows = db.prepare(`SELECT * FROM runs ORDER BY id DESC LIMIT ?`).all(limit);
      return rows.map((row) => ({ ...row, citations: safeParse(row.citations) }));
    },
    kind: "sqlite",
  };
}

function safeParse(s) {
  try { return JSON.parse(s); } catch { return []; }
}

export const store = impl;
