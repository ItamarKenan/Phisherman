import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

/** Hosts the service worker may call. Nothing else leaves the machine. */
const API_HOST_PERMISSIONS = ['https://generativelanguage.googleapis.com/*', 'https://rdap.org/*'];

/**
 * Manifest V3. The permission set is deliberately minimal: no access to the mail account, no
 * OAuth, no `tabs`, no `scripting`, no `webRequest`. `tools/check-bundle.mjs` fails the build if
 * the built manifest declares anything beyond this.
 *
 * The content script is not listed here. It is built separately as one self-contained file and
 * added to the built manifest by `vite.content.config.ts`, so that no extension file has to be
 * exposed to the mail page through `web_accessible_resources`.
 */
export default defineManifest({
  manifest_version: 3,
  name: '__MSG_extName__',
  description: '__MSG_extDescription__',
  version: pkg.version,
  default_locale: 'en',
  minimum_chrome_version: '120',
  background: { service_worker: 'src/background/main.ts', type: 'module' },
  options_ui: { page: 'src/pages/options.html', open_in_tab: true },
  // No popup: the toolbar button opens the statistics page.
  action: { default_title: 'Phisherman' },
  permissions: ['storage', 'alarms'],
  host_permissions: [...API_HOST_PERMISSIONS],
  content_security_policy: {
    extension_pages:
      "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self' https:",
  },
});
