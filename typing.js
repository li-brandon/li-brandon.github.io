/** Length of the prefix of `text` that `typed` matches, ignoring case. */
export function matched(typed, text) {
  const a = typed.toLowerCase();
  const b = text.toLowerCase();
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

/** Words per minute, where a word is five characters. */
export function wpm(chars, ms) {
  return Math.round(chars / 5 / (ms / 60000));
}

/** Characters typed after `ms` at `speed` words per minute, capped at `length`. */
export function charsAt(ms, speed, length) {
  return Math.min(length, Math.floor((ms / 60000) * speed * 5));
}
