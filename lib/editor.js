// What the editor can do, independent of where the files are kept.
// A store provides list(), read(path), write(path, text, sha),
// remove(path, sha), writeImage(name, bytes) and removeImage(name).
import { createHash } from "node:crypto";
import { parse, serialize, slugify, SOCIALS } from "./content.js";

const FIXED = ["index.md", "about.md", "work.md", "who-am-i.md", "writing/index.md", "wiki/index.md"];
// Only Markdown files directly in content/, content/writing/ or content/wiki/.
const VALID = /^(?:(?:writing|wiki)\/)?[^./\\][^/\\]*\.md$/;

export class EditorError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(file) {
  if (typeof file !== "string" || !VALID.test(file)) throw new EditorError(400, "Invalid file name");
  return file;
}

// The card on the home page is the one page with a photo.
const CARD = "who-am-i.md";

// The editor sends a small JPEG it has already cropped and resized.
async function savePhoto(store, base64) {
  const bytes = Buffer.from(String(base64), "base64");
  if (bytes.length > 500_000 || bytes.subarray(0, 3).toString("hex") !== "ffd8ff")
    throw new EditorError(400, "The photo must be a JPEG under 500 KB");
  // A new name for each new photo, so browsers never show a stale one.
  const name = `photo-${createHash("sha1").update(bytes).digest("hex").slice(0, 12)}.jpg`;
  await store.writeImage(name, bytes);
  return `/images/${name}`;
}

// Only files this editor created are ever deleted.
const ownPhoto = (url) => /^\/images\/(photo-[0-9a-f]{12}\.jpg)$/.exec(url || "")?.[1];

// Accepts "github.com/name" as well as a full address; refuses anything that isn't a web link.
function webLink(value, label) {
  const text = String(value || "").trim();
  if (!text) return "";
  const url = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(url)) throw new EditorError(400, `The ${label} link is not a web address`);
  return url;
}

// A plain address only, so nothing extra can be slipped into the mailto: link.
function emailAddress(value) {
  const text = String(value || "").trim().replace(/^mailto:/i, "");
  if (text && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(text)) throw new EditorError(400, "The email address doesn't look right");
  return text;
}

export async function handle(store, { method, query = {}, body = {} }) {
  if (method === "GET" && !query.path) {
    return { files: (await store.list()).filter((f) => VALID.test(f)).sort() };
  }

  if (method === "GET") {
    const file = check(query.path);
    const { text, sha } = await store.read(file);
    const { data, body: content } = parse(text);
    return {
      path: file,
      sha,
      title: data.title || "",
      date: data.date || "",
      summary: data.summary || "",
      draft: data.draft === "true",
      photo: data.photo || "",
      ...Object.fromEntries(SOCIALS.map(([key]) => [key, data[key] || ""])),
      body: content.replace(/^\r?\n/, ""),
    };
  }

  if (method === "PUT") {
    const title = String(body.title || "").trim();
    if (!title) throw new EditorError(400, "A title is required");

    let file = body.path;
    let data = {};
    let oldPhoto = "";
    if (file) {
      check(file);
      if (!body.sha) throw new EditorError(400, "Missing version");
      data = parse((await store.read(file)).text).data; // keep fields the editor doesn't show
      oldPhoto = data.photo;
    } else {
      if (!["writing", "wiki"].includes(body.section)) throw new EditorError(400, "Choose writing or wiki");
      const slug = slugify(title).slice(0, 80);
      if (!slug || slug === "index") throw new EditorError(400, "Please choose a different title");
      file = check(`${body.section}/${slug}.md`);
    }

    // Checked before the photo is uploaded, so a bad link saves nothing.
    if (file === CARD) for (const [key, label] of SOCIALS) if (key in body) data[key] = key === "email" ? emailAddress(body[key]) : webLink(body[key], label);

    if (file === CARD && body.photoData) data.photo = await savePhoto(store, body.photoData);
    else if (file === CARD && body.removePhoto) data.photo = "";

    Object.assign(data, {
      title,
      date: body.date,
      summary: body.summary,
      draft: body.draft ? "true" : "",
    });
    const sha = await store.write(file, serialize(data, String(body.body || "")), body.path ? body.sha : undefined);
    const unused = file === CARD && oldPhoto !== data.photo && ownPhoto(oldPhoto);
    // The page is already saved, so a failed clean-up must not report a failed save.
    if (unused) await store.removeImage(unused).catch((error) => console.error("Old photo not deleted:", error.message));
    return { path: file, sha, photo: data.photo || "" };
  }

  if (method === "DELETE") {
    const file = check(body.path);
    if (FIXED.includes(file)) throw new EditorError(400, "This page is part of the site and can't be deleted");
    if (!body.sha) throw new EditorError(400, "Missing version");
    await store.remove(file, body.sha);
    return {};
  }

  throw new EditorError(405, "Method not allowed");
}
