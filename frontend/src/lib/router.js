export const ROUTES = ["/", "/collect", "/shop", "/words", "/quiz", "/talk", "/progress", "/done"];

export function parseHash(hash) {
  const raw = String(hash || "").replace(/^#/, "") || "/";
  const [pathPart, queryPart] = raw.split("?");
  const path = pathPart.startsWith("/") ? pathPart : `/${pathPart}`;
  const params = {};
  new URLSearchParams(queryPart || "").forEach((value, key) => {
    params[key] = value;
  });
  return { path: ROUTES.includes(path) ? path : "/", params };
}

export function href(path, params) {
  const query = params ? new URLSearchParams(params).toString() : "";
  return `#${path}${query ? `?${query}` : ""}`;
}

export function navigate(path, params) {
  const target = href(path, params);
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export function currentRoute() {
  return parseHash(window.location.hash);
}
