import { readFile } from "node:fs/promises";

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

async function read(path) {
  return readFile(new URL(path, import.meta.url), "utf8");
}

const app = await read("../src/App.tsx");
const html = await read("../index.html");
const robots = await read("../public/robots.txt");
const sitemap = await read("../public/sitemap.xml");
const headers = await read("../public/_headers");
const whitepaper = await read("../public/documents/TST-WHITEPAPER-v1.0.md");

const favicon = await read("../public/favicon.svg");
const css = await read("../src/App.css");

assert(html.includes("Strength Is Wealth"), "index has the brand title");
assert(html.includes("og:title"), "index has Open Graph metadata");
assert(html.includes("og:image") && html.includes("twitter:card"), "index has social preview metadata");
assert(html.includes("fonts.googleapis.com") && html.includes("fonts.gstatic.com"), "index preconnects the published font hosts");
assert(html.includes("<noscript>") && html.includes("/documents/TST-WHITEPAPER-v1.0.pdf"), "index has a noscript whitepaper fallback");
assert(app.includes("PAGE_DESCRIPTIONS"), "client updates page descriptions for public routes");
assert(app.includes("Open site menu"), "mobile menu button has an accessible name");
assert(!html.includes("<title>website</title>"), "index title is not the Vite default");
assert(favicon.includes("#c9a96e") && !favicon.includes("#863bff"), "favicon uses the black-and-gold mark");
assert(css.includes("@media (max-width: 1320px)"), "navigation collapses before the desktop links overflow");
assert(app.includes("glossary-search"), "glossary search has an accessible label");
assert(!app.includes("registrationSupabaseError.message"), "registration does not surface the Supabase client error string");
assert(app.includes("publicRegistrationError"), "registration maps server errors through an allowlist");
assert(!app.includes("responseBody.error.length <= 180"), "registration does not trust any short server error string");

assert(app.includes("60,000,000 TST"), "allocation publishes the whitepaper public row");
assert(app.includes("20,000,000 TST"), "allocation publishes the liquidity row");
assert(!app.includes("The category split is still open"), "tokenomics no longer says the split is open");
assert(!app.includes("previously discussed split and the later proposal"), "terms no longer point to superseded allocation tables");
assert(app.includes("Comment on the announcement with a public Solana wallet address."), "terms keep the live Solana registration rule");
assert(app.includes("PROJECT TERMS") && !app.includes("THE LEGAL FRAMEWORK"), "terms page does not present itself as a legal framework");
assert(!app.includes("will be published here when ready"), "whitepaper page is no longer a placeholder");
assert(app.includes("/documents/TST-WHITEPAPER-v1.0.pdf"), "whitepaper page links the PDF");
assert(app.includes("SOLANA WALLET ADDRESS"), "live registration still uses the current Solana form");
assert(app.includes("Skip to content"), "layout has a skip link");
assert(app.includes('path="*"'), "unknown routes render a not-found page");
assert(!app.includes("error.message"), "admin UI does not surface raw backend error messages");
assert(app.includes("safeSubmissionHref"), "admin submission links are restricted to official X hosts");
assert(app.includes("htmlFor={`admin-${entry.id}-${requirement.key}`}"), "admin verification controls have associated labels");
assert(css.includes(".sr-only"), "visually hidden labels have a stylesheet rule");

assert(robots.includes("Disallow: /admin"), "robots.txt keeps admin unlisted");
assert(sitemap.includes("https://testosteronecoin.shop/whitepaper"), "sitemap includes the whitepaper");
assert(sitemap.includes("https://testosteronecoin.shop/documents/TST-WHITEPAPER-v1.0.md"), "sitemap includes the whitepaper markdown");
assert(headers.includes("https://ykjbcprljdtbqzqlxppc.supabase.co"), "CSP pins the production Supabase host");
assert(!headers.includes("https://*.supabase.co"), "CSP no longer allows every Supabase host");

assert(whitepaper.includes("60,000,000 TST"), "published whitepaper records the public allocation");
assert(whitepaper.includes("No official TESTOSTERONE"), "published whitepaper says the contract is not deployed");

console.log(`TST public site tests passed=${passed} failed=${failed}`);
if (failed > 0) process.exitCode = 1;
