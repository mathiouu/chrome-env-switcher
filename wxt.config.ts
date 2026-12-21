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
    // scripting: AWS role switching, injected into the current tab only, when the popup is opened on an AWS console.
    permissions: ['storage', 'activeTab', 'scripting'],
    // Asked only when enabling AWS multi-session tab grouping in the options page.
    optional_permissions: ['tabGroups'],
    // One-click update: download the release zip (github.com redirects to release-assets.githubusercontent.com).
    host_permissions: ['https://github.com/*', 'https://*.githubusercontent.com/*'],
    // Opens the popup; users can change it in chrome://extensions/shortcuts.
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+E' } } },
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
