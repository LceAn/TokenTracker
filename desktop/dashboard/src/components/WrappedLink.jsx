import React from "react";
import { Link } from "react-router-dom";
import { wrappedEvent } from "../lib/wrapped-events";

// This fork: the recap opens in the app's own router, on every surface. The
// dashboard and the server that makes the film leave together — the desktop
// apps and the command line each carry both — so the viewer built in is
// never behind, and nobody is sent to another site to see their own year.
export function WrappedLink({ to, onClick, ...props }) {
  function click(event) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    wrappedEvent("open", to.includes("from=achievements") ? "achievements" : "dashboard");
  }

  return <Link {...props} to={to} onClick={click} />;
}
