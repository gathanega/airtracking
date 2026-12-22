/*
 * Airtracking · runtime configuration.
 *
 * auth.mode:
 *   'auto'     — try Better Auth; if the server is unreachable, fall back to a
 *                local demo session (handy for opening index.html directly).
 *   'required' — always require a Better Auth sign-in; production setting.
 *
 * auth.baseURL:
 *   ''                 = same origin (serve via `npm start` in server/).
 *   'https://host'     = a separate auth server (also add it to TRUSTED_ORIGINS).
 *
 * Before deploying, set mode to 'required', change the seeded passwords
 * (SEED_*_PASSWORD in server/.env) and set showDemoAccounts to false.
 */
window.AT_CONFIG = {
  auth: {
    baseURL: '',
    mode: 'auto',
    showDemoAccounts: true,
    demoRole: 'admin',
    demoName: 'Local Demo',
    demoAccounts: [
      { role: 'Admin', email: 'admin@airtracking.local', password: 'Admin#2026!' },
      { role: 'Operator', email: 'operator@airtracking.local', password: 'Operator#2026!' },
      { role: 'Viewer', email: 'viewer@airtracking.local', password: 'Viewer#2026!' }
    ]
  }
};
