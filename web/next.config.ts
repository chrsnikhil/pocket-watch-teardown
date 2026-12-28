import type { NextConfig } from "next";

/**
 * One codebase, two sites. SITE=desk builds the organisers' site from the files named *.desk.tsx and nothing else; without it
 * those files are not pages at all, so the public site holds no trace of the desk.
 */
const desk = process.env.SITE === "desk";
const database = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const dev = process.env.NODE_ENV === "development";
/** "pnpm preview" builds both sites a second time, for the made-up database on this computer, in folders of their own. */
const preview = process.env.PREVIEW === "1";
const folder = `.next${preview ? "-preview" : ""}${desk ? "-desk" : ""}`;

/**
 * What a page may load. Pages are prepared ahead of time, so Next's own inline scripts cannot carry a one-use number and
 * 'unsafe-inline' stays; everything else is limited to this site and its database. The watch model needs blob: and WebAssembly.
 */
const policy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  `connect-src 'self' blob: ${database} ${database.replace(/^http/, "ws")}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  pageExtensions: desk ? ["desk.tsx", "desk.ts"] : ["tsx", "ts"],
  distDir: process.env.VERCEL ? ".next" : folder,
  typescript: { tsconfigPath: desk ? "tsconfig.desk.json" : "tsconfig.json" }, // each site has its own list of routes
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: policy },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        // organisers open links typed by students; those sites must not learn where the desk is, and nor may search engines
        { key: "Referrer-Policy", value: desk ? "no-referrer" : "strict-origin-when-cross-origin" },
        ...(desk ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
      ],
    },
    // the watch weighs 6 MB: a device keeps it for a day instead of asking about each file on every visit
    ...["/watch/:file*", "/draco/:file*", "/brand/:file*", "/tracks/:file(.+\\.webp)"].map(
      (source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      }),
    ),
  ],
};

export default nextConfig;
