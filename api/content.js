// The editor's API. Every request must come from the signed-in owner.
import { EditorError, handle } from "../lib/editor.js";
import { githubStore } from "../lib/github-store.js";
import { config, isOwner, readCookie, SESSION_COOKIE } from "../lib/session.js";

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  const { env, missing } = config();
  if (missing.length) return res.status(500).json({ error: `The editor is not set up. Missing: ${missing.join(", ")}` });
  if (!isOwner(readCookie(req, SESSION_COOKIE), env)) return res.status(401).json({ error: "Please sign in" });
  // Other websites can't add this header, so they can't make changes on your behalf.
  if (req.method !== "GET" && req.headers["x-editor"] !== "1") return res.status(403).json({ error: "Forbidden" });

  try {
    const store = githubStore({ repo: env.GITHUB_REPO, token: env.GITHUB_TOKEN, branch: env.GITHUB_BRANCH || "main" });
    res.status(200).json(await handle(store, { method: req.method, query: req.query, body: req.body || {} }));
  } catch (error) {
    if (!(error instanceof EditorError)) console.error(error);
    res.status(error.status || 500).json({ error: error instanceof EditorError ? error.message : "Something went wrong" });
  }
}
