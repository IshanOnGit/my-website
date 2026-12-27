// What the editor can do, independent of where the files are kept.
// A store provides list(), read(path), write(path, text, sha) and remove(path, sha).
import { parse, serialize, slugify } from "./content.js";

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
      body: content.replace(/^\r?\n/, ""),
    };
  }

  if (method === "PUT") {
    const title = String(body.title || "").trim();
    if (!title) throw new EditorError(400, "A title is required");

    let file = body.path;
    let data = {};
    if (file) {
      check(file);
      if (!body.sha) throw new EditorError(400, "Missing version");
      data = parse((await store.read(file)).text).data; // keep fields the editor doesn't show
    } else {
      if (!["writing", "wiki"].includes(body.section)) throw new EditorError(400, "Choose writing or wiki");
      const slug = slugify(title).slice(0, 80);
      if (!slug || slug === "index") throw new EditorError(400, "Please choose a different title");
      file = check(`${body.section}/${slug}.md`);
    }

    Object.assign(data, {
      title,
      date: body.date,
      summary: body.summary,
      draft: body.draft ? "true" : "",
    });
    const sha = await store.write(file, serialize(data, String(body.body || "")), body.path ? body.sha : undefined);
    return { path: file, sha };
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
