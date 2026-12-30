// Loaded in the <head> of every page, so a saved theme is in place before the page draws.
{
  const root = document.documentElement;
  const system = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") root.dataset.theme = saved;
  } catch {
    // Storage is blocked, so the page follows the device.
  }

  if (location.protocol === "http:" || location.protocol === "https:") {
    const analytics = document.createElement("script");
    analytics.dataset.goatcounter = "https://bli0706.goatcounter.com/count";
    analytics.async = true;
    analytics.src = "https://gc.zgo.at/count.js";
    document.head.append(analytics);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme");
    button.hidden = false;
    button.addEventListener("click", () => {
      const next = (root.dataset.theme ?? system()) === "dark" ? "light" : "dark";
      // Choosing what the device already uses goes back to following the device.
      if (next === system()) delete root.dataset.theme;
      else root.dataset.theme = next;
      try {
        if (next === system()) localStorage.removeItem("theme");
        else localStorage.setItem("theme", next);
      } catch {
        // The choice lasts for this page only.
      }
    });
  });
}
