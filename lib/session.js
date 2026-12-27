// A signed cookie that proves the owner signed in. Nothing is stored on the server.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "__Host-session";
export const STATE_COOKIE = "__Host-state";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export function config(env = process.env) {
  const names = ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "ADMIN_GITHUB_ID", "SESSION_SECRET", "GITHUB_TOKEN", "GITHUB_REPO"];
  const missing = names.filter((name) => !env[name]);
  if (env.SESSION_SECRET && env.SESSION_SECRET.length < 32) missing.push("SESSION_SECRET (at least 32 characters)");
  return { env, missing };
}

const sign = (value, secret) => createHmac("sha256", secret).update(value).digest("base64url");

export function createSession(id, secret, now = Date.now()) {
  const value = `${id}.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return `${value}.${sign(value, secret)}`;
}

export function isOwner(token, { ADMIN_GITHUB_ID, SESSION_SECRET }, now = Date.now()) {
  const [id, expires, signature, extra] = String(token || "").split(".");
  if (!signature || extra !== undefined) return false;
  const expected = Buffer.from(sign(`${id}.${expires}`, SESSION_SECRET));
  const given = Buffer.from(signature);
  return (
    given.length === expected.length &&
    timingSafeEqual(given, expected) &&
    id === String(ADMIN_GITHUB_ID) &&
    Number(expires) > now / 1000
  );
}

export function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function readCookie(req, name) {
  const found = String(req.headers.cookie || "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : "";
}
