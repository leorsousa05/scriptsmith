import { useEffect, useState } from "react";

export type Route = { page: "overview" | "scripts" } | { page: "script"; key: string; node: string };

const ROUTE = /^#(overview|scripts|script\/(project|global)\/([^/]+)(?:\/([\d.]+))?)$/;

// Other hashes, such as the skip link, are not routes.
function parse(hash: string): Route | null {
  if (!hash) return { page: "overview" }; // Back to the address first opened
  const match = ROUTE.exec(hash);
  if (!match) return null;
  const [, path, scope, name, node = "0"] = match;
  if (scope) return { page: "script", key: `${scope}/${name}`, node };
  return { page: path as "overview" | "scripts" };
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash) ?? { page: "overview" });
  useEffect(() => {
    const change = () => setRoute((current) => parse(location.hash) ?? current);
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  return route;
}

/** Changes the route without a history entry, for selections that should not fill the Back button. */
export function replaceRoute(hash: string) {
  history.replaceState(null, "", hash);
  dispatchEvent(new HashChangeEvent("hashchange"));
}

// A cookie, not localStorage: each "scriptsmith ui" serves from a new port.
export function useTheme() {
  const [theme, setTheme] = useState(() => {
    const saved = /(?:^|; )theme=(light|dark)/.exec(document.cookie)?.[1];
    return saved ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.cookie = `theme=${next}; max-age=31536000; path=/; SameSite=Strict`;
    setTheme(next);
  };
  return [theme, toggle] as const;
}
