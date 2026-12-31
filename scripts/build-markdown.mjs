#!/usr/bin/env node
/**
 * Generates per-page Markdown twins of every content page in build/ so
 * agents can fetch the docs as Markdown (issue #120, per-page Markdown
 * served by GitHub Pages at their natural URLs, e.g. /docs/getting-started.md
 * next to /docs/getting-started).
 *
 * For every page with a twin this script also:
 *   - injects <link rel="alternate" type="text/markdown" href="..."> into the
 *     built HTML so agents can discover the Markdown URL, and
 *   - appends a "## Markdown" section listing the twins to build/llms.txt.
 *
 * Run AFTER `docusaurus build` (it wipes build/), e.g.:
 *
 *   DOCUSAURUS_URL=https://developer.multipaz.org DOCUSAURUS_BASEURL=/ npm run build
 *   npm run build:markdown
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const TurndownService = require("turndown");
const { gfm } = require("turndown-plugin-gfm");
const { parse } = require("node-html-parser");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.join(ROOT, "build");

// Fallback origin used to absolutize relative links when a page has no
// canonical link (overridable with DOCUSAURUS_URL).
const DEFAULT_SITE_URL = process.env.DOCUSAURUS_URL || "https://developer.multipaz.org";

// Static asset / generated trees that hold no agent-readable content.
// kdocs/kdocs-extras are the Dokka API reference (hundreds of pages of
// signatures); agents get those from /llms-full.txt instead.
const SKIP_DIRS = new Set(["__md", "assets", "img", "kdocs", "kdocs-extras", "search"]);

// Noise inside <main>/<article> that should not end up in the Markdown.
const STRIP_SELECTORS = [
  "script",
  "style",
  "noscript",
  "button",
  ".theme-doc-sidebar-container",
  ".theme-doc-toc-mobile",
  ".table-of-contents",
  "nav.theme-doc-breadcrumbs",
  ".pagination-nav",
  ".hash-link",
  'a[class*="anchor"]',
  ".theme-doc-footer-edit-meta-row",
  ".clean-btn",
];

const yamlStr = (value) =>
  '"' + String(value ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ") + '"';

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* walk(path.join(dir, entry.name));
    } else if (entry.name.endsWith(".html")) {
      yield path.join(dir, entry.name);
    }
  }
}

// build/index.html -> "" | build/about/index.html -> "about"
// build/docs/index.html -> "docs" | build/404.html -> "404"
function routeOf(htmlPath) {
  let rel = path.relative(BUILD, htmlPath).split(path.sep).join("/");
  rel = rel.replace(/(^|\/)index\.html$/, "$1"); // drop index.html
  if (rel === "404.html") rel = "404";
  return rel.replace(/\.html$/, "").replace(/\/$/, "");
}

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
  hr: "---",
});
turndown.use(gfm);
turndown.remove(["script", "style", "noscript"]);

function pageToMarkdown(htmlPath, html) {
  const doc = parse(html, {
    comment: false,
    blockTextElements: { script: false, style: false, noscript: false, pre: true },
  });

  const title = doc.querySelector("title")?.text.trim();
  const description = doc
    .querySelector('meta[name="description"]')
    ?.getAttribute("content")
    ?.trim();
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute("href");

  const container = doc.querySelector("article") || doc.querySelector("main") || doc.querySelector("body");
  if (!container) return null;

  for (const selector of STRIP_SELECTORS) {
    for (const el of container.querySelectorAll(selector)) el.remove();
  }

  // Absolutize site-relative hrefs/srcs so links in the Markdown work for
  // agents that read the raw .md file. Skip hash anchors and protocol-relative
  // URLs; leave absolute and mailto:/tel:/data: URLs untouched.
  const origin = canonical ? new URL(canonical).origin : new URL(DEFAULT_SITE_URL).origin;
  let inner = container.outerHTML
    // site-root-relative: /docs/... -> https://developer.multipaz.org/docs/...
    .replace(/((?:href|src)=")(\/(?!\/)[^"#]*)(")/g, `$1${origin}$2$3`)
    // page-relative: kdocs/index.html -> https://developer.multipaz.org/kdocs/index.html
    .replace(
      /((?:href|src)=")((?!https?:|\/\/|#|mailto:|tel:|data:)[^"#\/][^"#]*)(")/g,
      `$1${origin}/$2$3`,
    );

  const body = turndown.turndown(inner).replace(/\n{3,}/g, "\n\n").trim();
  // Redirect stubs (plugin-client-redirects) and near-empty pages add noise.
  if (body.length < 80) return null;

  const route = routeOf(htmlPath);
  const url = canonical || `${origin}/${route ? route + "/" : ""}`;
  // Markdown URL of the twin: page URL with an .md suffix (the homepage twin
  // lives at /index.md).
  const mdUrl = url.endsWith("/") ? `${url}index.md` : `${url}.md`;
  const frontmatter = [
    "---",
    `title: ${yamlStr(title || route || "Multipaz")}`,
    `description: ${yamlStr(description || "")}`,
    `url: ${yamlStr(url)}`,
    `markdown_url: ${yamlStr(mdUrl)}`,
    "---",
    "",
  ].join("\n");

  return { route, mdUrl, title, markdown: `${frontmatter}${body}\n` };
}

if (!fs.existsSync(BUILD)) {
  console.error(`build/ not found at ${BUILD} - run \`npm run build\` first`);
  process.exit(1);
}

let written = 0;
let injected = 0;
let skipped = 0;
const twins = [];
for (const htmlPath of walk(BUILD)) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const result = pageToMarkdown(htmlPath, html);
  if (!result) {
    skipped++;
    continue;
  }

  // Write the twin next to the HTML page: build/docs/getting-started/index.html
  // -> build/docs/getting-started.md, served at /docs/getting-started.md.
  const mdPath = path.join(BUILD, result.route ? `${result.route}.md` : "index.md");
  fs.mkdirSync(path.dirname(mdPath), { recursive: true });
  fs.writeFileSync(mdPath, result.markdown);
  written++;
  if (result.route !== "404") twins.push(result);

  // Discoverability: point agents from the HTML page at its Markdown twin.
  const linkTag = `<link rel="alternate" type="text/markdown" href="${result.mdUrl}"/>`;
  if (!html.includes('type="text/markdown"')) {
    if (!/<\/head>/i.test(html)) continue;
    fs.writeFileSync(htmlPath, html.replace(/<\/head>/i, `${linkTag}\n</head>`));
    injected++;
  }
}

// List the per-page Markdown twins from llms.txt so agents that start there
// can go straight to a single guide instead of llms-full.txt.
const llmsPath = path.join(BUILD, "llms.txt");
if (fs.existsSync(llmsPath)) {
  let llms = fs.readFileSync(llmsPath, "utf8");
  if (!llms.includes("## Markdown")) {
    const section = [
      "",
      "## Markdown",
      "",
      "Per-page Markdown versions of the pages above; fetch a single page instead of the full dump. For any listed URL, the same path with an .md suffix also works.",
      "",
      ...twins.map((t) => `- [${t.title || t.route}](${t.mdUrl})`),
    ].join("\n");
    fs.writeFileSync(llmsPath, `${llms.replace(/\n*$/, "\n")}${section}\n`);
  }
}

console.log(
  `Markdown twins: ${written} written to build/, ${injected} alternate links injected, ${skipped} skipped (empty/redirect pages)`,
);
