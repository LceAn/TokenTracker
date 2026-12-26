import { useCallback, useEffect, useState } from "react";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { fetchCloudUsageModelBreakdown, getUsageModelBreakdown } from "../lib/api";
import { isLocalDashboardHost } from "../lib/host-mode";
import { modelNameKey } from "../lib/model-breakdown";

// The model names the user's usage has recorded, most used first: what the
// settings page offers to pick from when a merge is added. Each one is a
// spelling exactly as usage shows it, with its tokens over the span read.
//
// Read over a year back: a merge is meant for the spellings that turned up in
// the usage, and a year catches every model in use, including the old spellings
// worth folding into a newer name. A local dashboard reads the local server's
// breakdown; signed in, the account's breakdown on the instance (the same
// models the cloud rows show). Read once each time the page opens.

const DAY_MS = 24 * 60 * 60 * 1000;
const SPAN_DAYS = 366;

function dayOf(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function tokensOf(totals) {
  if (!totals || typeof totals !== "object") return 0;
  const pick = ["billable_total_tokens", "total_tokens", "input_tokens", "output_tokens"];
  for (const key of pick) {
    const value = Number(totals[key]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

// The models of one breakdown, summed across tools: one entry per spelling,
// case kept as usage shows it (the first seen), tokens added up.
export function recordedModelsFromBreakdown(breakdown) {
  const sources = Array.isArray(breakdown?.sources) ? breakdown.sources : [];
  const byKey = new Map();
  for (const source of sources) {
    for (const model of Array.isArray(source?.models) ? source.models : []) {
      const name = typeof model?.model === "string" ? model.model.trim() : "";
      const key = modelNameKey(name);
      if (!key) continue;
      const tokens = tokensOf(model?.totals);
      const requests = Number(model?.totals?.conversation_count) || 0;
      if (tokens <= 0 && requests <= 0) continue;
      const seen = byKey.get(key);
      if (seen) {
        seen.tokens += tokens;
        seen.requests += requests;
        if (source?.source && !seen.sources.includes(source.source)) seen.sources.push(source.source);
      } else {
        byKey.set(key, { name, tokens, requests, sources: source?.source ? [source.source] : [] });
      }
    }
  }
  return Array.from(byKey.values()).sort((a, b) => (b.tokens - a.tokens) || (b.requests - a.requests) || a.name.localeCompare(b.name));
}

export function useRecordedModels({ active = true, enabled = true } = {}) {
  const auth = useInsforgeAuth();
  const signedIn = Boolean(auth?.signedIn);
  const authLoading = Boolean(auth?.loading);
  const localHost = isLocalDashboardHost();
  const [models, setModels] = useState(null);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState(null); // "cloud" | "local" | null
  const userId = auth?.user?.id || null;

  const reload = useCallback(async () => {
    const to = dayOf(Date.now());
    const from = dayOf(Date.now() - SPAN_DAYS * DAY_MS);
    let local = null;
    if (localHost) {
      local = await getUsageModelBreakdown({ from, to })
        .then((data) => recordedModelsFromBreakdown(data))
        .catch(() => null);
    }
    let cloud = null;
    if (signedIn) {
      const token = await auth.getAccessToken().catch(() => null);
      if (token) {
        cloud = await fetchCloudUsageModelBreakdown({ from, to, accessToken: token })
          .then((data) => recordedModelsFromBreakdown(data))
          .catch(() => null);
      }
    }
    if (cloud && local) {
      // The account's list is the one the cloud rows show and the one the
      // settings page edits; a model only this device recorded is kept too.
      const byKey = new Map(cloud.map((model) => [model.name.toLowerCase(), model]));
      for (const model of local) if (!byKey.has(model.name.toLowerCase())) byKey.set(model.name.toLowerCase(), model);
      return { models: Array.from(byKey.values()), source: "cloud" };
    }
    if (cloud) return { models: cloud, source: "cloud" };
    if (local) return { models: local, source: "local" };
    return null;
  }, [localHost, signedIn, auth]);

  useEffect(() => {
    if (!active || !enabled) {
      setLoading(false);
      return undefined;
    }
    if (authLoading) {
      setLoading(true);
      return undefined;
    }
    if (!localHost && !signedIn) {
      setModels(null);
      setSource(null);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    reload().then((answer) => {
      if (cancelled) return;
      if (answer) {
        setModels(answer.models);
        setSource(answer.source);
      } else {
        setModels(null);
        setSource(null);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [active, enabled, authLoading, localHost, signedIn, reload, userId]);

  return { models, loading, source };
}
