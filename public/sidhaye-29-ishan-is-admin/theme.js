// Use the theme and font chosen on the site.
try {
  for (const key of ["theme", "font"]) {
    const value = localStorage.getItem(key);
    if (value) document.documentElement.dataset[key] = value;
  }
} catch {}
