import { useCallback, useEffect, useRef, useState } from "react";
import { themeGallery } from "../../lib/api";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import { parsePack } from "../../lib/theme/pack";

function itemOf(item) {
  if (!item || !Number.isInteger(item.id) || item.id < 1) return null;
  const pack = parsePack(item.pack, true);
  if (!pack) return null;
  return { id: item.id, pack, mine: item.mine === true, starred: item.starred === true,
    stars: Number.isSafeInteger(item.stars) && item.stars > 0 ? item.stars : 0,
    publishedAt: typeof item.publishedAt === "string" ? item.publishedAt : null };
}

// Paging belongs to exactly one search and one identity. A stale response
// must never reintroduce a previous account's private collection.
export function useMarket({ q = "", part = "", scope = "", id } = {}) {
  const auth = useInsforgeAuth();
  const token = auth?.getAccessToken;
  const signedIn = !!auth?.signedIn;
  const user = auth?.user?.id;
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [nextPage, setNextPage] = useState(null);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const request = useCallback(async (body, before, filters) => {
    const access = signedIn ? await token() : undefined;
    return filters ? themeGallery(access, body, before, filters) : themeGallery(access, body, before);
  }, [signedIn, token]);
  const load = useCallback(async (before) => {
    const run = ++sequence.current;
    setStatus("loading");
    try {
      const filters = id ? { id } : part || scope || q ? { part, q, scope } : undefined;
      const data = await request(undefined, before, filters);
      if (sequence.current !== run) return;
      const page = data.items.map(itemOf).filter(item => item && (!id || item.id === id));
      if (id && page.length === 0) { setStatus("missing"); return; }
      setItems(prev => before ? [...prev, ...page] : page);
      setNextPage(!id && data.more ? data.items.at(-1)?.id : null);
      setStatus("ready");
    } catch (error) {
      if (sequence.current === run) setStatus(error?.status === 404 && id ? "missing" : "offline");
    }
  }, [request, q, part, scope, id, user]);
  useEffect(() => {
    setItems([]);
    setNextPage(null);
    if (!auth?.loading) void load();
    return () => { ++sequence.current; };
  }, [load, auth?.loading]);

  async function update(body) {
    const run = sequence.current;
    setBusy(true);
    try {
      const data = await request(body);
      if (sequence.current !== run) return;
      if (body.action === "publish") {
        await load();
      } else if (body.action === "remove" || (body.action === "unstar" && scope === "starred")) {
        setItems(prev => prev.filter(item => item.id !== body.id));
      } else if (body.action === "star" || body.action === "unstar") {
        setItems(prev => prev.map(item => item.id !== body.id ? item :
          { ...item, starred:data.starred === true, stars:data.stars }));
      }
      return data;
    } finally { setBusy(false); }
  }
  return { items, signedIn, status, nextPage, busy, load, update };
}
