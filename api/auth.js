// Sign in with GitHub. Only the account whose id is ADMIN_GITHUB_ID gets a session.
import { randomBytes } from "node:crypto";
import { config, cookie, createSession, readCookie, SESSION_COOKIE, SESSION_SECONDS, STATE_COOKIE } from "../lib/session.js";

export default async function handler(req, res) {
  const { env, missing } = config();
  if (missing.length) return res.status(500).send(`The editor is not set up. Missing: ${missing.join(", ")}`);

  const redirect = (url, cookies) => {
    res.setHeader("set-cookie", cookies);
    res.setHeader("cache-control", "no-store");
    res.setHeader("location", url);
    res.status(302).end();
  };
  const { action, code, state } = req.query;

  if (action === "logout") return redirect("/", [cookie(SESSION_COOKIE, "", 0)]);

  if (!code) {
    const nonce = randomBytes(16).toString("hex");
    const query = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, state: nonce });
    return redirect(`https://github.com/login/oauth/authorize?${query}`, [cookie(STATE_COOKIE, nonce, 600)]);
  }

  if (!state || state !== readCookie(req, STATE_COOKIE)) return res.status(400).send("Sign-in expired. Open your editor page and try again.");

  const token = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
  }).then((r) => r.json());
  if (!token.access_token) return res.status(401).send("GitHub sign-in failed. Open your editor page and try again.");

  const user = await fetch("https://api.github.com/user", {
    headers: { authorization: `Bearer ${token.access_token}`, "user-agent": "site-editor" },
  }).then((r) => r.json());
  if (!user.id || String(user.id) !== String(env.ADMIN_GITHUB_ID))
    return res.status(403).send("This account is not allowed to edit this site.");

  redirect("/sidhaye-29-ishan-is-admin/", [
    cookie(SESSION_COOKIE, createSession(user.id, env.SESSION_SECRET), SESSION_SECONDS),
    cookie(STATE_COOKIE, "", 0),
  ]);
}
