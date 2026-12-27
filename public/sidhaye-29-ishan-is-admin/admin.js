const $ = (id) => document.getElementById(id);
const form = $("form");
const fields = form.elements;
let page = null; // the page being edited
let dirty = false;
let newPhoto = ""; // a chosen photo not saved yet, as a data: URL
let removePhoto = false;

function showPhoto(src) {
  $("preview").src = src || "";
  $("preview").hidden = !src;
  $("nophoto").hidden = Boolean(src);
  $("unphoto").hidden = !src;
}

// Crop to a square and shrink. Redrawing also drops hidden data such as location.
async function shrink(file) {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("That file can't be read as a picture. Try a JPG or PNG.");
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(side, 480);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

$("pick").addEventListener("change", () =>
  run(async () => {
    const file = $("pick").files[0];
    if (!file) return;
    newPhoto = await shrink(file);
    removePhoto = false;
    dirty = true;
    showPhoto(newPhoto);
    say("Photo ready. Press Save to keep it.");
  }),
);
$("unphoto").addEventListener("click", () => {
  newPhoto = "";
  removePhoto = true;
  dirty = true;
  $("pick").value = "";
  showPhoto("");
});

const say = (text) => ($("status").textContent = text);
const show = (view) => {
  for (const id of ["signin", "files", "form"]) $(id).hidden = id !== view;
};

async function api(method, { path, body } = {}) {
  const res = await fetch(`/api/content${path ? `?path=${encodeURIComponent(path)}` : ""}`, {
    method,
    headers: { "content-type": "application/json", "x-editor": "1" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  // Signed out while writing: keep the form so that nothing is lost.
  if (res.status === 401 && form.hidden) show("signin");
  throw new Error(res.status === 401 ? "Please sign in (open this page in a new tab, then save again)." : data.error || `Error ${res.status}`);
}

const leave = () => !dirty || confirm("Discard your unsaved changes?");

async function list() {
  const { files } = await api("GET");
  const groups = [
    ["Writing", files.filter((f) => f.startsWith("writing/") && f !== "writing/index.md")],
    ["Wiki", files.filter((f) => f.startsWith("wiki/") && f !== "wiki/index.md")],
    ["Pages", files.filter((f) => !f.includes("/") || f.endsWith("/index.md"))],
  ];
  $("files").replaceChildren(
    ...groups.flatMap(([name, items]) => {
      const heading = document.createElement("h2");
      heading.textContent = name;
      const ul = document.createElement("ul");
      ul.className = "list";
      for (const file of items) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = file.replace(/\.md$/, "");
        button.onclick = () => run(() => open(file));
        const li = document.createElement("li");
        li.append(button);
        ul.append(li);
      }
      return [heading, ul];
    }),
  );
  $("actions").hidden = false;
  dirty = false;
  show("files");
}

function edit(next) {
  page = next;
  $("heading").textContent = page.path ? page.path.replace(/\.md$/, "") : `New ${page.section === "writing" ? "post" : "note"}`;
  for (const name of ["title", "date", "summary", "body"]) fields[name].value = page[name] || "";
  fields.draft.checked = Boolean(page.draft);
  $("date").hidden = !(page.section === "writing" || page.path?.startsWith("writing/") || page.date);
  $("delete").hidden = !page.path || page.path === "who-am-i.md";
  $("photo").hidden = page.path !== "who-am-i.md";
  newPhoto = "";
  removePhoto = false;
  $("pick").value = "";
  showPhoto(page.photo);
  dirty = false;
  show("form");
}

const open = async (path) => edit(await api("GET", { path }));

async function run(task) {
  say("");
  try {
    await task();
  } catch (error) {
    say(error.message);
  }
}

form.addEventListener("input", () => (dirty = true));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    const button = event.submitter;
    button.disabled = true;
    say("Saving…");
    try {
      const sent = Object.fromEntries(["title", "date", "summary", "body"].map((n) => [n, fields[n].value]));
      sent.draft = fields.draft.checked;
      const photo = { photoData: newPhoto.split(",")[1], removePhoto };
      const saved = await api("PUT", { body: { ...sent, ...photo, path: page.path, sha: page.sha, section: page.section } });
      Object.assign(page, sent, saved);
      newPhoto = "";
      removePhoto = false;
      $("pick").value = "";
      $("heading").textContent = page.path.replace(/\.md$/, "");
      $("delete").hidden = page.path === "who-am-i.md";
      // Stay "unsaved" if you kept typing while it was saving.
      dirty = fields.body.value !== sent.body || fields.title.value !== sent.title;
      say(
        sent.draft
          ? "Saved successfully as a draft. Untick Draft and save again to publish it."
          : location.hostname === "localhost" ? "Saved successfully. Refresh the site to see it." : "Saved successfully. The site updates in a minute or two.",
      );
    } finally {
      button.disabled = false;
    }
  });
});

for (const button of document.querySelectorAll("[data-new]")) {
  button.addEventListener("click", () => {
    if (!leave()) return;
    say("");
    const section = button.dataset.new;
    edit({ section, date: section === "writing" ? new Date().toLocaleDateString("en-CA") : "", draft: true });
  });
}
$("back").addEventListener("click", () => leave() && run(list));
$("delete").addEventListener("click", () => {
  if (!confirm(`Delete "${page.title}"?`)) return;
  run(async () => {
    await api("DELETE", { body: { path: page.path, sha: page.sha } });
    await list();
    say("Deleted.");
  });
});
addEventListener("beforeunload", (event) => dirty && event.preventDefault());

// On your own computer there is nothing to sign out of.
if (["localhost", "127.0.0.1"].includes(location.hostname)) $("logout").hidden = true;
run(list);
