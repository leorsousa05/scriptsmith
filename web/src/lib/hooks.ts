import { call } from "./api.ts";
import { useEffect, useState } from "react";
import { type Route, parseHash } from "./route.ts";

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash) ?? { page: "overview" });
  useEffect(() => {
    const change = () => setRoute((current) => parseHash(location.hash) ?? current);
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

/** What one address of the API answers; null until it does. */
export function useLoaded<T>(path: string, onError: (error: Error) => void): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    call<T>(path).then(setValue, onError);
  }, [path, onError]);
  return value;
}
