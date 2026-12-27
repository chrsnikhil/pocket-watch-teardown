/** Where students go. The organisers' site has another address, so its messages must name this one. */
export const PUBLIC_SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3210").replace(
  /\/$/,
  "",
);
