// Shared by the site build and the editor.

// Keeps combining marks (\p{M}) so that titles in scripts such as Devanagari stay whole.
export const slugify = (s) =>
  s.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

// Profile links and email shown in the footer, kept on the home page card.
export const SOCIALS = [
  ["github", "GitHub"],
  ["instagram", "Instagram"],
  ["x", "X"],
  ["linkedin", "LinkedIn"],
  ["email", "Email"],
];

// Front matter is simple "key: value" lines between two --- lines.
export function parse(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const data = {};
  if (!match) return { data, body: raw };
  for (const line of match[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) data[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return { data, body: raw.slice(match[0].length) };
}

export function serialize(data, body) {
  const lines = Object.entries(data)
    .map(([key, value]) => [key, String(value ?? "").replace(/[\r\n]+/g, " ").trim()])
    .filter(([, value]) => value)
    // parse() removes one pair of surrounding quotes, so protect quotes that belong to the text.
    .map(([key, value]) => `${key}: ${/^(["']).*\1$/.test(value) ? `"${value}"` : value}`);
  return `---\n${lines.join("\n")}\n---\n\n${body.replace(/\r\n/g, "\n").trim()}\n`;
}
