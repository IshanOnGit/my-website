// Turns the Markdown in content/ into a static site in dist/.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import { parse, slugify, SOCIALS } from "./lib/content.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, "content");
const out = path.join(root, "dist");

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function load() {
  const files = (await readdir(src, { recursive: true })).filter((f) => f.endsWith(".md"));
  const pages = [];
  for (const file of files) {
    const { data, body } = parse(await readFile(path.join(src, file), "utf8"));
    if (data.draft === "true") continue;
    const parts = file.replace(/\\/g, "/").replace(/\.md$/, "").split("/");
    const name = parts.at(-1);
    if (name === "index") parts.pop();
    else parts[parts.length - 1] = slugify(name);
    pages.push({
      body,
      title: data.title || name,
      date: data.date || "",
      summary: data.summary || "",
      photo: data.photo || "",
      data,
      section: parts.length > 1 ? parts[0] : "",
      url: parts.length ? `/${parts.join("/")}/` : "/",
      backlinks: new Set(),
    });
  }
  return pages;
}

export async function build() {
  const { default: config } = await import(`./site.config.js?t=${Date.now()}`);
  const pages = await load();
  // who-am-i.md is the card on the home page, not a page of its own.
  const cardIndex = pages.findIndex((p) => p.url === "/who-am-i/");
  const card = cardIndex < 0 ? null : pages.splice(cardIndex, 1)[0];

  // [[Page title]] or [[Page title|label]] links to any page by title or file name.
  const lookup = new Map();
  for (const page of pages) {
    lookup.set(slugify(page.title), page);
    lookup.set(page.url.split("/").filter(Boolean).at(-1) ?? "home", page);
  }

  let current;
  const marked = new Marked({
    extensions: [
      {
        name: "wikilink",
        level: "inline",
        start: (s) => s.indexOf("[["),
        tokenizer(s) {
          const m = s.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
          if (m) return { type: "wikilink", raw: m[0], target: m[1].trim(), label: (m[2] || m[1]).trim() };
        },
        renderer({ target, label }) {
          const page = lookup.get(slugify(target));
          if (!page) {
            console.warn(`Missing link [[${target}]] in ${current.url}`);
            return `<span class="missing" title="Not written yet">${esc(label)}</span>`;
          }
          if (page !== current) page.backlinks.add(current);
          return `<a href="${page.url}">${esc(label)}</a>`;
        },
      },
    ],
  });

  // Render every body first so that all backlinks are known.
  for (const page of pages) {
    current = page;
    page.html = marked.parse(page.body);
  }

  if (card) {
    current = pages.find((p) => p.url === "/") ?? card;
    card.html = marked.parse(card.body);
  }

  const portrait = (src) =>
    src
      ? `<img class="portrait" src="${esc(src)}" alt="Photo of ${esc(config.title)}" width="112" height="112">`
      : `<svg class="portrait" viewBox="0 0 24 24" role="img" aria-label="No photo yet"><circle cx="12" cy="9.5" r="4"/><path d="M4 22c.5-4.5 4-7 8-7s7.5 2.5 8 7"/></svg>`;

  const newestFirst = (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
  const inSection = (s) => pages.filter((p) => p.section === s);

  // "2027-01-01" is shown as "1 January 2027".
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const time = (value) => {
    const date = new Date(value);
    return `<time datetime="${esc(value)}">${esc(Number.isNaN(date.getTime()) ? value : day.format(date))}</time>`;
  };

  const list = (items, dated) =>
    `<ul class="list">${items
      .map(
        (p) =>
          `<li><a href="${p.url}">${esc(p.title)}</a>${dated && p.date ? time(p.date) : ""}${
            p.summary ? `<p>${esc(p.summary)}</p>` : ""
          }</li>`,
      )
      .join("")}</ul>`;

  // Simple line drawings, not the official logos.
  const icons = {
    github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3.1-.3 6.4-1.5 6.4-7A5.4 5.4 0 0 0 20 4.8 5 5 0 0 0 19.9 1S18.7.7 16 2.5a13.4 13.4 0 0 0-7 0C6.3.7 5.1 1 5.1 1A5 5 0 0 0 5 4.8a5.4 5.4 0 0 0-1.5 3.7c0 5.5 3.3 6.7 6.4 7a3.4 3.4 0 0 0-.9 2.6V22"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    x: '<path d="M3 3h5l13 18h-5zM3 21l7.5-7.8M13.5 10.8 21 3"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v6M8 7.5h.01M12 17v-6m0 2.5c0-3.3 4.5-3.3 4.5 0V17"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.500 6 8.500-6"/>',
  };
  const socials = SOCIALS.map(([key, label]) => {
    const svg = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`;
    const value = card?.data[key] || "";
    // An email opens the visitor's mail app, so it needs no new tab.
    if (key === "email" && value) return `<a href="mailto:${esc(value)}" aria-label="${label}" title="${label}">${svg}</a>`;
    const url = value;
    return url.startsWith("https://")
      ? `<a href="${esc(url)}" aria-label="${label}" title="${label}" target="_blank" rel="me noopener noreferrer">${svg}</a>`
      : `<span role="img" aria-label="${label} (no link yet)" title="${label} (no link yet)">${svg}</span>`;
  }).join("");

  const layout = (page, content) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.url === "/" ? esc(config.title) : `${esc(page.title)} · ${esc(config.title)}`}</title>
<meta name="description" content="${esc(page.summary || config.description)}">
<script>try{const v=localStorage.getItem("theme");if(v)document.documentElement.dataset.theme=v}catch{}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
<script src="/settings.js" defer></script>
<link rel="alternate" type="application/rss+xml" title="${esc(config.title)}" href="/feed.xml">
</head>
<body>
<header>
<a class="home" href="/">${esc(config.title)}</a>
<nav>${config.nav
    .map(([label, href]) => `<a href="${href}"${page.url.startsWith(href) ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("")}</nav>
</header>
<main>
${content}
</main>
<footer>
<span><span class="copyright">© ${new Date().getFullYear()} ${esc(config.title)} · </span><a href="/feed.xml">RSS</a></span>
<div class="socials">${socials}</div>
<div class="settings" hidden>
<button id="theme" class="switch" type="button" role="switch" aria-label="Dark mode">
<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></svg>
<span class="track"></span>
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>
</button>
</div>
</footer>
</body>
</html>
`;

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  if (existsSync(path.join(root, "public"))) await cp(path.join(root, "public"), out, { recursive: true });

  // Self-hosted fonts. Browsers only download one when a reader picks it.
  for (const [family, styles] of [
    ["inter", ["300", "300-italic", "600"]],
  ]) {
    const from = path.join(root, "node_modules", "@fontsource", family);
    const to = path.join(out, "fonts", family);
    await mkdir(path.join(to, "files"), { recursive: true });
    for (const style of styles) {
      const css = await readFile(path.join(from, `${style}.css`), "utf8");
      await writeFile(path.join(to, `${style}.css`), css);
      for (const [, file] of css.matchAll(/url\(\.\/(files\/[^)]+)\)/g)) await cp(path.join(from, file), path.join(to, file));
    }
  }

  for (const page of pages) {
    let content = `<article>${page.url === "/" ? "" : `<h1>${esc(page.title)}</h1>`}${
      page.date ? time(page.date) : ""
    }${page.html}</article>`;

    if (page.url === "/") {
      if (card) content = `<section class="card">${portrait(card.photo)}<div><h2>${esc(card.title)}</h2>${card.html}</div></section>` + content;
      const recent = inSection("writing").sort(newestFirst).slice(0, 5);
      if (recent.length) content += `<h2>Recent writing</h2>${list(recent, true)}`;
    }
    if (page.url === "/writing/") content += list(inSection("writing").sort(newestFirst), true);
    if (page.url === "/wiki/")
      content += list(inSection("wiki").sort((a, b) => a.title.localeCompare(b.title)), false);
    if (page.backlinks.size)
      content += `<aside><h2>Linked from</h2>${list([...page.backlinks], false)}</aside>`;

    const dir = path.join(out, page.url);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "index.html"), layout(page, content));
  }

  await writeFile(
    path.join(out, "404.html"),
    layout({ url: "/404", title: "Not found" }, `<h1>Not found</h1><p><a href="/">Back home</a></p>`),
  );

  const items = inSection("writing")
    .sort(newestFirst)
    .map(
      (p) =>
        `<item><title>${esc(p.title)}</title><link>${config.url}${p.url}</link><guid>${config.url}${p.url}</guid>${
          p.date ? `<pubDate>${new Date(p.date).toUTCString()}</pubDate>` : ""
        }<description>${esc(p.summary)}</description></item>`,
    )
    .join("");
  await writeFile(
    path.join(out, "feed.xml"),
    `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>${esc(config.title)}</title><link>${config.url}</link><description>${esc(config.description)}</description>${items}</channel></rss>`,
  );

  console.log(`Built ${pages.length} pages into dist/`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
