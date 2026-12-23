/*
 * Airtracking · runtime configuration.
 *
 * auth.baseURL:
 *   ''                 = same origin (serve via `npm start` in server/).
 *   'https://host'     = a separate auth server (also add it to TRUSTED_ORIGINS).
 *
 * Sign-in always goes through the Better Auth server. Before deploying,
 * change the seeded passwords (SEED_*_PASSWORD in server/.env).
 */
window.AT_CONFIG = {
  auth: {
    baseURL: ''
  }
};
