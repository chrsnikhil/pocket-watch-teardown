/** Sends the browser to a path on this same site. The address stays relative, so it can never leave it. */
export const goTo = (path: `/${string}`) =>
  new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
