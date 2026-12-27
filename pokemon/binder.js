// The binder: pages of nine pockets that turn, and a closer look at any card.

const PER_PAGE = 9;
/** Matches the .fly transition in binder.css. */
const FLIGHT_MS = 460;

const binder = document.getElementById("binder");
const twoPages = matchMedia("(min-width: 48rem)");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** The card's scan, or its name where there is no scan to show. */
function scan(card, src) {
  const label = () => el("span", "no-scan", el("b", "", card.name), `${card.set} ${card.number}`);
  if (!src) return label();
  const image = el("img", "scan");
  image.alt = "";
  image.draggable = false;
  image.addEventListener("error", () => image.replaceWith(label()));
  image.src = src;
  return image;
}

/* A card, opened */

const viewer = el("dialog", "viewer");
viewer.innerHTML = `
  <div class="veil"></div>
  <div class="fly"><div class="tilt"></div></div>
  <div class="about">
    <img class="logo" alt="" hidden>
    <h2></h2>
    <dl>
      <dt>Set</dt><dd></dd>
      <dt>Card</dt><dd></dd>
      <dt>Artist</dt><dd></dd>
    </dl>
    <p class="note"></p>
    <button class="pill" type="button">Close</button>
  </div>`;
document.body.append(viewer);

const fly = viewer.querySelector(".fly");
const tilt = viewer.querySelector(".tilt");
const logo = viewer.querySelector(".logo");
const note = viewer.querySelector(".note");
const [setName, number, artist] = viewer.querySelectorAll("dd");
const join = (...parts) => parts.filter(Boolean).join(", ");

/** The pocket that the open card lifted out of, and returns to. */
let slot = null;
let opened = false;
let pointer = null;
let frame = 0;
let closing = 0;

function moveToSlot() {
  const from = slot.getBoundingClientRect();
  fly.style.transform = `translate(${from.left - fly.offsetLeft}px, ${from.top - fly.offsetTop}px) scale(${from.width / fly.offsetWidth})`;
}

function glare(x, y) {
  return `radial-gradient(circle at ${50 - x * 60}% ${40 - y * 60}%, #fff 0, #fff6 22%, #0000 48%, #0007 100%)`;
}

