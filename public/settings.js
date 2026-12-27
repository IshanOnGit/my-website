// Light/dark switch and font menu. Choices are remembered in the browser.
const root = document.documentElement;
const themeButton = document.getElementById("theme");
const fontSelect = document.getElementById("font");
const system = matchMedia("(prefers-color-scheme: dark)");

const save = (key, value) => {
  root.dataset[key] = value;
  try { localStorage.setItem(key, value); } catch {}
};
const isDark = () => (root.dataset.theme || (system.matches ? "dark" : "light")) === "dark";
const label = () => themeButton.setAttribute("aria-checked", String(isDark()));

themeButton.addEventListener("click", () => {
  save("theme", isDark() ? "light" : "dark");
  label();
});
fontSelect.addEventListener("change", () => save("font", fontSelect.value));
system.addEventListener("change", label);

fontSelect.value = root.dataset.font === "thin" ? "thin" : "baskerville";
label();
document.querySelector(".settings").hidden = false;
