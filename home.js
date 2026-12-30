// The first sentence types itself at Brandon's best speed, and visitors can race it.
import { charsAt, matched, wpm } from "./typing.js";

const sentence = document.getElementById("sentence");
const status = document.getElementById("status");
const button = document.getElementById("start");
const entry = document.getElementById("entry");
const text = sentence.textContent;
const whole = sentence.innerHTML;
const best = () => Number(status.dataset.best) || 175;
const resting = () => `I type up to ${best()} words per minute.`;

// Screen readers get the whole sentence once, not one letter at a time.
sentence.innerHTML = '<span class="sr"></span><span aria-hidden="true"><span></span><i></i><span class="rest"></span></span>';
const [spoken, drawn] = sentence.children;
const [typed, caret, rest] = drawn.children;

function show(n) {
  const done = n === text.length;
  // The link comes back once the sentence is whole, and then screen readers get it too.
  if (done) typed.innerHTML = whole;
  else typed.textContent = text.slice(0, n);
  rest.textContent = text.slice(n);
  spoken.textContent = done ? "" : text;
  drawn.ariaHidden = done ? null : "true";
}

let replay = 0;
let startedAt = 0;

function stop(message) {
  startedAt = 0;
  entry.hidden = true;
  entry.value = "";
  show(text.length);
  status.textContent = message;
  button.hidden = false;
}

button.addEventListener("click", () => {
  cancelAnimationFrame(replay);
  show(0);
  status.textContent = "Type the sentence. The clock starts on your first letter.";
  button.textContent = "Try again";
  entry.hidden = false;
  entry.focus({ preventScroll: true });
  button.hidden = true;
  sentence.scrollIntoView({ block: "nearest" });
});

entry.addEventListener("input", () => {
  const n = matched(entry.value, text);
  if (n < entry.value.length) {
    caret.getAnimations().forEach((animation) => animation.cancel());
    caret.animate([{ color: "var(--faint)", scale: "2 1" }, {}], 250);
  }
  entry.value = text.slice(0, n);
  show(n);
  if (n && !startedAt) startedAt = performance.now();
  if (n === text.length) {
    const speed = wpm(n - 1, performance.now() - startedAt);
    const record = best();
    stop(`You typed it at ${speed} words per minute. ${speed > record ? "You beat me." : `My best is ${record}.`}`);
    button.focus({ preventScroll: true });
  }
});
entry.addEventListener("paste", (event) => event.preventDefault());
entry.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  button.hidden = false;
  button.focus();
});
entry.addEventListener("blur", () => {
  if (!entry.hidden) stop(resting());
});

show(text.length);
button.hidden = false;

/** The sentence types itself once per visit to the site, not each time the home page comes back. */
function firstTime() {
  try {
    if (sessionStorage.getItem("typed")) return false;
    sessionStorage.setItem("typed", "yes");
  } catch {
    // Storage is blocked, so every page load counts as the first.
  }
  return true;
}

if (!matchMedia("(prefers-reduced-motion: reduce)").matches && firstTime()) {
  show(0);
  let begin;
  const tick = (now) => {
    begin ??= now + 500;
    const n = charsAt(Math.max(0, now - begin), best(), text.length);
    show(n);
    if (n < text.length) replay = requestAnimationFrame(tick);
  };
  replay = requestAnimationFrame(tick);
}
