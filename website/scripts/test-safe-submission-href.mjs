import { safeSubmissionHref } from "../src/lib/safeSubmissionHref.ts";

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL ${message}`);
}

assert(
  safeSubmissionHref("https://x.com/TST_COINS/status/1") === "https://x.com/TST_COINS/status/1",
  "accepts https x.com submission URLs",
);
assert(
  safeSubmissionHref("https://twitter.com/TST_COINS/status/1")?.startsWith("https://twitter.com/"),
  "accepts https twitter.com submission URLs",
);
assert(safeSubmissionHref("http://x.com/TST_COINS/status/1") === null, "rejects http submission URLs");
assert(safeSubmissionHref("https://evil.example/phish") === null, "rejects non-X hosts");
assert(safeSubmissionHref("javascript:alert(1)") === null, "rejects javascript URLs");
assert(safeSubmissionHref("not a url") === null, "rejects invalid URLs");
assert(safeSubmissionHref("") === null, "rejects empty values");

console.log(`Safe submission href tests passed=${passed} failed=${failed}`);
if (failed > 0) process.exitCode = 1;