/** The card rocks slowly on its own, and follows the pointer when there is one. */
function rock() {
  const [shine, ...foils] = tilt.querySelectorAll("i");
  let previous = performance.now();
  let clock = 0;
  let x = 0;
  let y = 0;
  const tick = (now) => {
    const elapsed = Math.min(50, now - previous) / 1000;
    previous = now;
    if (!pointer) clock += elapsed;
    const target = !opened ? { x: 0, y: 0 } : (pointer ?? { x: Math.sin(clock * 1.25) * 0.8, y: Math.sin(clock * 0.85 + 0.6) * 0.45 });
    const ease = 1 - Math.exp(-elapsed * (opened ? 4.7 : 13));
    x += (target.x - x) * ease;
    y += (target.y - y) * ease;
    tilt.style.transform = `rotateX(${-y * 15}deg) rotateY(${x * 24}deg)`;
    shine.style.background = glare(x, y);
    for (const foil of foils) foil.style.backgroundPosition = `${50 + x * 50}% ${50 + y * 50}%`;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

function settle() {
  clearTimeout(closing);
  cancelAnimationFrame(frame);
  if (slot) slot.style.visibility = "";
}

function open(card, from) {
  settle();
  slot = from;
  pointer = null;

  viewer.setAttribute("aria-label", card.name);
  viewer.querySelector("h2").textContent = card.name;
  setName.textContent = join(card.set, card.year);
  number.textContent = join(card.number, card.rarity);
  artist.textContent = card.artist ?? "Unknown";
  note.textContent = card.note ?? "";
  note.hidden = !card.note;
  logo.hidden = true;
  logo.onload = () => (logo.hidden = false);
  if (card.logo) logo.src = card.logo;
  else logo.removeAttribute("src");

  // Opens with the small scan that is already on the page, then swaps to the large one once it loads.
  tilt.replaceChildren(scan(card, card.thumb ?? card.image), el("i", "glare"), el("i", "foil"), el("i", "edge"));
  if (card.thumb && card.image) {
    const sharp = el("img", "scan");
    sharp.alt = "";
    sharp.src = card.image;
    sharp.decode().then(
      () => slot === from && tilt.firstChild.after(sharp),
      () => {}, // No large scan, so the small one stays.
    );
  }

  viewer.showModal();
  fly.style.transition = "none";
  moveToSlot();
  fly.getBoundingClientRect(); // Commits the starting position, so the next change animates.
  fly.style.transition = "";
  fly.style.transform = "none";
  slot.style.visibility = "hidden";
  opened = true;
  viewer.dataset.open = "";
  tilt.style.transform = "";
  if (still.matches) tilt.querySelector("i").style.background = glare(0, 0);
  else rock();
}

function close() {
  if (!opened) return;
  opened = false;
  delete viewer.dataset.open;
  // The pocket is gone if the binder was redrawn while the card was open.
  if (slot.isConnected) moveToSlot();
  closing = setTimeout(
    () => {
      settle();
      viewer.close();
    },
    still.matches ? 0 : FLIGHT_MS,
  );
}

viewer.querySelector(".veil").addEventListener("click", close);
viewer.querySelector("button").addEventListener("click", close);
viewer.addEventListener("cancel", (event) => {
  event.preventDefault();
  close();
});

function follow(event) {
  const box = fly.getBoundingClientRect();
  pointer = {
    x: clamp(((event.clientX - box.left) / box.width) * 2 - 1, -1, 1),
    y: clamp(((event.clientY - box.top) / box.height) * 2 - 1, -1, 1),
  };
}
const release = () => (pointer = null);
fly.addEventListener("pointermove", follow);
fly.addEventListener("pointerdown", (event) => fly.setPointerCapture(event.pointerId));
fly.addEventListener("pointerup", (event) => event.pointerType !== "mouse" && release());
fly.addEventListener("pointercancel", release);
fly.addEventListener("pointerleave", release);

/* The binder */

function pocket(card) {
  if (!card) return el("span", "pocket");
  const button = el("button", "pocket", scan(card, card.thumb ?? card.image));
  button.type = "button";
  button.setAttribute("aria-label", `${card.name}, ${card.set}`);
  button.addEventListener("click", () => open(card, button));
  return button;
}

const page = (cards = []) => el("div", "page", ...Array.from({ length: PER_PAGE }, (_, i) => pocket(cards[i])));

function start(cards) {
  const pages = [];
  for (let i = 0; i < cards.length; i += PER_PAGE) pages.push(cards.slice(i, i + PER_PAGE));

  const book = el("div", "book");
  const back = el("button", "pill", "Previous");
  const forward = el("button", "pill", "Next");
  const where = el("span", "quiet");
  back.type = forward.type = "button";
  where.setAttribute("role", "status");
  binder.replaceChildren(book, el("div", "turn", back, where, forward));

  /** The page of pockets for each page number, and the sheets that turn. */
  let faces = [];
  let leaves = [];
  /** The first page in view. */
  let first = 0;

  const turned = () => (twoPages.matches ? Math.floor(first / 2) : first);
  const last = () => (twoPages.matches ? Math.ceil(pages.length / 2) : pages.length) - 1;

  function place() {
    const done = turned();
    const inView = twoPages.matches ? [done * 2, done * 2 + 1] : [done];
    leaves.forEach((leaf, i) => leaf.classList.toggle("turned", i < done));
    faces.forEach((face, i) => (face.inert = !inView.includes(i)));
    const [from, to] = [inView[0] + 1, Math.min(inView.at(-1) + 1, pages.length)];
    where.textContent = from === to ? `Page ${from} of ${pages.length}` : `Pages ${from} and ${to} of ${pages.length}`;
    back.disabled = done === 0;
    forward.disabled = done === last();
  }

  function build() {
    faces = pages.map(page);
    const sizer = page();
    sizer.classList.add("sizer");
    binder.dataset.pages = twoPages.matches ? 2 : 1;
    if (twoPages.matches) {
      // Each sheet has a right-hand page on its front and the next left-hand page on its back.
      leaves = [];
      for (let i = 1; i < faces.length; i += 2) leaves.push(el("div", "leaf", faces[i], faces[i + 1] ?? page()));
      const right = page();
      right.classList.add("right");
      book.replaceChildren(sizer, faces[0], right, ...leaves);
    } else {
      leaves = faces.map((face) => el("div", "leaf", face));
      book.replaceChildren(sizer, ...leaves);
    }
    // Sheets still to turn stack with the first on top, and turned ones with the last on top.
    leaves.forEach((leaf, i) => {
      leaf.style.setProperty("--resting", leaves.length - i);
      leaf.style.setProperty("--turned", i + 1);
    });
    place();
  }

  function turn(by) {
    const to = clamp(turned() + by, 0, last());
    if (to === turned()) return;
    first = twoPages.matches ? to * 2 : to;
    place();
  }

  back.addEventListener("click", () => turn(-1));
  forward.addEventListener("click", () => turn(1));
  document.addEventListener("keydown", (event) => {
    if (viewer.open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "ArrowLeft") turn(-1);
    if (event.key === "ArrowRight") turn(1);
  });

  // A sideways swipe or drag turns the page, and doesn't count as a press on the card under it.
  let down = null;
  let swiped = false;
  book.addEventListener("pointerdown", (event) => {
    down = { x: event.clientX, y: event.clientY };
    swiped = false;
  });
  book.addEventListener("pointerup", (event) => {
    if (!down) return;
    const [x, y] = [event.clientX - down.x, event.clientY - down.y];
    down = null;
    if (Math.abs(x) < 40 || Math.abs(x) < Math.abs(y) * 1.5) return;
    swiped = true;
    turn(x < 0 ? 1 : -1);
  });
  book.addEventListener("pointercancel", () => (down = null));
  book.addEventListener(
    "click",
    (event) => {
      if (swiped) event.stopPropagation();
      swiped = false;
    },
    true,
  );

  twoPages.addEventListener("change", build);
  build();
}

try {
  const response = await fetch("/pokemon/cards.json");
  if (!response.ok) throw new Error(`cards.json returned ${response.status}`);
  start(await response.json());
} catch (error) {
  binder.textContent = "The binder could not be opened. Try loading the page again.";
  throw error;
}
