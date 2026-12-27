// Reads and writes the files on this computer. Used only by the local preview.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { EditorError } from "./editor.js";

const hash = (text) => createHash("sha1").update(text).digest("hex");

export function localStore(dir, publicDir = path.join(dir, "..", "public")) {
  const full = (file) => path.join(dir, file);

  async function read(file) {
    try {
      const text = await readFile(full(file), "utf8");
      return { text, sha: hash(text) };
    } catch (error) {
      if (error.code === "ENOENT") throw new EditorError(404, "Page not found");
      throw error;
    }
  }

  async function unchanged(file, sha) {
    if ((await read(file)).sha !== sha)
      throw new EditorError(409, "This page changed since you opened it. Copy your text, then reopen it.");
  }

  return {
    read,
    async list() {
      return (await readdir(dir, { recursive: true })).map((f) => f.replace(/\\/g, "/"));
    },
    async write(file, text, sha) {
      if (sha) await unchanged(file, sha);
      await mkdir(path.dirname(full(file)), { recursive: true });
      try {
        await writeFile(full(file), text, { flag: sha ? "w" : "wx" });
      } catch (error) {
        if (error.code === "EEXIST") throw new EditorError(409, "A page with this name already exists");
        throw error;
      }
      return hash(text);
    },
    async writeImage(name, bytes) {
      await mkdir(path.join(publicDir, "images"), { recursive: true });
      await writeFile(path.join(publicDir, "images", name), bytes);
    },
    async removeImage(name) {
      await unlink(path.join(publicDir, "images", name));
    },
    async remove(file, sha) {
      await unchanged(file, sha);
      await unlink(full(file));
    },
  };
}
