// This fork: the public page of what the community edition adds (/features) —
// a page anyone can be sent to, signed in or not: what it is in a line and the
// three things to do from here, the highlights, the three ways of running it,
// the comparison with the original project's cloud, and which way is for whom.
// The same table and the same words as under About in the app (the data is
// lib/plan-comparison.js), on a page of its own with the site's header and
// footer. Introducing the fork is a link.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { siteUrl } from "../lib/config";
import { Choices, Highlights } from "../components/settings/FeatureGuide.jsx";
import { PublicPageShell } from "../ui/public/PublicPageShell.jsx";
import { CompareTable } from "./features/CompareTable.jsx";
import { EditionCards } from "./features/EditionCards.jsx";
import { Hero } from "./features/Hero.jsx";
import "./features/features.css";

// Below this width the comparison table shows one column at a time, picked
// from the cards above it; the whole table would not fit.
const PHONE = "(max-width: 47.99rem)";

function useNarrowScreen() {
  const [narrow, setNarrow] = useState(() => typeof window === "undefined" || typeof window.matchMedia !== "function" ? false : window.matchMedia(PHONE).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(PHONE);
    const onChange = () => setNarrow(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

export function FeaturesPage() {
  const pageRef = useRef(null);
  const narrow = useNarrowScreen();
  // The column a phone looks at: the community edition's, until another is picked.
  const [picked, setPicked] = useState("community");
  useLayoutEffect(() => {
    const scroller = pageRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, []);
  return (
    <div ref={pageRef}>
      <PublicPageShell active="features" wide share={siteUrl("/features")}>
        <div className="space-y-14">
          <Hero />
          <Highlights />
          <EditionCards lookedAt={narrow ? picked : null} onLook={setPicked} />
          <CompareTable lookedAt={narrow ? picked : null} />
          <Choices publicPage />
        </div>
      </PublicPageShell>
    </div>
  );
}
