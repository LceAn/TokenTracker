import React, { useEffect, useState } from "react";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { useLoginModal } from "../contexts/LoginModalContext.jsx";
import { copy } from "../lib/copy";
import { readInstanceSwitch } from "../lib/instance-switch-notice";

// When this page started. A note older than that was left by the page before
// the reload; one written since belongs to a switch still in progress.
function pageStartedAt() {
  return Date.now() - performance.now();
}

/**
 * The sign-in a server switch asks for, asked at once. The picker remembers
 * every switch for the page that comes back after the reload
 * (instance-switch-notice.js). This reads that note once, here where it does
 * not matter which page came back, and — on a server with a sign-in, while
 * nobody is signed in there — opens the sign-in dialog there and then, rather
 * than leaving the way in somewhere on the page to be looked for.
 *
 * The dialog says which server it is for; an account the switch created is
 * named in it, with whether its address has to be verified first.
 */
export function InstanceSwitchSignIn() {
  // Read once, at mount: a note remembered while this page is open belongs to
  // a switch still in progress, whose page has not come back yet.
  const [notice] = useState(() => {
    const note = readInstanceSwitch();
    return note && note.at < pageStartedAt() ? note : null;
  });
  const auth = useInsforgeAuth();
  const { openLoginModal } = useLoginModal();
  const enabled = Boolean(auth?.enabled);
  const signedIn = Boolean(auth?.signedIn);
  // Until the session is restored the account is not known yet; it may be
  // signed in on this server already, and then there is nothing to ask.
  const loading = enabled && Boolean(auth?.loading);

  useEffect(() => {
    if (!notice || !enabled || loading || signedIn) return;
    const target = notice.label;
    openLoginModal({
      email: notice.email || undefined,
      subtitle: notice.created
        ? copy(notice.verification ? "settings.instance.switched.verify" : "settings.instance.switched.created", { email: notice.email || "" })
        : copy("settings.instance.switched.loginSubtitle", { target }),
    });
  }, [notice, enabled, loading, signedIn, openLoginModal]);

  return null;
}
