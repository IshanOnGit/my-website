// Reads and writes content/ in the GitHub repository. Every save is a commit.
import { EditorError } from "./editor.js";

export function githubStore({ repo, token, branch = "main" }) {
  async function call(file, { method = "GET", body } = {}) {
    const url = `https://api.github.com/repos/${repo}/contents/${file.split("/").map(encodeURIComponent).join("/")}`;
    const res = await fetch(method === "GET" ? `${url}?ref=${encodeURIComponent(branch)}` : url, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "site-editor",
      },
      body: body && JSON.stringify({ ...body, branch }),
    });
    if (res.ok) return res.json();
    if (res.status === 404) throw new EditorError(404, "Not found on GitHub");
    if (res.status === 409) throw new EditorError(409, "This page changed since you opened it. Copy your text, then reopen it.");
    if (res.status === 422 && method === "PUT") throw new EditorError(409, "A page with this name already exists");
    throw new EditorError(502, `GitHub refused the request (${res.status})`);
  }

  return {
    async list() {
      const folders = await Promise.all(
        ["", "writing/", "wiki/"].map(async (dir) => {
          const entries = await call(`content/${dir}`.replace(/\/$/, ""));
          return entries.filter((e) => e.type === "file").map((e) => dir + e.name);
        }),
      );
      return folders.flat();
    },
    async read(file) {
      const data = await call(`content/${file}`);
      return { text: Buffer.from(data.content, "base64").toString("utf8"), sha: data.sha };
    },
    async write(file, text, sha) {
      const data = await call(`content/${file}`, {
        method: "PUT",
        body: { message: `${sha ? "Update" : "Add"} ${file}`, content: Buffer.from(text).toString("base64"), sha },
      });
      return data.content.sha;
    },
    async writeImage(name, bytes) {
      const file = `public/images/${name}`;
      try {
        await call(file, { method: "PUT", body: { message: `Add photo ${name}`, content: bytes.toString("base64") } });
      } catch (error) {
        if (error.status !== 409) throw error;
        await call(file); // fine if this very photo was uploaded before; otherwise this throws
      }
    },
    async removeImage(name) {
      const file = `public/images/${name}`;
      const { sha } = await call(file);
      await call(file, { method: "DELETE", body: { message: `Delete photo ${name}`, sha } });
    },
    async remove(file, sha) {
      await call(`content/${file}`, { method: "DELETE", body: { message: `Delete ${file}`, sha } });
    },
  };
}
