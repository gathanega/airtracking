/*
 * Runs Better Auth's built-in migrations against the SQLite database.
 * Safe to run repeatedly; also called automatically by server.mjs on start.
 */
import { getMigrations } from 'better-auth/db/migration';
import { auth, dbPath } from './auth.mjs';

export async function migrate() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    return { ran: true, created: toBeCreated.map(function (t) { return t.table; }), added: toBeAdded.map(function (t) { return t.table; }) };
  }
  return { ran: false, created: [], added: [] };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/migrate.mjs')) {
  const res = await migrate();
  console.log(res.ran
    ? `Migrated ${dbPath} — created: ${res.created.join(', ') || 'none'}; altered: ${res.added.join(', ') || 'none'}`
    : `Database schema is already up to date (${dbPath}).`);
}
