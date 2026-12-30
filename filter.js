// Adds the buttons that show one group of a list, on Movies, Webtoons, Anime, K-dramas and Shows. Without this script, everything shows.
const filter = document.querySelector("#filter");
if (filter) {
  const list = filter.dataset.list ? document.getElementById(filter.dataset.list) : document.querySelector(".films");
  const items = [...(list?.querySelectorAll("li") ?? [])];
  // Films group by the year watched, and the rest by their status.
  const group = ({ dataset }) => dataset.group ?? dataset.watched?.slice(0, 4);
  const groups = new Set(items.map(group).filter(Boolean));

  for (const name of ["All", ...[...groups].sort().reverse()]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.setAttribute("aria-pressed", name === "All");
    button.addEventListener("click", () => {
      for (const other of filter.children) other.setAttribute("aria-pressed", other === button);
      for (const item of items) item.hidden = name !== "All" && group(item) !== name;
    });
    filter.append(button);
  }
  if (groups.size) filter.hidden = false;
}
