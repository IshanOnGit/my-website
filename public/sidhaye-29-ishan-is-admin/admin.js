const $ = (id) => document.getElementById(id);
const form = $("form");
const fields = form.elements;
let page = null; // the page being edited
let dirty = false;
let crop = null; // a chosen photo not saved yet, with its position and zoom
let removePhoto = false;

function showPhoto(src) {
  crop = null;
  $("cropper").hidden = true;
  $("zoom").value = 1;
  $("preview").src = src || "";
  $("preview").hidden = !src;
  $("nophoto").hidden = Boolean(src);
  $("unphoto").hidden = !src;
}

// The square of the original picture that will be kept.
function draw() {
  const { image } = crop;
  const side = Math.min(image.width, image.height) / crop.zoom;
  crop.x = Math.min(Math.max(crop.x, side / 2), image.width - side / 2);
  crop.y = Math.min(Math.max(crop.y, side / 2), image.height - side / 2);
  crop.side = side;
  const context = $("crop").getContext("2d");
  context.fillStyle = "#fff"; // JPEG has no transparency
  context.fillRect(0, 0, 480, 480);
  context.drawImage(image, crop.x - side / 2, crop.y - side / 2, side, side, 0, 0, 480, 480);
}

// Redrawing on a canvas also drops hidden data such as location.
const cropped = () => $("crop").toDataURL("image/jpeg", 0.85);

// Move by a distance measured on screen.
function move(dx, dy) {
  if (!crop) return;
  const scale = crop.side / $("crop").clientWidth;
  crop.x -= dx * scale;
  crop.y -= dy * scale;
  dirty = true;
  draw();
}

$("pick").addEventListener("change", () =>
  run(async () => {
    const file = $("pick").files[0];
    if (!file) return;
    const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
      throw new Error("That file can't be read as a picture. Try a JPG or PNG.");
    });
    showPhoto("");
    crop = { image, zoom: 1, x: image.width / 2, y: image.height / 2 };
    removePhoto = false;
    dirty = true;
    $("cropper").hidden = false;
    $("nophoto").hidden = true;
    $("unphoto").hidden = false;
    draw();
    say("Position your photo, then press Save.");
  }),
);
$("zoom").addEventListener("input", () => {
  if (!crop) return;
  crop.zoom = Number($("zoom").value);
  draw();
});

let last = null; // where the pointer was while dragging
$("crop").addEventListener("pointerdown", (event) => {
  last = event;
  $("crop").setPointerCapture(event.pointerId);
});
$("crop").addEventListener("pointermove", (event) => {
  if (!last) return;
  move(event.clientX - last.clientX, event.clientY - last.clientY);
  last = event;
});
for (const type of ["pointerup", "pointercancel"]) $("crop").addEventListener(type, () => (last = null));
$("crop").addEventListener("keydown", (event) => {
  const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key];
  if (!step) return;
  event.preventDefault();
  move(...step);
});
$("unphoto").addEventListener("click", () => {
  removePhoto = true;
  dirty = true;
  $("pick").value = "";
  showPhoto("");
});

const LINKS = ["github", "instagram", "x", "linkedin", "email"];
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
  $("photo").hidden = $("links").hidden = page.path !== "who-am-i.md";
  for (const name of LINKS) fields[name].value = page[name] || "";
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
      const sent = Object.fromEntries(["title", "date", "summary", "body", ...LINKS].map((n) => [n, fields[n].value]));
      sent.draft = fields.draft.checked;
      const newPhoto = crop ? cropped() : "";
      const photo = { photoData: newPhoto.split(",")[1], removePhoto };
      const saved = await api("PUT", { body: { ...sent, ...photo, path: page.path, sha: page.sha, section: page.section } });
      Object.assign(page, sent, saved);
      removePhoto = false;
      $("pick").value = "";
      if (newPhoto) showPhoto(newPhoto);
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
