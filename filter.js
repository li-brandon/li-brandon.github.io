// Adds the buttons that show one group of a list, on Movies and Webtoons. Without this script, everything shows.
const items = [...document.querySelectorAll(".films li")];
// Films group by the year watched, and webtoons by their status.
const group = ({ dataset }) => dataset.group ?? dataset.watched.slice(0, 4);
const groups = new Set(items.map(group).filter(Boolean));
const filter = document.querySelector("#filter");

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
filter.hidden = false;
