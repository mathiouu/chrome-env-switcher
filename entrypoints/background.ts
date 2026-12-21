import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { acceptExternalConfig } from '@/lib/aws';
import { signOutClosedGroup } from '@/lib/aws-page';
import { awsItem } from '@/lib/storage';

export default defineBackground(() => {
  // AWS multi-session tab grouping: tabGroups is optional, granted from the options page (maybe after this starts).
  const listen = () => {
    if (browser.tabGroups && !browser.tabGroups.onRemoved.hasListener(signOutClosedGroup)) browser.tabGroups.onRemoved.addListener(signOutClosedGroup);
  };
  listen();
  browser.permissions.onAdded.addListener(listen);

  // External API of AWS Extend Switch Roles: an allowed extension sends the AWS config.
  browser.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    awsItem
      .getValue()
      .then((aws) => awsItem.setValue(acceptExternalConfig(message, sender.id, aws)))
      .then(
        () => sendResponse({ result: 'success' }),
        // Delayed, as in the original, so ids can't be scanned quickly.
        (err: Error) => setTimeout(() => sendResponse({ result: 'failure', error: { message: err.message } }), 1000),
      );
    return true; // async response
  });
});
