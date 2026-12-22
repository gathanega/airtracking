/*
 * Airtracking · access control for the Better Auth admin plugin.
 *
 * One statement table and three roles (admin, operator, viewer) are shared by:
 *   - the Better Auth server (auth.mjs) — enforced on every admin + settings request
 *   - the dashboard client (assets/js/auth.js) — mirrors the same rules for UI gating
 *
 * Keep the resource/action names in sync with ROLE_PERMS in assets/js/auth.js.
 */
import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements, adminAc } from 'better-auth/plugins/admin/access';

export const statement = {
  ...defaultStatements,
  station: ['read', 'create', 'update', 'delete'],
  network: ['read', 'create', 'update', 'delete'],
  credential: ['read', 'rotate'],
  map: ['read', 'update'],
  settings: ['read', 'update']
};

export const ac = createAccessControl(statement);

/* Full control: users & roles (admin plugin) plus every dashboard resource. */
export const adminRole = ac.newRole({
  ...adminAc.statements,
  station: ['read', 'create', 'update', 'delete'],
  network: ['read', 'create', 'update', 'delete'],
  credential: ['read', 'rotate'],
  map: ['read', 'update'],
  settings: ['read', 'update']
});

/* Day-to-day operator: configures stations, networks, map, ESP credentials. No user management. */
export const operatorRole = ac.newRole({
  station: ['read', 'update'],
  network: ['read', 'create', 'update', 'delete'],
  credential: ['read', 'rotate'],
  map: ['read', 'update'],
  settings: ['read', 'update']
});

/* Read-only viewer: sees the dashboard and read-only settings, never ESP secrets. */
export const viewerRole = ac.newRole({
  station: ['read'],
  network: ['read'],
  map: ['read'],
  settings: ['read']
});

export const roles = {
  admin: adminRole,
  operator: operatorRole,
  viewer: viewerRole
};

export const ROLE_NAMES = ['admin', 'operator', 'viewer'];
export const DEFAULT_ROLE = 'viewer';
