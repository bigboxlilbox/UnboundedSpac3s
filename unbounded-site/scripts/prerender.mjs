// Unbounded Spac3s page pre-renderer
// Runs after "vite build" and the server build of src/App.jsx.
// Writes a finished HTML file for each main page (home, templates, services,
// about, nhs, starting-out) with its own title, description and full page text,
// so Google and AI search tools can read every page without running JavaScript.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import React from "react";
import { renderToString } from "react-dom/server";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const SSR = path.join(ROOT, "dist-ssr");
const SITE = "https://www.unboundedspac3s.com";

const entry = fs.readdirSync(SSR).find((f) => /^App\.(m?js)$/.test(f));
if (!entry) {
  console.error("[prerender] Server build of App.jsx not found in dist-ssr.");
  process.exit(1);
}
const mod = await import(pathToFileURL(path.join(SSR, entry)).href);
const App = mod.default;
const PAGES = mod.PAGES;
const FAQS = mod.FAQS || [];

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const template = fs.readFileSync(path.join(DIST, "index.html"), "utf8");

const swap = (html, re, value, label) => {
  const found = typeof re === "string" ? html.includes(re) : re.test(html);
  if (!found) console.warn(`[prerender] could not find ${label}`);
  return html.replace(re, value);
};

const faqLd = FAQS.length
  ? `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQS.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    }).replace(/</g, "\\u003c")}</script>`
  : "";

for (const [key, page] of Object.entries(PAGES)) {
  const url = SITE + page.path;
  const body = renderToString(React.createElement(App, { initialPage: key }));
  let html = template;
  html = swap(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`, "title");
  html = swap(html, /<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(page.desc)}" />`, "description");
  html = swap(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}" />`, "canonical");
  html = swap(html, /<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${esc(page.title)}" />`, "og:title");
  html = swap(html, /<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${esc(page.desc)}" />`, "og:description");
  html = swap(html, /<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${url}" />`, "og:url");
  html = swap(html, /<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${esc(page.title)}" />`, "twitter:title");
  html = swap(html, /<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${esc(page.desc)}" />`, "twitter:description");
  if (key === "home" && faqLd) html = html.replace("</head>", `${faqLd}\n</head>`);
  html = swap(html, '<div id="root"></div>', `<div id="root">${body}</div>`, "root");
  if (/[\u2013\u2014]/.test(body)) console.warn(`[prerender] ${key}: long dash found in page text`);
  const out = key === "home" ? "index.html" : page.path.replace(/^\//, "") + ".html";
  fs.writeFileSync(path.join(DIST, out), html);
}

fs.rmSync(SSR, { recursive: true, force: true });
console.log(`[prerender] Wrote ${Object.keys(PAGES).length} pages.`);
