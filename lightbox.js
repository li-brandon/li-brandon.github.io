// Opens a linked photo over the page. Without this script, the link opens the picture file.
const dialog = document.createElement("dialog");
dialog.className = "lightbox";
dialog.innerHTML = `
  <img alt="">
  <div>
    <p></p>
    <nav aria-label="Photos">
      <button class="pill" type="button">Previous</button>
      <button class="pill" type="button">Next</button>
      <button class="pill" type="button">Close</button>
    </nav>
  </div>`;
document.body.append(dialog);

const image = dialog.querySelector("img");
const caption = dialog.querySelector("p");
const [previous, next, close] = dialog.querySelectorAll("button");

/** The photos that share a grid with the open one, and which of them is open. */
let group = [];
let index = 0;

function show(to) {
  index = to;
  const picture = group[index].querySelector("img");
  image.src = group[index].href;
  image.alt = picture.alt;
  caption.textContent = group.length > 1 ? `${picture.alt} (${index + 1} of ${group.length})` : picture.alt;
  previous.disabled = index === 0;
  next.disabled = index === group.length - 1;
}

const step = (by) => group[index + by] && show(index + by);

document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a.photo");
  // A click with a modifier key still opens the file in a new tab.
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  group = [...link.parentElement.querySelectorAll("a.photo")];
  show(group.indexOf(link));
  dialog.showModal();
  close.focus();
});

previous.addEventListener("click", () => step(-1));
next.addEventListener("click", () => step(1));
close.addEventListener("click", () => dialog.close());
// A click on the dark area around the photo closes it.
dialog.addEventListener("click", (event) => event.target === dialog && dialog.close());
dialog.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") step(-1);
  if (event.key === "ArrowRight") step(1);
});

// A sideways swipe moves between photos. A pinch, or a drag across a zoomed photo, doesn't.
let down = null;
dialog.addEventListener(
  "touchstart",
  ({ touches }) => (down = touches.length === 1 && visualViewport.scale <= 1.01 ? { x: touches[0].clientX, y: touches[0].clientY } : null),
  { passive: true },
);
dialog.addEventListener("touchend", ({ changedTouches: [touch] }) => {
  if (!down) return;
  const [x, y] = [touch.clientX - down.x, touch.clientY - down.y];
  down = null;
  if (Math.abs(x) >= 40 && Math.abs(x) >= Math.abs(y) * 1.5) step(x < 0 ? 1 : -1);
});
dialog.addEventListener("touchcancel", () => (down = null));
