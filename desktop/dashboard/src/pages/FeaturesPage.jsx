import React, { useLayoutEffect, useRef } from "react";
import { copy } from "../lib/copy";
import { FeatureGuide } from "../components/settings/FeatureGuide.jsx";

// The public page of what the community edition adds (/features): the
// highlights, the comparison with the original project's cloud, and which way
// to run it is for whom. The same guide as under About in the app, on a page
// anyone can be sent to — signed in or not — so introducing the fork is a link.
export function FeaturesPage() {
  const pageRef = useRef(null);
  useLayoutEffect(() => {
    const scroller = pageRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, []);
  return (
    <div ref={pageRef} className="flex flex-1 flex-col font-oai text-oai-black dark:text-oai-white">
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {copy("features.title")}
        </h1>
        <div className="mt-6">
          <FeatureGuide publicPage />
        </div>
      </main>
    </div>
  );
}
