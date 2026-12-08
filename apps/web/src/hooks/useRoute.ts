import { useCallback, useEffect, useState } from "react";

export type Route =
  | { page: "overview" }
  | { page: "monitors"; monitorId: string | null }
  | { page: "changes" };

const parse = (hash: string): Route => {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "monitors") return { page: "monitors", monitorId: parts[1] ?? null };
  if (parts[0] === "changes") return { page: "changes" };
  return { page: "overview" };
};

export const routeHref = (route: Route): string => {
  if (route.page === "monitors") return route.monitorId ? `#/monitors/${route.monitorId}` : "#/monitors";
  return `#/${route.page}`;
};

export const useRoute = () => {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((next: Route) => {
    window.location.hash = routeHref(next);
  }, []);

  return { route, navigate };
};
