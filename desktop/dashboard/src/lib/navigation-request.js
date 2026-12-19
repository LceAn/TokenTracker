// This fork: a way for what stands outside the page's tree — a toast, a plain
// function — to ask the app to go somewhere. The app listens once (see
// useNavigationRequests) and does the going, as a link would.
export const NAVIGATION_EVENT = "tt:navigate";

export function requestNavigation(to) {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function" || !to) return false;
  window.dispatchEvent(new CustomEvent(NAVIGATION_EVENT, { detail: { to } }));
  return true;
}
