// Light/dark switch. The choice is remembered in the browser.
const root = document.documentElement;
const themeButton = document.getElementById("theme");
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
system.addEventListener("change", label);

label();
document.querySelector(".settings").hidden = false;
