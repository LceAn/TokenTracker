// This fork: the badges an instance withholds while its board is too small
// for them to mean anything (self-host step 21) — the badge of places, on a
// board of a few — as its answers name them: each with how many the board has
// to hold before it is given. The official cloud names none, and an answer
// that is not a list of them says none.

/** What an answer says is withheld, with anything in it that is not such a badge left out. */
export function readWithheld(value) {
  if (!Array.isArray(value)) return [];
  const withheld = [];
  for (const entry of value) {
    const minimum = Number(entry?.minimum_users);
    if (typeof entry?.id === "string" && entry.id && Number.isFinite(minimum) && minimum >= 1) {
      withheld.push({ id: entry.id, minimum_users: Math.round(minimum) });
    }
  }
  return withheld;
}

/** What is withheld of a badge: how many the board has to hold, or null where the badge is not withheld. */
export function withheldOf(list, badgeId) {
  const id = typeof badgeId === "string" ? badgeId : "";
  if (!id) return null;
  const entry = readWithheld(list).find((item) => item.id === id);
  return entry ? entry.minimum_users : null;
}
