import { publicRegistrationError } from "../src/lib/registrationError.ts";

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
  publicRegistrationError("This wallet address has already registered.") ===
    "This wallet address has already registered.",
  "keeps a known user-facing registration error",
);
assert(
  publicRegistrationError("Please enter a valid Solana wallet address.") ===
    "Please enter a valid Solana wallet address.",
  "keeps a known wallet validation error",
);
assert(
  publicRegistrationError("duplicate key value violates unique constraint") ===
    "Registration could not be completed. Please try again.",
  "hides an internal database error",
);
assert(
  publicRegistrationError("JWT expired") ===
    "Registration could not be completed. Please try again.",
  "hides an internal auth error",
);
assert(
  publicRegistrationError({ message: "boom" }) ===
    "Registration could not be completed. Please try again.",
  "hides a non-string error payload",
);

console.log(`Registration error tests passed=${passed} failed=${failed}`);
if (failed > 0) process.exitCode = 1;
