import React, { useEffect } from "react";
import { copy } from "../../lib/copy";
import { clearInstanceSwitch, useInstanceSwitchNotice } from "../../lib/instance-switch-notice";
import { useLoginModal } from "../../contexts/LoginModalContext.jsx";
import { Button } from "../../ui/components/Button.jsx";

// When this page started. A note older than that was left by the page before
// the reload; one written since belongs to a switch still in progress.
function pageStartedAt() {
  return Date.now() - performance.now();
}

/**
 * The note a server switch leaves for the page that comes back after the
 * reload: which server the client is on now, whether an account was opened
 * there, and the way to sign in to it. It goes once the user signs in,
 * dismisses it, or after a day.
 */
export function InstanceSwitchNotice({ signedIn = false }) {
  const notice = useInstanceSwitchNotice();
  const { openLoginModal } = useLoginModal();

  // Signing in is what the note asks for, so it goes with the session. Only a
  // note from before this page, though: right after the switch the old session
  // is still active until the reload, and must not take the note with it.
  useEffect(() => {
    if (signedIn && notice && notice.at < pageStartedAt()) clearInstanceSwitch();
  }, [notice, signedIn]);

  if (!notice || signedIn) return null;

  const bodyKey = !notice.created
    ? "settings.instance.switched.body"
    : notice.verification
      ? "settings.instance.switched.verify"
      : "settings.instance.switched.created";
  return (
    <div role="status" className="mb-3 flex flex-col gap-3 rounded-lg border border-oai-gray-200 p-3 dark:border-oai-gray-800">
      <p className="text-sm font-medium text-oai-gray-900 dark:text-oai-gray-100">
        {copy("settings.instance.switched.title", { target: notice.label })}
      </p>
      <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
        {copy(bodyKey, { email: notice.email || "" })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => openLoginModal({
            email: notice.email || undefined,
            subtitle: copy("settings.instance.switched.loginSubtitle", { target: notice.label }),
          })}
        >
          {copy("settings.account.signIn")}
        </Button>
        <Button size="sm" variant="ghost" onClick={clearInstanceSwitch}>
          {copy("settings.instance.switched.dismiss")}
        </Button>
      </div>
    </div>
  );
}
