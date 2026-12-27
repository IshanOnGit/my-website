import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import auth from "../api/auth.js";
import content from "../api/content.js";
import { parse, serialize, slugify } from "../lib/content.js";
import { handle } from "../lib/editor.js";
import { localStore } from "../lib/local-store.js";
import { createSession, isOwner } from "../lib/session.js";

Object.assign(process.env, {
  GITHUB_CLIENT_ID: "client",
  GITHUB_CLIENT_SECRET: "secret",
  ADMIN_GITHUB_ID: "42",
  SESSION_SECRET: "x".repeat(40),
  GITHUB_TOKEN: "token",
  GITHUB_REPO: "owner/repo",
});

const response = () => ({
  code: 0,
  headers: {},
  setHeader(k, v) { this.headers[k] = v; },
  status(c) { this.code = c; return this; },
  send(b) { this.body = b; },
  json(b) { this.body = b; },
  end() {},
});

test("front matter round trip and slugs", () => {
  const data = { title: '"Quoted"', summary: "a: b" };
  assert.deepEqual(parse(serialize(data, "text")).data, data);
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("माझे विचार"), "माझे-विचार");
});

test("sessions reject forgery, expiry and other accounts", () => {
  const env = process.env;
  const good = createSession("42", env.SESSION_SECRET);
  assert.ok(isOwner(good, env));
  assert.ok(!isOwner(good + "x", env));
  assert.ok(!isOwner(createSession("7", env.SESSION_SECRET), env));
  assert.ok(!isOwner(createSession("42", "wrong".repeat(8)), env));
  assert.ok(!isOwner(createSession("42", env.SESSION_SECRET, 0), env));
  assert.ok(!isOwner("", env));
});

test("API refuses visitors and cross-site writes", async () => {
  let res = response();
  await content({ method: "GET", query: {}, headers: {} }, res);
  assert.equal(res.code, 401);
  res = response();
  const cookie = `__Host-session=${createSession("42", process.env.SESSION_SECRET)}`;
  await content({ method: "PUT", query: {}, headers: { cookie } }, res);
  assert.equal(res.code, 403);
});

test("sign-in only admits the owner and checks state", async (t) => {
  let id = 7;
  t.mock.method(globalThis, "fetch", async (url) => ({
    json: async () => (url.includes("access_token") ? { access_token: "t" } : { id }),
  }));
  const request = { query: { code: "c", state: "s" }, headers: { cookie: "__Host-state=s" } };

  let res = response();
  await auth(request, res);
  assert.equal(res.code, 403);

  id = 42;
  res = response();
  await auth(request, res);
  assert.equal(res.code, 302);
  assert.match(res.headers["set-cookie"][0], /__Host-session=42\./);

  res = response();
  await auth({ query: { code: "c", state: "other" }, headers: request.headers }, res);
  assert.equal(res.code, 400);
});

test("the card photo is checked, saved and removed", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "site-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = localStore(path.join(root, "content"), path.join(root, "public"));
  const sha = await store.write("who-am-i.md", serialize({ title: "Who am I?" }, "hi"));
  const put = (extra) => handle(store, { method: "PUT", body: { path: "who-am-i.md", sha, title: "Who am I?", body: "hi", ...extra } });

  await assert.rejects(put({ photoData: Buffer.from("<svg/>").toString("base64") }), { status: 400 });

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const saved = await put({ photoData: jpeg.toString("base64") });
  assert.match(saved.photo, /^\/images\/photo-[0-9a-f]{12}\.jpg$/);
  assert.deepEqual(await readFile(path.join(root, "public", saved.photo)), jpeg);

  const second = await put({ sha: saved.sha, photoData: Buffer.from([0xff, 0xd8, 0xff, 0, 0xd9]).toString("base64") });
  await assert.rejects(readFile(path.join(root, "public", saved.photo)), { code: "ENOENT" });

  const removed = await put({ sha: second.sha, removePhoto: true });
  assert.equal(removed.photo, "");
  await assert.rejects(readFile(path.join(root, "public", second.photo)), { code: "ENOENT" });
});

test("profile links are tidied, and unsafe ones refused", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "site-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = localStore(path.join(root, "content"), path.join(root, "public"));
  const sha = await store.write("who-am-i.md", serialize({ title: "Who am I?" }, "hi"));
  const put = (extra) => handle(store, { method: "PUT", body: { path: "who-am-i.md", sha, title: "Who am I?", ...extra } });

  await assert.rejects(put({ github: "javascript:alert(1)" }), { status: 400 });
  await put({ github: "github.com/someone" });
  const saved = await handle(store, { method: "GET", query: { path: "who-am-i.md" } });
  assert.equal(saved.github, "https://github.com/someone");

  await assert.rejects(put({ sha: saved.sha, email: "a@b.com?bcc=c@d.com" }), { status: 400 });
  await put({ sha: saved.sha, email: "mailto:someone@example.com" });
  assert.equal((await handle(store, { method: "GET", query: { path: "who-am-i.md" } })).email, "someone@example.com");
});

test("create, edit, conflict and delete", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "site-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = localStore(dir);
  const put = (body) => handle(store, { method: "PUT", body });

  const made = await put({ section: "wiki", title: "My Idea", body: "one", draft: true });
  assert.equal(made.path, "wiki/my-idea.md");
  await assert.rejects(put({ section: "wiki", title: "My Idea" }), { status: 409 });

  await put({ ...made, title: "My Idea", body: "two" });
  assert.match(await readFile(path.join(dir, made.path), "utf8"), /two/);
  await assert.rejects(put({ ...made, title: "My Idea", body: "stale" }), { status: 409 });

  await assert.rejects(handle(store, { method: "GET", query: { path: "../secret.md" } }), { status: 400 });
  await assert.rejects(handle(store, { method: "DELETE", body: { path: "about.md", sha: "x" } }), { status: 400 });

  const { sha } = await handle(store, { method: "GET", query: { path: made.path } });
  await handle(store, { method: "DELETE", body: { path: made.path, sha } });
  assert.deepEqual((await handle(store, { method: "GET" })).files, []);
});
