/*
 * Builds the vendored Better Auth browser client used by assets/js/auth.js.
 * Run `npm run build:client` inside server/ after upgrading better-auth.
 *
 * Output: ../assets/js/vendor/better-auth-client.js  (IIFE, exposes window.BetterAuthVendor)
 */
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outfile = path.resolve(here, '..', 'assets', 'js', 'vendor', 'better-auth-client.js');

await build({
  stdin: {
    contents: [
      "import { createAuthClient } from 'better-auth/client';",
      "import { adminClient } from 'better-auth/client/plugins';",
      "export { createAuthClient, adminClient };"
    ].join('\n'),
    resolveDir: here,
    loader: 'js'
  },
  bundle: true,
  format: 'iife',
  globalName: 'BetterAuthVendor',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  outfile,
  logLevel: 'info'
});

console.log('Wrote ' + path.relative(path.resolve(here, '..'), outfile));
