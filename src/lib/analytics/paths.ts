// Path helpers shared by the page-view recorder, `track` and the scrubber. Tiny and free of
// dependencies: they are part of the first-load bundle.

// The pathname of an absolute or relative URL, "" when it cannot be read. Percent-encoding and
// repeated slashes are undone so "/%61dmin" and "/admin//x" are seen as the admin area.
export function pathOf(url: string): string {
  try {
    const path = new URL(url, "https://site.invalid").pathname;
    return decodeURIComponent(path).replace(/\/{2,}/g, "/");
  } catch {
    return "";
  }
}

// True for /admin and anything under it, not for /administrators.
export function isAdminPath(path: string): boolean {
  return path === "/admin" || path.startsWith("/admin/");
}
