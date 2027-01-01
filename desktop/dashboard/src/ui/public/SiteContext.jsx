import { createContext } from "react";

// The public shell can also render in a standalone preview, without an identity.
export const SiteContext = createContext({ signedIn: false, hosted: false });
