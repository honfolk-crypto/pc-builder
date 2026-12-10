import pg from 'pg';

/** Minimal database interface so the app runs on real Postgres and on in-memory PGlite in tests. */
export interface Db {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Run one or more statements with no parameters (used by migrations). */
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// Keep timestamps as ISO-friendly Date objects and avoid surprises with bigints:
// int8 (count(*), bigserial) comes back as a string unless parsed here.
pg.types.setTypeParser(20, (v) => Number(v));

export function createPgDb(connectionString: string): Db {
  const pool = new pg.Pool({ connectionString, max: 10 });
  const wrap = (c: { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }, root: boolean): Db => ({
    async query(sql, params) {
      return (await c.query(sql, params)).rows;
    },
    async exec(sql) {
      await c.query(sql);
    },
    async transaction(fn) {
      if (!root) return fn(this); // already inside a transaction
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await fn(wrap(client, false));
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      if (root) await pool.end();
    },
  });
  return wrap(pool, true);
}

/** Structural type for the parts of PGlite we use, so src/ does not depend on it. */
export interface PgliteLike {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
  exec(sql: string): Promise<unknown>;
  transaction<T>(fn: (tx: PgliteLike) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function wrapPglite(p: PgliteLike): Db {
  const make = (x: PgliteLike, root: boolean): Db => ({
    async query(sql, params) {
      return (await x.query(sql, params)).rows;
    },
    async exec(sql) {
      await x.exec(sql);
    },
    async transaction(fn) {
      if (!root) return fn(make(x, false));
      return x.transaction((tx) => fn(make(tx, false)));
    },
    async close() {
      if (root) await x.close();
    },
  });
  return make(p, true);
}
