import React from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { InsforgeAuthProvider } from "./contexts/InsforgeAuthContext.jsx";
import { AccountViewProvider } from "./contexts/AccountViewContext.jsx";
import { LocaleProvider } from "./ui/foundation/LocaleProvider.jsx";
import { AppearanceProvider } from "./ui/foundation/AppearanceProvider.jsx";
// This fork: the theme the page wears (tt-theme/v1).
import { ThemeSchemaProvider } from "./ui/foundation/ThemeSchemaProvider.jsx";
import { CurrencyProvider } from "./ui/foundation/CurrencyProvider.jsx";
import { TokenFormatProvider } from "./ui/foundation/TokenFormatProvider.jsx";
import App from "./App.jsx";
import { getCopyLocale, loadCopyLocale } from "./lib/copy";
import { initAnalytics } from "./lib/analytics.js";
import { initSentry } from "./lib/sentry.js";
import { DashboardRouteError } from "./components/DashboardRouteError.jsx";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "@fontsource/geist-mono/700.css";
import "@fontsource/geist-mono/900.css";
import "./styles.css";
import "./glass-controls.css";
// This fork: glass over the rest of the interface, and the backdrop it shows.
import "./ui/foundation/surface-glass.css";
import "./ui/foundation/material-desktop.css";
import "./ui/foundation/liquid-desktop.css";

initSentry();
initAnalytics();

// Use createElement so two adjacent JSX tags do not trip the rawText hardcode
// scanner (/> ... < between siblings looks like JSX text).
const router = createBrowserRouter([
  {
    path: "*",
    element: React.createElement(App),
    errorElement: React.createElement(DashboardRouteError),
  },
]);

// Nothing renders before the page's language is in memory. For English and
// Simplified Chinese that is this same tick; one of the other four is a chunk
// that started loading with the entry (lib/copy) and is waited for here, so
// the first frame is already in the reader's language.
loadCopyLocale(getCopyLocale()).then(() => {
  createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <ThemeSchemaProvider>
        <LocaleProvider>
          <TokenFormatProvider>
            <CurrencyProvider>
              <InsforgeAuthProvider>
                <AccountViewProvider>
                  <AppearanceProvider>
                    <RouterProvider router={router} />
                  </AppearanceProvider>
                </AccountViewProvider>
              </InsforgeAuthProvider>
            </CurrencyProvider>
          </TokenFormatProvider>
        </LocaleProvider>
      </ThemeSchemaProvider>
    </React.StrictMode>,
  );
});
