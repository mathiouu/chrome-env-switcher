import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { signOutClosedGroup } from '@/lib/aws-page';

export default defineBackground(() => {
  // AWS multi-session tab grouping: tabGroups is optional, granted from the options page (maybe after this starts).
  const listen = () => {
    if (browser.tabGroups && !browser.tabGroups.onRemoved.hasListener(signOutClosedGroup)) browser.tabGroups.onRemoved.addListener(signOutClosedGroup);
  };
  listen();
  browser.permissions.onAdded.addListener(listen);
});
