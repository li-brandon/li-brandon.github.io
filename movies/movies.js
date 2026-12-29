// Adds the buttons that show one year of films. Without this script, every film shows.
const films = [...document.querySelectorAll(".films li")];
const years = new Set(films.map((film) => film.dataset.watched.slice(0, 4)).filter(Boolean));
const filter = document.querySelector("#years");

for (const year of ["All", ...[...years].sort().reverse()]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = year;
  button.setAttribute("aria-pressed", year === "All");
  button.addEventListener("click", () => {
    for (const other of filter.children) other.setAttribute("aria-pressed", other === button);
    for (const film of films) film.hidden = year !== "All" && !film.dataset.watched.startsWith(year);
  });
  filter.append(button);
}
filter.hidden = false;
