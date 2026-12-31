#!/usr/bin/env node
/**
 * Assembles a Build Output API v3 directory (.vercel/output) from the static
 * site in build/, so the site can be deployed to Vercel without Vercel running
 * the build itself (the build needs JDK + Dokka and lives in GitHub Actions):
 *
 *   npx vercel deploy --prebuilt           # preview
 *   npx vercel deploy --prebuilt --prod    # production
 *
 * Routing serves Markdown twins (written next to the HTML pages by
 * scripts/build-markdown.mjs, e.g. build/docs/getting-started.md) to requests
 * with `Accept: text/markdown`, and the normal HTML to everyone else, on the
 * same URL:
 *
 *   curl -H 'Accept: text/markdown' https://.../docs/getting-started/
 *   curl -H 'Accept: text/html'     https://.../docs/getting-started/
 *
 * Notes on the rules:
 * - config.json (Build Output API v3) supports only `version`, `routes`,
 *   `images`, `wildcard`, `overrides`, `cache`, `framework`, `crons`, ... -
 *   there is NO top-level `headers`/`rewrites` (those exist only in
 *   vercel.json). Header rules are therefore expressed as `routes` entries
 *   with `continue: true`; rewrite rules end routing when matched.
 * - `src` is PCRE-compatible, so negative lookaheads are available.
 * - The last path rule uses /([^.]*) so requests for real files that contain a
 *   dot (llms.txt, robots.txt, sitemap.xml, images, assets) never match and are
 *   served from the filesystem untouched.
 * - Vercel serves `.md` files as `text/markdown; charset=utf-8` by default, so
 *   no explicit Content-Type override is needed.
 * - A missing <path>.md twin just falls through to Vercel's default 404
 *   (HTML). A Markdown 404 body needs one small function (approach B) - not
 *   part of this static setup.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.join(ROOT, "build");
const OUTPUT = path.join(ROOT, ".vercel", "output");
const STATIC = path.join(OUTPUT, "static");

const ACCEPT_MARKDOWN = [
  { type: "header", key: "accept", value: "(?i).*text/markdown.*" },
];

const config = {
  version: 3,
  routes: [
    // Response headers for every non-asset response. `continue: true` lets
    // routing proceed after applying them. Vary is only honoured together
    // with a caching directive (s-maxage); deployments are immutable, so a
    // long TTL is safe. The probe header confirms which config is live.
    {
      src: "/((?!assets/).*)",
      headers: {
        Vary: "Accept",
        "Cache-Control": "public, max-age=0, s-maxage=31536000",
        "CDN-Cache-Control": "s-maxage=31536000",
      },
      continue: true,
    },
    // Content-hashed assets: immutable in the browser.
    {
      src: "/assets/(.*)",
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
      continue: true,
    },
    // Requests for the .md twins themselves (e.g. /docs/getting-started.md,
    // /index.md) hit the filesystem: paths with a dot never match the rewrite
    // rules below, and Vercel serves .md as `text/markdown; charset=utf-8`.
    // Markdown content negotiation: /, /about/, /docs/foo/ ...
    { src: "/", has: ACCEPT_MARKDOWN, dest: "/index.md" },
    { src: "/((?!assets/).+?)/", has: ACCEPT_MARKDOWN, dest: "/$1.md" },
    // ...and /about, /docs/foo (no trailing slash). [^.] keeps real files
    // (llms.txt etc.) out of the rewrite.
    { src: "/([^.]*)", has: ACCEPT_MARKDOWN, dest: "/$1.md" },
    // Everything else (HTML pages, assets, /llms.txt, /robots.txt,
    // /sitemap.xml, /kdocs) comes from the static output.
    { handle: "filesystem" },
  ],
};

if (!fs.existsSync(BUILD)) {
  console.error(`build/ not found at ${BUILD} - run \`npm run build\` first`);
  process.exit(1);
}

fs.rmSync(OUTPUT, { recursive: true, force: true });
fs.mkdirSync(STATIC, { recursive: true });
fs.cpSync(BUILD, STATIC, { recursive: true });
fs.writeFileSync(
  path.join(OUTPUT, "config.json"),
  JSON.stringify(config, null, 2) + "\n",
);

let files = 0;
let bytes = 0;
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else {
      files++;
      bytes += fs.statSync(full).size;
    }
  }
};
walk(STATIC);

console.log(
  `Vercel output ready: .vercel/output (${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MB)`,
);
console.log("Deploy with: npx vercel deploy --prebuilt   (add --prod for production)");
