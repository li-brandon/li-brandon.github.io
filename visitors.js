// Shows the site's unique visitor count from GoatCounter in the home page footer.

/** Parse a GoatCounter formatted count string (e.g. "1,234") into a non-negative integer, or null. */
export function parseVisitorCount(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  if (typeof value !== "string") return null;
  const digits = value.replace(/[\s,.\u00a0\u202f]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const count = Number(digits);
  return Number.isSafeInteger(count) ? count : null;
}

/** Format a unique visitor count for the home page footer. */
export function formatVisitors(count) {
  return `${count.toLocaleString("en-US")} unique ${count === 1 ? "visitor" : "visitors"}`;
}

if (typeof document !== "undefined") {
  const output = document.getElementById("visitors");
  const footer = output?.closest("footer");
  const endpoint = output?.dataset.goatcounter;

  if (output && footer && endpoint) {
    fetch(endpoint)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const count = parseVisitorCount(data?.count);
        if (count === null) return;
        output.textContent = formatVisitors(count);
        footer.hidden = false;
      })
      .catch(() => {
        // Blocked or offline; leave the footer hidden.
      });
  }
}
