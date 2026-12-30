/** Galaxi's companion only runs on Windows, so Macs get their own first page. */
export function onMac({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator) {
  // An iPad describes itself as a Mac, but it has a touchscreen.
  return /Macintosh/.test(userAgent) && !maxTouchPoints;
}
