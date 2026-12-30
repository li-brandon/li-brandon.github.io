import assert from "node:assert/strict";
import test from "node:test";
import { formatVisitors, parseVisitorCount } from "./visitors.js";

test("parseVisitorCount handles GoatCounter count strings and rejects invalid values", () => {
  assert.equal(parseVisitorCount("0"), 0);
  assert.equal(parseVisitorCount("42"), 42);
  assert.equal(parseVisitorCount("1,234"), 1234);
  assert.equal(parseVisitorCount("1\u202f234"), 1234);
  assert.equal(parseVisitorCount(17), 17);
  assert.equal(parseVisitorCount(""), null);
  assert.equal(parseVisitorCount("-1"), null);
  assert.equal(parseVisitorCount("abc"), null);
  assert.equal(parseVisitorCount(null), null);
  assert.equal(parseVisitorCount(undefined), null);
});

test("formatVisitors formats singular and plural counts", () => {
  assert.equal(formatVisitors(0), "0 unique visitors");
  assert.equal(formatVisitors(1), "1 unique visitor");
  assert.equal(formatVisitors(1234), "1,234 unique visitors");
});
