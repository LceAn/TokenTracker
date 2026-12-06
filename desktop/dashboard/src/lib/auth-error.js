// What the sign-in window says when the server says no. A server answers in
// English whatever the interface language is in, and with the same words for
// an account that is not there and a password that does not match; these are
// the answers a person can act on. Anything not listed here is shown as it
// came.
import { copy } from "./copy";
import { FORK_HOSTED_BACKEND_HOST, ISSUES_URL } from "./config";

// A server that said it has no mail service cannot send a reset mail on the
// next try either. Remembered for as long as the dashboard runs.
const WITHOUT_MAIL = new Set();

const serverKey = (host) => host || "official";

// Who can set a new password: whoever runs the server. On this fork's hosted
// instance that is the maintainer, reached through the repository.
export function whoRecoversAccounts(host) {
  return host === FORK_HOSTED_BACKEND_HOST
    ? copy("login.error.no_mail_admin_hosted", { url: ISSUES_URL })
    : copy("login.error.no_mail_admin");
}

export function noMailAnswer(host) {
  WITHOUT_MAIL.add(serverKey(host));
  return { kind: "no_mail", line: copy("login.error.no_mail"), detail: whoRecoversAccounts(host) };
}

export function serverCanResetByMail(host) {
  return !WITHOUT_MAIL.has(serverKey(host));
}

// action is what was asked for: "signin", "signup" or "reset". Returns null
// when the answer is not one of these, so that the server's own words stay.
export function describeAuthError(error, { action, host } = {}) {
  const status = Number(error?.statusCode ?? error?.status);
  const message = String(error?.message || "");
  if (action === "reset" && status === 503 && /no email provider/i.test(message)) return noMailAnswer(host);
  if (action === "signup" && status === 409) {
    return {
      kind: "email_taken",
      line: copy("login.error.email_taken"),
      // Where no reset mail can be sent, the password cannot be recovered alone.
      detail: serverCanResetByMail(host) ? undefined : whoRecoversAccounts(host),
    };
  }
  if (action === "signup" && status === 403) {
    return { kind: "signup_closed", line: copy("login.error.signup_closed") };
  }
  if (action === "signin" && status === 401 && /invalid credentials/i.test(message)) {
    return {
      kind: "refused",
      line: copy("login.error.refused"),
      // The same words come for an account on another server and for a wrong
      // password, so the server that gave the answer is named with them. The
      // official cloud already says what it is at the top of the window.
      detail: host ? copy("login.error.refused_server", { host }) : undefined,
    };
  }
  return null;
}
