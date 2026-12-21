import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  outDir: 'dist', // not .output: dot-folders are hidden in the macOS "Load unpacked" picker
  manifest: {
    // Releases are built by GitHub Actions; any local build is tagged DEV so both installs can coexist.
    name: process.env.GITHUB_ACTIONS ? 'EnvSwitcher' : 'EnvSwitcher (DEV)',
    description: 'Switch between the DEV / STAGING / PROD environments of your platforms.',
    // activeTab is enough to read the current tab's URL when the popup opens: no host_permissions.
    permissions: ['storage', 'activeTab'],
    // One-click update: download the release zip (github.com redirects to release-assets.githubusercontent.com).
    host_permissions: ['https://github.com/*', 'https://*.githubusercontent.com/*'],
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
