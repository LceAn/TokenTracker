import React from "react";
import { useThemeSchema } from "./ThemeSchemaProvider.jsx";

// A single stationary backdrop under the entire desktop. Keeping the folds in
// window coordinates lets the same ridge continue across gutters and panels.
export function DuneBackdrop() {
  const theme = useThemeSchema();
  if (theme?.look?.backdrop.kind !== "dunes") return null;
  return (
    <svg className="tt-dunes" viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="tt-dune-sky" x2="0.15" y2="1">
          <stop stopColor="var(--sky)" />
          <stop offset=".47" stopColor="var(--silk)" />
          <stop offset="1" stopColor="var(--sand)" />
        </linearGradient>
        <linearGradient id="tt-dune-flank" x1=".36" y1="0" x2=".46" y2=".73">
          <stop stopColor="var(--pearl)" />
          <stop offset=".5" stopColor="var(--stone)" />
          <stop offset=".92" stopColor="var(--sand)" />
          <stop offset="1" stopColor="var(--gold)" />
        </linearGradient>
        <linearGradient id="tt-dune-fire" gradientUnits="userSpaceOnUse" x1="904" y1="300" x2="1100" y2="658">
          <stop stopColor="var(--apricot)" />
          <stop offset=".24" stopColor="var(--coral)" />
          <stop offset=".65" stopColor="var(--rust)" />
          <stop offset="1" stopColor="var(--umber)" />
        </linearGradient>
        <linearGradient id="tt-dune-light" gradientUnits="userSpaceOnUse" x1="954" y1="578" x2="1036" y2="821">
          <stop stopColor="var(--sun)" />
          <stop offset=".36" stopColor="var(--wheat)" />
          <stop offset="1" stopColor="var(--bronze)" />
        </linearGradient>
        <linearGradient id="tt-dune-near" x1=".45" y1=".25" x2=".52" y2=".82">
          <stop stopColor="var(--shade)" />
          <stop offset=".35" stopColor="var(--stone)" />
          <stop offset=".72" stopColor="var(--silk)" />
          <stop offset="1" stopColor="var(--pearl)" />
        </linearGradient>
        <radialGradient id="tt-dune-glow">
          <stop stopColor="var(--sky)" stopOpacity=".82" />
          <stop offset="1" stopColor="var(--sky)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#tt-dune-sky)" d="M0 0H1600V1000H0Z" />
      <path fill="url(#tt-dune-flank)" d="M0 335C447 210 1012 279 1600 -112V1000H0Z" />
      <ellipse fill="url(#tt-dune-glow)" cx="551" cy="203" rx="801" ry="411" />
      <path fill="url(#tt-dune-fire)" d="M0 872C637 673 1020 240 1600 -95V1000H0Z" />
      <path fill="url(#tt-dune-light)" d="M112 1000C586 687 1094 674 1600 448V1000Z" />
      <path fill="url(#tt-dune-near)" d="M470 1000C892 925 1379 731 1600 676V1000Z" />
      <path fill="url(#tt-dune-glow)" opacity=".72" d="M965 1000Q1217 924 1600 787V1000Z" />
    </svg>
  );
}
