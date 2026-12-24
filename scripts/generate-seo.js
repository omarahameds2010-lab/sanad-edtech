#!/usr/bin/env node
/**
 * generate-seo.js
 *
 * Run: node scripts/generate-seo.js  (after `pnpm build`)
 *
 * This script runs after Next.js static export and injects SEO data into the
 * generated HTML files so that search engine spiders see real content immediately.
 *
 * It does two things:
 *  1. Injects Schema.org Person data into <head> (if not already present).
 *  2. Injects course/count/testimonial data into the body so it's visible without JS.
 */

import fs from "fs";
import path from "path";

const REPO_ROOT = path.resolve("./");
const WEB_APP = path.join(REPO_ROOT, "apps/web");
const OUT_DIR = path.join(WEB_APP, ".next", "server", "app"); // SSG output dir

// ── 1. Person Schema (ensure it exists) ────────────────────────────────────
const PERSON_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Omar Ahmed Samir",
  jobTitle: "AI Systems Architect & Founder of SANAD",
  affiliation: "SANAD EdTech",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Cairo",
    addressCountry: "Egypt",
  },
  sameAs: [
    "https://linkedin.com/in/omarahameds2010",
    "https://github.com/omarahameds2010",
    "https://sanad-edtech.vercel.app",
  ],
};

// Find all .html files in the exported app dir
const htmlFiles = findHtmlFiles(OUT_DIR);
console.log(`[generate-seo] Found ${htmlFiles.length} HTML files to patch`);

let patched = 0;

for (const htmlFile of htmlFiles) {
  let content = fs.readFileSync(htmlFile, "utf-8");

  // ── A. Inject Person schema into <head> if missing ─────────────────────
  const headRegex = /<head>[\\s\\S]*?<\/head>/;
  const headMatch = content.match(headRegex);
  if (headMatch) {
    const headSection = headMatch[0];
    // Check if schema already present
    const hasSchema = headSection.includes('"@type":"Person"');
    if (!hasSchema) {
      const schemaBlock =
        '\n        <script type="application/ld+json">\n          ' +
        JSON.stringify(PERSON_SCHEMA, null, 2).replace(/\n/g, "\n          ") +
        "\n        </script>\n";
      content = content.replace(headSection, headSection + schemaBlock);
    }
  }

  // ── B. Inject SEO data into <body> (course counts, testimonials) ────────
  // We'll insert a global data object near the end of <body> so it's accessible
  const bodyRegex = /<body>[\\s\\S]*?<\/body>/;
  const bodyMatch = content.match(bodyRegex);
  if (bodyMatch) {
    const bodySection = bodyMatch[0];

    // Build a small data block - read from generated seo-data.json if it exists
    const seoDataPath = path.join(
      REPO_ROOT,
      "apps/web",
      "generated",
      "seo-data.json",
    );
    let seoData = {
      studentCount: 0,
      courseCount: 0,
      teacherCount: 0,
      testimonials: [],
    };
    if (fs.existsSync(seoDataPath)) {
      try {
        seoData = JSON.parse(fs.readFileSync(seoDataPath, "utf-8"));
      } catch (e) {
        console.warn("[generate-seo] Could not read seo-data.json", e);
      }
    }

    const dataBlock = `
    <!-- SEODATA START -->
    <div id="seo-data" style="display:none">
      {"studentCount":${seoData.studentCount},"courseCount":${seoData.courseCount},"teacherCount":${seoData.teacherCount},"testimonials":${JSON.stringify(seoData.testimonials)}}
    </div>
    <!-- SEODATA END -->`;
    // Insert just before closing </body>
    content = content.replace("</body>", dataBlock + "</body>");
  }

  fs.writeFileSync(htmlFile, content);
  patched++;
}

console.log(`[generate-seo] Patched ${patched} of ${htmlFiles.length} files`);

// ── helpers ──────────────────────────────────────────────────────────────
function findHtmlFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findHtmlFiles(fullPath));
    } else if (entry.name.endsWith(".html") || entry.name.endsWith(".jsx")) {
      results.push(fullPath);
    }
  }
  return results;
}

// Run once to verify
console.log("[generate-seo] DONE – re-run after each `pnpm build`");
