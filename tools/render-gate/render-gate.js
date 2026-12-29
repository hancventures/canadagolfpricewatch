#!/usr/bin/env node
/* render-gate.js — pre publish render gate for Canada Golf Price
   Watch (built Dec 4, 2026, mirroring the gym site's gate, which was
   built after the gym data split first shipped a page whose product
   pages had no price history and whose Drops view was empty while
   every existing check passed, because verification ran on a harness
   twin instead of the file being published).

   This gate renders the EXACT publish candidate (the index.html that
   will be committed, plus its assets/detail folder when the
   candidate is a split build) with the page's own code in a DOM,
   and fails on named faults:

     1. The hero stays embedded: data:image/webp present and zero
        references to assets/hero-dawn.webp (the Dec 1, 2026 break).
     2. The home Scorecard renders exactly the rows the record
        proves (the page's own scorecardEntries over the full
        record, hold included), in order.
     3. The home Flagged drops section renders min(6, drops) tiles.
     4. The Drops view renders exactly the record's drop count (the
        page's own filter over the full record) across its pages:
        the view is paged at 24 since Dec 6, 2026, so the gate
        walks every page with the pager's Next button and counts
        every tile. An empty Drops view while the record holds
        drops is a FAIL.
     4b. Every detail file exists and holds exactly the readCount
        its product's summary carries (the count the extract tool
        proved against the record), so the gate never judges the
        page against the very files under test.
     5. Sampled product pages (the longest history product, the
        TaylorMade Qi35 driver, a Scorecard product, and a seeded
        random sample of 20 more) each load their full history from
        their detail file: the See all checks panel holds exactly
        the product's recorded read count, the Summary and Price
        changes sections render, and no loading line remains.
     6. On each sampled product page the rendered stock claims agree
        with the record: every store row's Out of stock line is
        present exactly when the page's own readIsOutOfStock says
        that retailer's current read is the recorded out of stock
        read, and any price box stock claim (the cheaper recorded
        out of stock line, the stock note line) agrees with that
        retailer's row.
     7. The Shop view renders 24 cards on page 1 with a working
        pager: clicking page 2 renders the next 24 and the range
        line moves to Showing 25 onward. A search for the last
        product in catalogue order returns that product.
     8. The Iron Sets filters (added Dec 4, 2026 with the Iron
        Sets build pass; facet form changed Dec 12, 2026 with
        the facet sprawl pass): the Iron Sets facet rows render
        inside the closed Filters panel in the order Brand,
        Gender, Price, Flex, Hand, with no Shaft facet and no
        Set makeup facet, the Hand chips carry the counts the
        candidate's own PRODUCT_BUILD record proves, and
        clicking the Left hand chip narrows the rendered set to
        exactly the Iron Sets whose build rows carry Left. When
        the environment variable GATE_BUILDS_CSV points at the
        record's
        builds.csv, the candidate's PRODUCT_BUILD is also cross
        checked against that file row for row (the staging proof
        sets it; the Codespace run does not, so a record edit
        that has not reached the page yet never blocks a sync
        publish on this check alone).
     9. The app asset split (added Dec 8, 2026): the candidate's
        app code and CSS load from the external files
        assets/app.js and assets/app.css, referenced root
        absolutely (the live site serves this file at nested
        routes, where a relative reference resolves under the
        route and dies). The gate serves same site files from the
        candidate folder through a request interceptor, exactly
        as the live host serves them, and fails when a reference
        is relative or missing, when either file is absent or
        trivial, when an inline <style> block survives, when the
        stylesheet did not load and parse, or when the app
        functions the external script defines are not present.
        This check raises the pass count by one in each
        invocation form from Dec 8, 2026: the staging proof
        (which sets GATE_BUILDS_CSV) goes 57 to 58, and the
        Codespace run (which skips the builds cross check)
        goes 56 to 57.
    10. Related links and answer sentence (added Dec 10, 2026
        with the internal linking pass; pool aligned Dec 12,
        2026, zxi5 pool pass): sampled product pages render the
        Keep comparing block with the expected pick count from
        the strict pool (same category, same subcategory
        normalized for synonyms, audience and generation exact
        with both unstated the only unstated pairing, headline
        price, store and photo present), capped at 4 with the
        same brand cap of two relaxed when the block would
        otherwise run short, so a short block faults only when
        the shortfall was avoidable. Every href resolves to a
        product in the record and inside that strict pool, no
        self link, no duplicate target, every anchor carries
        visible text, the answer paragraph figures match the
        price box headline, the per route title, meta
        description and canonical name the product, and a
        Scorecard product carries the cross link line back to
        The Scorecard. This check raises the pass count by one
        in each invocation form: staging proof 58 to 59,
        Codespace run 57 to 58. The Dec 12, 2026 facet form of
        check 8 changes no count: staging proof stays 59,
        Codespace run stays 58, and the pool alignment changes
        no count either. Synthetic proofs for the pool run with
        node render-gate.js --self-test.

   Usage:
     node render-gate.js [candidate]
   [candidate] is the index.html file to publish, or the directory
   holding it (its assets/detail folder is used when present).
   Defaults to ~/workspace/golf-price-watch/public.
   Run from the repo root it is: node tools/render-gate/render-gate.js .

   Exit code 0 when every check passes, 1 when any check fails.
   Every check prints one PASS or FAIL line naming the product or
   view, so a failed publish names its fault. */
"use strict";
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole, requestInterceptor } = require("jsdom");

const SEED = 20261204;
const SAMPLE_RANDOM = 20;

const results = [];
function report(ok, name, detail) {
  results.push({ ok, name });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
}
function failAll(msg) {
  console.log("FAIL gate — " + msg);
  process.exit(1);
}

/* Deterministic PRNG so the random sample is the same on every run. */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* Minimal RFC 4180 CSV parser (builds.csv quotes fields that
   carry commas, e.g. set_makeup "5-PW,AW"). Returns row objects
   keyed by the header row. */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); field = ""; rows.push(row); row = []; }
    else if (c !== "\r") field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.length && r[0]).map(r => {
    const o = {};
    head.forEach((h, i) => { o[h] = r[i] == null ? "" : r[i]; });
    return o;
  });
}
function splitField(v) {
  return (v || "").split(";").map(s => s.trim()).filter(Boolean);
}

/* Related pool, strict form (Dec 12, 2026, zxi5 pool pass),
   aligned with the rendered lint strict pool: same category,
   same subcategory normalized for synonyms (a leading Golf
   word and a trailing plural s ignored, Complete Set beside
   Package Set the same type, so Glove beside Golf Gloves and
   Shoes beside Golf Shoes pair), and audience and generation
   exact. A stated audience or generation takes only that same
   stated value, never an unstated candidate and never a stated
   mismatch; both sides unstated may pair, and only both
   unstated, so an unstated host takes no stated candidate
   either. Generation stated means the Current or Prior tag
   only; any other generation wording is unstated. An
   unrecorded subcategory proves nothing and never pairs.
   Candidates also carry a headline price, a headline store
   and a photo, the same terms the lint pool holds. */
function relatedNormSub(x) {
  let s = String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
  s = s.replace(/^golf /, "").replace(/s$/, "");
  if (s === "complete set" || s === "package set") s = "set";
  return s;
}
function relatedGenerationOf(p) {
  const map = globalThis.__GATE_GENERATION_MAP;
  if (map && p && p.skuId in map) return map[p.skuId];
  return /^(Current|Prior)$/.test((p && p.generation) || "")
    ? p.generation : null;
}
/* Whole page audit Dec 14 2026: related pool also excludes dead
   photos, badge photos, exclusive hand mismatch, condition
   mismatch, Balls pack mismatch, Shoes spike mismatch. */
function relatedExtraEligible(host, q) {
  const dead = globalThis.__GATE_DEAD_SKUS || new Set();
  if (dead.has(q.skuId)) return false;
  if (!q.photo || !q.photo.imageUrl ||
      /hot[\s_-]*list|golf[\s_-]*digest|editors?[\s_-]*choice|mygolfspy/i
        .test(q.photo.imageUrl)) return false;
  const hand = x => {
    const t = (x.brand + " " + x.model + " " + (x.notes || "")).toLowerCase();
    const l = /\bleft hand\b|\blh\b/.test(t);
    const r = /\bright hand\b|\brh\b/.test(t);
    return l === r ? null : l ? "Left" : "Right";
  };
  const sh = hand(host), ch = hand(q);
  if (sh && ch && sh !== ch) return false;
  const cond = x => /recycled|overrun|used|refurbished/i.test(
    x.brand + " " + x.model + " " + (x.subcategory || "")) ? "used" : "new";
  if (cond(q) !== cond(host)) return false;
  if (host.category === "Balls") {
    const pack = x => {
      if (!x || x.category !== "Balls") return null;
      const texts = [x.brand + " " + x.model];
      if (x.details) {
        (x.details.included || []).forEach(t => texts.push(t));
        if (x.details.notIncluded) texts.push(x.details.notIncluded);
        if (x.details.notStated) texts.push(x.details.notStated);
      }
      if (x.notes) texts.push(x.notes);
      if (x.subcategory) texts.push(x.subcategory);
      for (const t0 of texts) {
        const t = String(t0);
        let m = /(\d+)\s*-?\s*dozen\b/i.exec(t);
        if (m) return parseInt(m[1], 10) * 12;
        m = /\b(\d+)\s*-?\s*(?:pack|pk|count|balls?)\b/i.exec(t);
        if (m) return parseInt(m[1], 10);
      }
      for (const t0 of texts)
        if (/\bdozen\b/i.test(String(t0))) return 12;
      return null;
    };
    const sp = pack(host), cp = pack(q);
    if (sp && cp && sp !== cp) return false;
  }
  if (host.category === "Shoes") {
    const spike = x => {
      const t = (x.brand + " " + x.model).toLowerCase();
      if (/spikeless/.test(t)) return "spikeless";
      if (/\bspiked\b/.test(t)) return "spiked";
      return null;
    };
    const ss = spike(host), cs = spike(q);
    if (ss && cs && ss !== cs) return false;
  }
  return true;
}
/* Dec 21, 2026: the pool excludes headline out of stock
   candidates, the same exclusion the app relatedPicks and the
   rendered lint pool apply since the Dec 15, 2026 sold out rule;
   this copy missed it, so a host whose only strict peers were
   sold out (the four Prior cart bags added Dec 20) faulted as an
   avoidable short when the app rightly stood the block short. */
function strictRelatedPool(host, products, audienceOf) {
  const hostAudience = audienceOf(host) || null;
  const hostGeneration = relatedGenerationOf(host);
  const hostSub = relatedNormSub(host.subcategory);
  if (!host.category || !hostSub) return [];
  return products.filter(q =>
    q.skuId !== host.skuId &&
    !q.headlineOutOfStock &&
    q.category === host.category &&
    relatedNormSub(q.subcategory) === hostSub &&
    q.headlinePriceCad != null && q.headlineRetailer && q.photo &&
    (audienceOf(q) || null) === hostAudience &&
    relatedGenerationOf(q) === hostGeneration &&
    relatedExtraEligible(host, q));
}
/* Expected tile count from a strict pool: at most four, at
   most two same brand while other brands can fill the block,
   and the same brand cap relaxed past two only when the block
   would otherwise run short. A short block therefore faults
   only when avoidable: fewer tiles than this count, which the
   strict pool itself could have filled. */
function relatedWantCount(host, pool) {
  const same = pool.filter(q => q.brand === host.brand).length;
  const other = pool.length - same;
  let want = Math.min(2, same) + Math.min(other, 4 - Math.min(2, same));
  if (want < 4) want += Math.min(same - Math.min(2, same), 4 - want);
  return want;
}
function relatedShortFault(host, tileCount, products, audienceOf) {
  const pool = strictRelatedPool(host, products, audienceOf);
  const want = relatedWantCount(host, pool);
  return tileCount < want ? want : 0;
}

/* History graph form (Dec 14, 2026): summary sentence out,
   heading carries latest priced read, graph labels are start,
   optional Low, and Now at the endpoint. Cumulative recorded
   low labels fault. */
function historySummaryOk(summaryText, ends, appText) {
  if (String(summaryText || "").trim()) return false;
  if (!/Price history \u00b7 latest read [A-Z][a-z]{2} \d{1,2}, \d{4}/
      .test(appText || "")) return false;
  const list = (ends || []).map(t => String(t || "").trim());
  if (!list.length) return true;
  const moneyDate = /^\$[\d,]+\.\d{2} at .+ \u00b7 [A-Z][a-z]{2} \d{1,2}(, \d{4})?$/;
  if (!moneyDate.test(list[0])) return false;
  if (!new RegExp("^(Now|Latest) " + moneyDate.source.slice(1))
      .test(list[list.length - 1])) return false;
  if (list.length === 2) return true;
  if (list.length === 3)
    return new RegExp("^Low " + moneyDate.source.slice(1))
      .test(list[1]);
  return false;
}

/* Synthetic proofs for the pool above, run with
   node render-gate.js --self-test. */
function selfTest() {
  const cand = (skuId, over) => Object.assign({
    skuId, brand: "Acme", category: "Gloves",
    subcategory: "Golf Gloves", generation: "Current",
    headlinePriceCad: 20, headlineRetailer: "Store",
    photo: { imageUrl: "x.jpg" }, audience: "Junior"
  }, over || {});
  const aud = p => p.audience || null;
  const host = cand("host");
  const synonyms = [host,
    cand("a", { subcategory: "Glove" }),
    cand("b", { subcategory: "gloves" }),
    cand("c", { subcategory: "Golf Glove" }),
    cand("d", { category: "Shoes", subcategory: "Golf Gloves" })];
  const setHost = cand("host", { category: "Package Sets",
    subcategory: "Package Set" });
  const sets = [setHost,
    cand("a", { category: "Package Sets", subcategory: "Complete Set" }),
    cand("b", { category: "Package Sets", subcategory: "Package Sets" })];
  const strict = [host, cand("a"), cand("b"),
    cand("e", { subcategory: "Shoes" }),
    cand("f", { audience: "Men" }),
    cand("g", { audience: null }),
    cand("h", { generation: "Prior" }),
    cand("i", { generation: "" })];
  const unstatedHost = cand("host", { audience: null, generation: "2024" });
  const unstated = [unstatedHost,
    cand("a", { audience: null, generation: "" }),
    cand("b", { audience: null, generation: "2025" }),
    cand("c", { audience: "Men", generation: "" }),
    cand("d", { audience: null, generation: "Current" })];
  const sameBrand = [host, cand("a"), cand("b"), cand("c"), cand("d"),
    cand("e", { brand: "Other" })];
  const sameOnly = [host, cand("a"), cand("b"), cand("c")];
  const cases = [
    ["subcategory synonyms pair, cross category excluded",
      strictRelatedPool(host, synonyms, aud).length === 3],
    ["Complete Set beside Package Set pairs",
      strictRelatedPool(setHost, sets, aud).length === 2],
    ["stated audience and generation exact, unstated excluded",
      strictRelatedPool(host, strict, aud).length === 2],
    ["both unstated allowed, stated beside unstated excluded",
      strictRelatedPool(unstatedHost, unstated, aud).length === 2],
    ["brand cap holds at two while other brands fill",
      relatedWantCount(host, strictRelatedPool(host,
        [host, cand("a"), cand("b"), cand("c"),
         cand("d", { brand: "Other" }), cand("e", { brand: "Other" })],
        aud)) === 4],
    ["brand cap relaxes when the block would run short",
      relatedWantCount(host, strictRelatedPool(host, sameBrand, aud)) === 4 &&
      relatedWantCount(host, strictRelatedPool(host, sameOnly, aud)) === 3],
    ["avoidable short faults",
      relatedShortFault(host, 2, sameBrand, aud) === 4],
    ["unavoidable short passes",
      relatedShortFault(host, 2, strict, aud) === 0 &&
      relatedShortFault(host, 3, sameOnly, aud) === 0],
    ["history graph start low now labels pass",
      historySummaryOk("",
        ["$105.00 at A \u00b7 Nov 23", "Low $75.00 at B \u00b7 Dec 2",
         "Now $89.95 at D \u00b7 Dec 14"],
        "Price history \u00b7 latest read Dec 14, 2026")],
    ["history graph start now labels pass",
      historySummaryOk("",
        ["$2,199.99 at A \u00b7 Nov 20", "Now $1,649.99 at A \u00b7 Dec 12"],
        "Price history \u00b7 latest read Dec 12, 2026")],
    ["history graph cumulative low labels fault",
      !historySummaryOk("",
        ["$105.00 \u00b7 Nov 23, 2026", "$75.00 \u00b7 Dec 2, 2026"],
        "Price history \u00b7 latest read Dec 14, 2026")],
    ["history summary sentence faults",
      !historySummaryOk(
        "Recorded low by date. Latest read Dec 12, 2026.", [],
        "Price history \u00b7 latest read Dec 12, 2026")],
    ["history graph malformed endpoint faults",
      !historySummaryOk("",
        ["$2,199.99 \u00b7 Nov 20"],
        "Price history \u00b7 latest read Dec 12, 2026")],
    ["history heading without latest read faults",
      !historySummaryOk("", [], "Price history")]
  ];
  let failed = 0;
  cases.forEach(([name, ok]) => {
    console.log((ok ? "PASS " : "FAIL ") + name);
    if (!ok) failed++;
  });
  console.log(failed
    ? "render gate self-test: BLOCKED, " + failed + " of " +
      cases.length + " synthetic proofs failed"
    : "render gate self-test: clean, " + cases.length +
      " synthetic proofs passed");
  process.exit(failed ? 1 : 0);
}
if (process.argv.includes("--self-test")) selfTest();

async function main() {
  const arg = process.argv[2] || path.join(process.env.HOME, "workspace/golf-price-watch/public");
  const stat = fs.statSync(arg);
  /* Resolve to an absolute path before deriving baseDir: with a
     relative candidate ("." from the repo root, as the publish runs
     it), baseDir came out as "." and the fetch stub's
     file.startsWith(baseDir) guard then rejected every detail file,
     so every split history fetch 404ed and the gate failed a good
     candidate. Absolute paths make the guard judge real containment
     in both invocation forms. */
  const htmlPath = path.resolve(stat.isDirectory() ? path.join(arg, "index.html") : arg);
  const baseDir = path.dirname(htmlPath);
  if (!fs.existsSync(htmlPath)) failAll("candidate not found: " + htmlPath);
  const html = fs.readFileSync(htmlPath, "utf8");
  console.log("render gate: candidate " + htmlPath + " (" + Buffer.byteLength(html, "utf8") + " bytes)");

  /* Check 1: the hero stays embedded (string level, the Dec 1 break). */
  const heroRefs = (html.match(/assets\/hero-dawn\.webp/g) || []).length;
  const heroData = (html.match(/data:image\/webp/g) || []).length;
  report(heroData >= 1 && heroRefs === 0, "hero embedded",
    "data:image/webp occurrences " + heroData + ", assets/hero-dawn.webp references " + heroRefs);

  /* Split candidates carry the full record in assets/detail/<sku>.json.
     Load it: it is the reference the rendered page is judged against,
     and the fetch stub below serves it to the page exactly as the
     live site would serve the same files. */
  const detailDir = path.join(baseDir, "assets", "detail");
  const detail = {};
  if (fs.existsSync(detailDir)) {
    for (const f of fs.readdirSync(detailDir)) {
      if (!f.endsWith(".json")) continue;
      try { detail[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(detailDir, f), "utf8")); }
      catch (e) { failAll("unreadable detail file " + f + ": " + e.message); }
    }
    console.log("render gate: split candidate, " + Object.keys(detail).length + " detail files");
  }
  /* (Whether the candidate is split is judged from the page's own
     __HIST_SPLIT global once the page has loaded, below.) */

  const vc = new VirtualConsole();
  let pageErrors = 0;
  vc.on("jsdomError", () => { pageErrors++; });
  vc.on("error", () => {});

  /* Serve the candidate's own files (the external app code, CSS,
     favicon, and any other same site path) from the candidate
     folder, exactly as the live host serves them, so the split
     candidate renders with its external files loaded. Anything
     else (retailer photos, the Google tag) answers empty and
     never reaches the network. */
  const CT_BY_EXT = { ".js": "application/javascript", ".css": "text/css",
    ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
    ".jpg": "image/jpeg", ".webp": "image/webp", ".html": "text/html" };
  const localOnly = requestInterceptor((request) => {
    try {
      const u = new URL(request.url);
      if (u.hostname === "canadagolfpricewatch.ca") {
        const f = path.join(baseDir, decodeURIComponent(u.pathname).replace(/^\/+/, ""));
        if (f.startsWith(baseDir) && fs.existsSync(f) && fs.statSync(f).isFile()) {
          return new Response(fs.readFileSync(f), {
            headers: { "Content-Type": CT_BY_EXT[path.extname(f).toLowerCase()] || "application/octet-stream" }
          });
        }
      }
    } catch (e) {}
    return new Response("", { headers: { "Content-Type": "text/plain" } });
  });

  const dom = new JSDOM(html, {
    url: "https://canadagolfpricewatch.ca/index.html",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: vc,
    resources: { interceptors: [localOnly] },
    beforeParse(window) {
      /* Serve same site files (the split detail JSONs) from the
         candidate folder, as the live host serves them. Anything
         else 404s, like a missing asset on the live site. */
      window.fetch = function (input) {
        const raw = typeof input === "string" ? input : (input && input.url) || "";
        let rel = raw;
        try { rel = new URL(raw, "https://canadagolfpricewatch.ca/").pathname; } catch (e) {}
        rel = decodeURIComponent(rel).replace(/^\/+/, "");
        const file = path.join(baseDir, rel);
        const ok = file.startsWith(baseDir) && fs.existsSync(file) && fs.statSync(file).isFile();
        const body = ok ? fs.readFileSync(file, "utf8") : "";
        return Promise.resolve({
          ok, status: ok ? 200 : 404,
          text: () => Promise.resolve(body),
          json: () => Promise.resolve(ok ? JSON.parse(body) : null)
        });
      };
    }
  });
  const w = dom.window;
  const doc = w.document;
  /* The app code now arrives as an external script, which the DOM
     loads asynchronously; poll for the record instead of assuming
     the old inline timing. */
  for (let i = 0; i < 100; i++) {
    if (w.PRODUCTS && Array.isArray(w.PRODUCTS) && w.PRODUCTS.length) break;
    await sleep(50);
  }

  if (!w.PRODUCTS || !Array.isArray(w.PRODUCTS) || !w.PRODUCTS.length) {
    failAll("the candidate's page code did not load its product record (PRODUCTS missing or empty); no view can be trusted");
  }
  const products = w.PRODUCTS;
  console.log("render gate: record loaded, " + products.length + " products");

  /* Split is a property of the page (its __HIST_SPLIT global), not
     of the folder: a split candidate whose detail folder went
     missing must fail, not quietly fall back to judging the page
     against its own summaries. The summaries' readCount fields are
     the anchor the extract tool proved against the record: every
     detail file must exist and hold exactly readCount reads, or
     this gate is judging the page against the very files under
     test and a truncated or missing file would pass itself. */
  const isSplit = !!(w.__HIST_SPLIT && Array.isArray(w.__HIST_SPLIT.products));
  const readCountBySku = {};
  if (isSplit) {
    w.__HIST_SPLIT.products.forEach(s => { readCountBySku[s.skuId] = s.readCount; });
    const bad = [];
    let detailReads = 0;
    for (const p of products) {
      const d = detail[p.skuId];
      if (!d || !Array.isArray(d.reads)) { bad.push(p.skuId + ": detail file missing"); continue; }
      detailReads += d.reads.length;
      if (d.reads.length !== readCountBySku[p.skuId]) {
        bad.push(p.skuId + ": detail holds " + d.reads.length + " reads, record holds " + readCountBySku[p.skuId]);
      }
    }
    report(bad.length === 0, "detail files match record read counts",
      bad.length
        ? bad.slice(0, 5).join("; ") + (bad.length > 5 ? "; and " + (bad.length - 5) + " more" : "")
        : products.length + " detail files, " + detailReads + " reads, every count matches its summary readCount");
  }

  /* ---- Check 9: the app asset split (Dec 8, 2026). The app code
     and CSS must load from assets/app.js and assets/app.css,
     referenced root absolutely, with no inline <style> surviving,
     and the loaded stylesheet must have parsed. ---- */
  {
    const problems = [];
    if (!/<link rel="stylesheet" href="\/assets\/app\.css\?v=[0-9a-f]{10}">/.test(html)) {
      problems.push("no root absolute versioned stylesheet reference to /assets/app.css?v=<hash>");
    }
    if (!/<script src="\/assets\/app\.js\?v=[0-9a-f]{10}"><\/script>/.test(html)) {
      problems.push("no root absolute versioned script reference to /assets/app.js?v=<hash>");
    }
    if (html.includes('href="assets/') || html.includes('src="assets/')) {
      problems.push("a relative asset reference survives in the candidate");
    }
    if (/<style[\s>]/.test(html)) problems.push("an inline <style> block survives in the candidate");
    const appJsPath = path.join(baseDir, "assets", "app.js");
    const appCssPath = path.join(baseDir, "assets", "app.css");
    const appJsBytes = fs.existsSync(appJsPath) ? fs.statSync(appJsPath).size : 0;
    const appCssBytes = fs.existsSync(appCssPath) ? fs.statSync(appCssPath).size : 0;
    if (appJsBytes < 100000) problems.push("assets/app.js missing or trivial (" + appJsBytes + " bytes)");
    if (appCssBytes < 10000) problems.push("assets/app.css missing or trivial (" + appCssBytes + " bytes)");
    if (typeof w.navigateTo !== "function") {
      problems.push("navigateTo is not defined; the external app script did not run");
    }
    let sheetRules = null;
    try {
      for (const sh of Array.from(doc.styleSheets)) {
        if (sh.href && /\/assets\/app\.css(\?|$)/.test(sh.href)) { sheetRules = sh.cssRules.length; break; }
      }
    } catch (e) { sheetRules = null; }
    if (sheetRules === null) problems.push("no loaded stylesheet carries the /assets/app.css address");
    else if (sheetRules < 50) problems.push("the app.css stylesheet parsed to only " + sheetRules + " rules");
    report(problems.length === 0, "app assets external",
      problems.length ? problems.join("; ")
        : "app.js " + appJsBytes + " bytes and app.css " + appCssBytes + " bytes loaded from the candidate folder, stylesheet parsed to " +
          sheetRules + " rules, no inline style block, references root absolute");
  }

  /* Expected figures from the FULL record: the detail files where
     the candidate is split, the embedded reads otherwise. The
     page's own functions do the maths with the full reads injected;
     the candidate's loaded state is restored untouched afterwards,
     so every render below is the candidate exactly as published. */
  const fullReads = {};
  for (const p of products) {
    fullReads[p.skuId] = (detail[p.skuId] && Array.isArray(detail[p.skuId].reads))
      ? detail[p.skuId].reads
      : (p.reads || []);
  }
  const expectedReads = {}, expectedPriced = {};
  for (const p of products) {
    /* The expected check count is the summary readCount (proved
       against the record by the extract tool), never the detail
       file's own length: a truncated detail file must fail its
       product page, not redefine what the page should show. */
    expectedReads[p.skuId] = isSplit ? readCountBySku[p.skuId] : fullReads[p.skuId].length;
    expectedPriced[p.skuId] = fullReads[p.skuId].filter(r => r.priceCad != null).length;
  }
  function withFullReads(fn) {
    if (!isSplit) return fn();
    return w.eval(`(function(){
      var saved = {};
      PRODUCTS.forEach(function(p){ saved[p.skuId] = p.reads; p.reads = window.__GATE_READS[p.skuId] || []; });
      var out = (${fn.toString()})();
      PRODUCTS.forEach(function(p){ p.reads = saved[p.skuId]; });
      return out;
    })()`);
  }
  w.__GATE_READS = fullReads;
  const expected = withFullReads(function () {
    var drops = PRODUCTS.filter(function (p) {
      if (!p.flagRetailer) return false;
      if (DROPS_DEAD_PHOTO_SKUS[p.skuId]) return false;
      if (!isRealDate(p.flagReadDate) || p.flagReadDate < DROPS_FRESH_FROM) return false;
      if (!(p.savingCad > 0) || !p.isDrop) return false;
      /* Featured proof gate (Dec 18, 2026): the expected Drops
         set carries the same live verification condition as the
         page, computed by enrich() onto every product. */
      if (!p.flagLiveVerified) return false;
      /* Grade guard (Dec 18, 2026): the Used and Recycled
         section is barred from featured surfaces. */
      if (p.subcategory === "Used and Recycled") return false;
      return true;
    }).length;
    var sc = scorecardEntries().map(function (e) { return e.product.skuId; });
    return { drops: drops, scorecard: sc };
  });
  delete w.__GATE_READS;
  const loadedDrops = w.eval("DROPS.length");
  console.log("render gate: record holds " + expected.drops + " drops (page loaded " + loadedDrops +
              "), scorecard rows " + expected.scorecard.length);

  /* ---- Check 2: home Scorecard (the initial render is home) ---- */
  const scRows = Array.from(doc.querySelectorAll(".scorecard .r-row"));
  const scSkus = scRows.map(a => {
    const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
    return m ? decodeURIComponent(m[1]) : "";
  });
  report(JSON.stringify(scSkus) === JSON.stringify(expected.scorecard), "scorecard home section",
    "rendered rows [" + scSkus.join(", ") + "], record proves [" + expected.scorecard.join(", ") + "]");

  /* ---- Check 3: home Flagged drops ---- */
  const flagTiles = doc.querySelectorAll("#flagged-results article.tile").length;
  const flagWanted = Math.min(6, expected.drops);
  report(flagTiles === flagWanted, "flagged home section",
    "rendered " + flagTiles + " tiles, expected " + flagWanted + " (record holds " + expected.drops + " drops)");

  /* ---- Check 4: Drops view (paged at 24 since Dec 6, 2026: walk
     every page and count every tile across the pages) ---- */
  w.eval('navigateTo("drops")');
  await sleep(60);
  let dropTiles = doc.querySelectorAll("#drops-results article.tile").length;
  let dropPages = 1;
  for (let guard = 0; guard < 100; guard++) {
    const nextBtn = doc.querySelector('[data-drops-page="next"]');
    if (!nextBtn || nextBtn.disabled) break;
    nextBtn.click();
    await sleep(30);
    dropTiles += doc.querySelectorAll("#drops-results article.tile").length;
    dropPages++;
  }
  report(dropTiles === expected.drops && loadedDrops === expected.drops, "drops view",
    "rendered " + dropTiles + " tiles across " + dropPages + " pages, record holds " + expected.drops + " drops, page loaded " + loadedDrops +
    (expected.drops > 0 && dropTiles === 0 ? " — Drops view is empty while the record holds drops" : ""));

  /* ---- Check 4b: back to top button placement (Dec 6, 2026).
     Exactly one #to-top element may exist on a non home view and it
     must sit at body level: a duplicate, or one trapped inside a
     view container, is the shape that lets the button drift off the
     phone screen while scrolling. ---- */
  const topBtns = Array.from(doc.querySelectorAll("#to-top"));
  const topParent = topBtns.length && topBtns[0].parentNode
    ? (topBtns[0].parentNode === doc.body ? "body" : String(topBtns[0].parentNode.nodeName || "unknown").toLowerCase())
    : "none";
  report(topBtns.length === 1 && topParent === "body", "back to top button placement",
    "found " + topBtns.length + " #to-top element(s) on the drops view, parent " + topParent);

  /* ---- Sample for checks 5 and 6 ---- */
  const bySku = {};
  products.forEach(p => { bySku[p.skuId] = p; });
  const named = [];
  let longest = null;
  for (const p of products) if (!longest || expectedReads[p.skuId] > expectedReads[longest.skuId]) longest = p;
  if (longest) named.push(longest);
  const qi35 = bySku["tm-qi35-driver"];
  if (qi35 && !named.includes(qi35)) named.push(qi35);
  else if (!qi35) report(false, "history tm-qi35-driver", "product missing from the candidate");
  const scFirst = expected.scorecard.length ? bySku[expected.scorecard[0]] : null;
  if (scFirst && !named.includes(scFirst)) named.push(scFirst);
  /* Sold out anchor fault (Dec 15, 2026): every product whose
     latest read at any store is recorded sold out joins the
     sample, so its stock rows and Buy links are gate checked
     on every publish, never left to the random sample. */
  for (const p of products) {
    const latest = {};
    (fullReads[p.skuId] || []).forEach(r => {
      if (r.priceCad == null) return;
      if (!latest[r.retailer] || r.readDate >= latest[r.retailer].readDate)
        latest[r.retailer] = r;
    });
    const soldOut = Object.values(latest).some(r =>
      r.availability === "sold_out" ||
      r.availability === "left_hand_only" ||
      /\bsold out\b/i.test(String(r.source || "")));
    if (soldOut && !named.includes(p)) named.push(p);
  }
  const pool = products.filter(p => expectedReads[p.skuId] >= 1 && !named.includes(p));
  const rnd = mulberry32(SEED);
  const sample = named.slice();
  const picked = new Set();
  while (sample.length < named.length + SAMPLE_RANDOM && picked.size < pool.length) {
    const p = pool[Math.floor(rnd() * pool.length)];
    if (picked.has(p.slug)) continue;
    picked.add(p.skuId);
    sample.push(p);
  }
  console.log("render gate: sampling " + sample.length + " product pages (seed " + SEED + ")");

  /* ---- Checks 5 and 6: product pages ---- */
  for (const p of sample) {
    const sku = p.skuId;
    w.eval('navigateTo("product", ' + JSON.stringify(sku) + ')');
    /* Wait for the detail load to settle (split candidates fetch
       the product's detail file, then re-render). */
    for (let i = 0; i < 40; i++) {
      await sleep(50);
      if (!isSplit) break;
      const st = w.eval('DETAIL_LOAD_STATE[' + JSON.stringify(sku) + ']');
      if (st === "loaded" || st === "failed") break;
    }
    await sleep(30);
    const want = new Set(fullReads[sku]
      .filter(r => r.priceCad != null)
      .map(r => r.retailer + "|" + r.readDate + "|" + r.priceCad)).size;
    const priced = expectedPriced[sku];
    const panel = doc.querySelector("[data-checks-panel]");
    const panelCount = panel ? panel.querySelectorAll("li").length : null;
    const appText = doc.querySelector("#app") ? doc.querySelector("#app").textContent : "";
    const loadingShown = /Loading the full record for this product/.test(appText);
    const failedShown = /could not be loaded, so the price history is not shown/.test(appText);
    let histOk, histDetail;
    if (priced === 0) {
      histOk = !panel && !loadingShown;
      histDetail = "record holds no priced read; history block correctly absent";
    } else {
      const summaryEl = doc.querySelector(".ph-summary-dates");
      const sparkEnds = Array.from(
        doc.querySelectorAll(".ph-spark-ends span"))
        .map(el => el.textContent.trim());
      const hasSummary = historySummaryOk(
        summaryEl ? summaryEl.textContent : "", sparkEnds, appText);
      let changesOk = false, changeRows = 0;
      const heads = Array.from(doc.querySelectorAll("h3.history-head"));
      const chHead = heads.find(h => h.textContent.trim() === "Price changes");
      if (chHead) {
        const sib = chHead.nextElementSibling;
        if (sib && sib.classList.contains("ph-list")) { changeRows = sib.querySelectorAll("li").length; changesOk = changeRows >= 1; }
        else if (sib && sib.classList.contains("ph-none")) { changesOk = true; }
      }
      histOk = !!panel && panelCount === want && hasSummary && changesOk && !loadingShown && !failedShown;
      histDetail = "expected " + want + " recorded checks; panel holds " + (panelCount === null ? "none" : panelCount) +
        ", summary " + (hasSummary ? "yes" : "no") + ", change rows " + changeRows +
        (loadingShown ? ", LOADING LINE STILL SHOWN" : "") + (failedShown ? ", FAILED LINE SHOWN" : "");
    }
    report(histOk, "history " + sku, histDetail);

    /* Stock agreement, per retailer, against the full record. */
    if (priced > 0) {
      const reads = fullReads[sku];
      const byRetailer = {};
      reads.forEach(r => {
        if (!(r.retailer in byRetailer)) byRetailer[r.retailer] = { priced: null, any: false };
        byRetailer[r.retailer].any = true;
        const cur = byRetailer[r.retailer].priced;
        if (r.priceCad != null && (!cur || r.readDate >= cur.readDate)) byRetailer[r.retailer].priced = r;
      });
      const problems = [];
      const rowByRetailer = {};
      doc.querySelectorAll("#app .r-row").forEach(row => {
        const sn = row.querySelector(".sname");
        if (!sn) return;
        rowByRetailer[sn.textContent.trim().toUpperCase()] = row;
      });
      for (const name of Object.keys(byRetailer)) {
        const cur = byRetailer[name].priced;
        if (!cur) continue;
        const row = rowByRetailer[name.toUpperCase()];
        if (!row) { problems.push(name + ": no store row rendered"); continue; }
        const expectedOos = cur.availability === "sold_out" ||
          /\bsold out\b/i.test(String(cur.source || "")) ||
          w.eval('readIsOutOfStock(DETAILS_BY_SKU[' + JSON.stringify(sku) + '], ' +
          JSON.stringify(name) + ', ' + JSON.stringify(cur.readDate) + ', ' +
          JSON.stringify(cur) + ')');
        const renderedOos = !!row.querySelector(".oos-line");
        if (!!expectedOos !== renderedOos) {
          problems.push(name + ": record says current read " + (expectedOos ? "is" : "is not") +
            " the recorded out of stock read, page shows " + (renderedOos ? "Out of stock" : "no stock line"));
        }
        if (expectedOos && row.querySelector("a.buy-pill")) {
          problems.push(name + ": sold out row carries a Buy link");
        }
        if (cur.availability === "left_hand_only" &&
            !row.querySelector(".left-hand-line")) {
          problems.push(name + ": left hand only row carries no Left hand only line");
        }
      }
      {
        const latestReads = Object.values(byRetailer)
          .map(x => x.priced).filter(Boolean);
        const allSoldOut = latestReads.length > 0 &&
          latestReads.every(cur => cur.availability === "sold_out" ||
            /\bsold out\b/i.test(String(cur.source || "")));
        if (allSoldOut) {
          if (!/Sold out at every store we read/.test(appText))
            problems.push("sold out everywhere: page carries no plain sold out line");
          if (/LOWEST LISTED/.test(appText))
            problems.push("sold out everywhere: buyable verdict stands");
          if (doc.querySelector("#app a.buy-pill, #app a.buy-btn, #app a.sticky-buy-btn"))
            problems.push("sold out everywhere: a Buy link stands");
        }
      }
      const box = doc.querySelector(".price-box");
      if (box) {
        const boxText = box.textContent;
        for (const name of Object.keys(byRetailer)) {
          if (boxText.indexOf("Cheaper at " + name + ",") >= 0) {
            const row = rowByRetailer[name.toUpperCase()];
            if (!row || !row.querySelector(".oos-line")) {
              problems.push(name + ": price box names it recorded out of stock, its store row does not");
            }
          }
        }
        const det = w.eval('DETAILS_BY_SKU[' + JSON.stringify(sku) + ']');
        const lowestRetailer = w.eval('BY_SKU[' + JSON.stringify(sku) + '].lowestRetailer');
        if (det && det.stockNote && boxText.indexOf(det.stockNote) >= 0 && lowestRetailer) {
          const row = rowByRetailer[String(lowestRetailer).toUpperCase()];
          if (!row || !row.querySelector(".oos-line")) {
            problems.push(lowestRetailer + ": price box carries the stock note, its store row shows no Out of stock line");
          }
        }
      }
      report(problems.length === 0, "stock " + sku,
        problems.length ? problems.join("; ") : "store rows and price box stock claims agree with the record");
    }
  }

  /* ---- Check 10: related links, answer sentence, route head
     (Dec 10, 2026 internal linking pass; strict pool aligned
     Dec 12, 2026, zxi5 pool pass) ---- */
  {
    const problems = [];
    let checkedPages = 0;
    /* Audience the way the page itself proves it for related
       matching, the same map the rendered lint builds. */
    const audienceMap = (typeof w.relatedAudience === "function")
      ? w.eval("Object.fromEntries(PRODUCTS.map(function(p){" +
          "return [p.skuId, relatedAudience(p)];}))")
      : {};
    const audienceOf = q => audienceMap[q.skuId] || null;
    globalThis.__GATE_GENERATION_MAP = w.eval(
      "Object.fromEntries(PRODUCTS.map(function(p){return [p.skuId, relatedGeneration(p)];}))");
    globalThis.__GATE_DEAD_SKUS = new Set(w.eval(
      "Object.keys(DROPS_DEAD_PHOTO_SKUS || {})"));
    for (const p of sample) {
      if (p.lowestPriceCad == null) continue;
      const sku = p.skuId;
      w.eval('navigateTo("product", ' + JSON.stringify(sku) + ')');
      for (let i = 0; i < 40; i++) {
        await sleep(50);
        if (!isSplit) break;
        const st = w.eval('DETAIL_LOAD_STATE[' + JSON.stringify(sku) + ']');
        if (st === "loaded" || st === "failed") break;
      }
      await sleep(30);
      checkedPages++;
      const app = doc.querySelector("#app");
      const appText = app ? app.textContent : "";
      const pool = strictRelatedPool(p, products, audienceOf);
      const poolSkus = new Set(pool.map(q => q.skuId));
      /* Keep comparing cap 4 (Dec 11, 2026 shorter pages pass),
         same brand cap relaxed when short (Dec 12, 2026). */
      const wantCount = relatedWantCount(p, pool);
      if (!/Keep comparing/.test(appText) && wantCount > 0) {
        problems.push(sku + ": no Keep comparing block, avoidable short" +
          " (strict pool " + pool.length + ", expected " + wantCount + ")");
      }
      const relAnchors = Array.from(app.querySelectorAll('a.related-tile[href*="/product/"]'))
        .filter(a => {
          const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
          return m && decodeURIComponent(m[1]) !== sku;
        });
      const targets = relAnchors.map(a => decodeURIComponent(/\/product\/([^/?#]+)/.exec(a.getAttribute("href"))[1]));
      const unique = Array.from(new Set(targets));
      /* A short block faults only when avoidable: the strict
         pool, brand cap relaxed, could have filled it. */
      if (unique.length < wantCount) {
        problems.push(sku + ": " + unique.length + " related targets, expected " + wantCount +
          " (avoidable short, strict pool " + pool.length + ")");
      } else if (unique.length > 4) {
        problems.push(sku + ": " + unique.length + " related targets, cap 4 exceeded" +
          " (strict pool " + pool.length + ")");
      }
      if (targets.length !== unique.length) problems.push(sku + ": duplicate related target");
      for (const t of unique) {
        if (!bySku[t]) problems.push(sku + ": related href to unknown product " + t);
        else if (!poolSkus.has(t)) {
          problems.push(sku + ": related target outside strict pool " + t);
        }
      }
      for (const a of relAnchors) {
        if (!a.textContent.trim()) problems.push(sku + ": related anchor with no visible text");
      }
      const big = doc.querySelector(".price-box .big");
      const answerPara = Array.from(app.querySelectorAll("p"))
        .find(el => /Canadian price we have read for the|recorded out of stock at every store we read/.test(el.textContent));
      if (!answerPara) problems.push(sku + ": no answer paragraph");
      else if (big) {
        const fig = (big.textContent.match(/\$[\d,]+\.\d{2}/) || [])[0];
        if (!fig || answerPara.textContent.indexOf(fig) === -1)
          problems.push(sku + ": answer paragraph does not carry the price box headline " +
            JSON.stringify(big.textContent.trim()));
      }
      if (!/price in Canada \| Canada Golf Price Watch$/.test(doc.title || "")) {
        problems.push(sku + ": route title is " + JSON.stringify(doc.title));
      }
      const canon = doc.querySelector('link[rel="canonical"]');
      const canonHref = canon ? canon.getAttribute("href") || "" : "";
      if (!canonHref.endsWith("/product/" + sku + "/")) {
        problems.push(sku + ": canonical is " + JSON.stringify(canonHref));
      }
      const metaDesc = doc.querySelector('meta[name="description"]');
      if (!metaDesc || !(metaDesc.getAttribute("content") || "").trim()) {
        problems.push(sku + ": meta description empty");
      }
    }
    if (scFirst) {
      w.eval('navigateTo("product", ' + JSON.stringify(scFirst.skuId) + ')');
      await sleep(120);
      const app = doc.querySelector("#app");
      const scLink = app ? Array.from(app.querySelectorAll("a"))
        .find(a => a.textContent.trim() === "The Scorecard") : null;
      if (!scLink) problems.push(scFirst.skuId + ": no Scorecard cross link line");
      if (app && !/This product is on/.test(app.textContent)) {
        problems.push(scFirst.skuId + ": Scorecard cross link wording absent");
      }
    }
    report(problems.length === 0, "related links and answer",
      problems.length ? problems.slice(0, 5).join("; ") + (problems.length > 5 ? "; and " + (problems.length - 5) + " more" : "")
        : checkedPages + " sampled product pages carry the expected related picks, answer figures match the price box, route head names the product, Scorecard cross link present");
  }

  /* ---- Check 7: Shop view, 24 cards, working pager, search ---- */
  w.eval('navigateTo("shop")');
  await sleep(60);
  const total = products.length;
  const totalPages = Math.ceil(total / 24);
  const cards1 = doc.querySelectorAll("#app article.tile").length;
  const range1 = /Showing 1 to 24 of ([\d,]+)/.exec(doc.body.textContent);
  /* Both pager paragraphs carry .shop-page-info; the Page line is
     the one whose text starts with "Page". */
  const info1 = Array.from(doc.querySelectorAll(".shop-page-info"))
    .find(el => /^Page \d+ of \d+$/.test(el.textContent.trim())) || null;
  let shopOk = cards1 === 24 && !!range1 && Number(range1[1].replace(/,/g, "")) === total &&
    !!info1 && info1.textContent.trim() === "Page 1 of " + totalPages;
  let shopDetail = "page 1 cards " + cards1 + ", range " + (range1 ? JSON.stringify(range1[0]) : "absent") +
    ", info " + (info1 ? JSON.stringify(info1.textContent.trim()) : "absent");
  if (shopOk) {
    const btn2 = doc.querySelector('[data-shop-page="2"]');
    if (!btn2) { shopOk = false; shopDetail += "; no page 2 button"; }
    else {
      btn2.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
      await sleep(60);
      const cards2 = doc.querySelectorAll("#app article.tile").length;
      const range2 = /Showing 25 to 48 of/.test(doc.body.textContent);
      shopOk = cards2 === 24 && range2;
      shopDetail += "; page 2 cards " + cards2 + ", range moved " + (range2 ? "yes" : "no");
    }
  }
  report(shopOk, "shop view", shopDetail);

  /* Search returns the last product in catalogue order. */
  const last = products[products.length - 1];
  const lastTitle = w.eval('productTitle(BY_SKU[' + JSON.stringify(last.skuId) + '].brand, BY_SKU[' +
    JSON.stringify(last.skuId) + '].model)');
  const expectedMatches = w.eval('PRODUCTS.filter(function(p){ return productTitle(p.brand, p.model).toLowerCase().indexOf(' +
    JSON.stringify(lastTitle.toLowerCase()) + ') !== -1; }).length');
  w.eval('shopState.search = ' + JSON.stringify(lastTitle) + '; shopState.category = "All"; shopState.page = 1; route();');
  await sleep(60);
  const searchTiles = Array.from(doc.querySelectorAll("#app article.tile"));
  const foundLast = searchTiles.some(t => t.getAttribute("data-tile-sku") === last.skuId);
  report(foundLast && searchTiles.length === Math.min(24, expectedMatches), "shop search",
    "query " + JSON.stringify(lastTitle) + ": rendered " + searchTiles.length + " tiles, record matches " +
    expectedMatches + ", last catalogue product " + last.skuId + (foundLast ? " found" : " NOT FOUND"));

  /* ---- Check 8: Iron Sets build filters ---- */
  const PB = w.eval("PRODUCT_BUILD") || {};
  const ironProducts = products.filter(p => p.category === "Iron Sets");
  const ironWithBuild = ironProducts.filter(p => PB[p.skuId]);
  function ironCount(field, value) {
    return ironProducts.filter(p => {
      const rec = PB[p.skuId];
      return rec && Array.isArray(rec[field]) && rec[field].indexOf(value) !== -1;
    }).length;
  }

  /* 8a: cross check PRODUCT_BUILD against builds.csv when the
     record file is pointed at by GATE_BUILDS_CSV. */
  const buildsPath = process.env.GATE_BUILDS_CSV || "";
  if (buildsPath) {
    if (!fs.existsSync(buildsPath)) {
      report(false, "iron builds record cross-check", "GATE_BUILDS_CSV set but not readable: " + buildsPath);
    } else {
      const csvRows = parseCsv(fs.readFileSync(buildsPath, "utf8"));
      const mism = [];
      let compared = 0;
      for (const r of csvRows) {
        const rec = PB[r.sku_id];
        if (!rec) { mism.push(r.sku_id + ": in builds.csv, missing from PRODUCT_BUILD"); continue; }
        compared++;
        const pairs = [["hands", "hands"], ["lofts", "lofts"], ["flexes", "flexes"],
                       ["shafts", "shafts"], ["set_makeup", "makeups"]];
        for (const [csvKey, pageKey] of pairs) {
          const a = splitField(r[csvKey]).slice().sort().join("|");
          const b = (rec[pageKey] || []).slice().sort().join("|");
          if (a !== b) mism.push(r.sku_id + " " + pageKey + ": builds.csv [" + a + "] != page [" + b + "]");
        }
      }
      const extra = Object.keys(PB).filter(sku => !csvRows.some(r => r.sku_id === sku));
      if (extra.length) mism.push("PRODUCT_BUILD rows with no builds.csv row: " + extra.slice(0, 5).join(", "));
      report(mism.length === 0, "builds record cross-check",
        mism.length ? mism.slice(0, 5).join("; ") + (mism.length > 5 ? "; and " + (mism.length - 5) + " more" : "")
                    : compared + " builds.csv rows match PRODUCT_BUILD field for field");
    }
  }

  /* 8b: the facet rows render in the Iron Sets view inside the
     closed Filters panel, in the Dec 12, 2026 order Brand,
     Gender, Price, Flex, Hand, with no Shaft facet and no Set
     makeup facet, and with the Hand counts the build record
     proves. */
  w.eval(`shopState.search = ""; shopState.brandSearch = "";
    shopState.retailer = null; shopState.activeCategory = null;
    shopState.generation = "All"; shopState.audience = "All";
    shopState.hideUnpriced = false; shopState.filtersOpen = false;
    shopState.facetOpen = {}; shopState.facetSearch = {};
    shopState.ironBrand = "All"; shopState.ironGender = "All";
    shopState.ironPrice = "All"; shopState.ironFlex = "All";
    shopState.ironHand = "All";
    shopState.page = 1; navigateTo("shop", "", "", "Iron Sets", null);`);
  await sleep(60);
  const ironWrap = doc.querySelector("#shop-filters-panel");
  const labels = ironWrap ? Array.from(ironWrap.querySelectorAll(".build-label")).map(el => el.textContent.trim()) : [];
  const ironLabels = labels.filter(l => l !== "Generation" && l !== "Current or prior model" && l !== "For");
  const rightChip = doc.querySelector('[data-filter-key="Iron Sets|hand"][data-filter-value="Right"]');
  const leftChip = doc.querySelector('[data-filter-key="Iron Sets|hand"][data-filter-value="Left"]');
  function chipCount(btn) {
    if (!btn) return null;
    const m = /·\s*([\d,]+)/.exec(btn.textContent);
    return m ? Number(m[1].replace(/,/g, "")) : null;
  }
  function provenHandCount(value) {
    return ironProducts.filter(p => {
      const rec = PB[p.skuId];
      if (rec && Array.isArray(rec.hands) && rec.hands.length)
        return rec.hands.indexOf(value) !== -1;
      const t = ((p.model || "") + " " + (p.notes || "")).toLowerCase();
      return value === "Right"
        ? /\bright[ -]hand/.test(t) || /\bright and left hand\b/.test(t)
        : /\bleft[ -]hand/.test(t) || /\bleft and right hand\b/.test(t);
    }).length;
  }
  const wantRight = provenHandCount("Right");
  const wantLeft = provenHandCount("Left");
  const rowsOk = !!ironWrap && ironWrap.hasAttribute("hidden") &&
    JSON.stringify(ironLabels) ===
      JSON.stringify(["Brand", "Gender", "Price", "Flex", "Hand"]) &&
    !labels.includes("Shaft") && !labels.includes("Set makeup") &&
    !doc.querySelector('[data-filter-key="Iron Sets|shaft"], [data-iron-shaft]') &&
    !doc.querySelector('[data-filter-key="Iron Sets|makeup"], [data-iron-makeup]') &&
    chipCount(rightChip) === wantRight && chipCount(leftChip) === wantLeft &&
    !!doc.querySelector('[data-filter-key="Iron Sets|brand"]') &&
    !!doc.querySelector('[data-filter-key="Iron Sets|gender"]') &&
    !!doc.querySelector('[data-filter-key="Iron Sets|price"]') &&
    !!doc.querySelector('[data-filter-key="Iron Sets|flex"]');
  report(rowsOk, "iron build filter rows",
    "labels [" + labels.join(", ") + "], panel " +
    (ironWrap && ironWrap.hasAttribute("hidden") ? "closed" : "open or missing") +
    ", Right chip " + chipCount(rightChip) + " (record " + wantRight +
    "), Left chip " + chipCount(leftChip) + " (record " + wantLeft + "), " +
    ironWithBuild.length + " of " + ironProducts.length + " iron sets carry a build row");

  /* 8c: selecting the Left hand chip narrows the rendered set to
     exactly the iron sets whose build rows carry Left. */
  let narrowOk = false, narrowDetail = "";
  if (leftChip && wantLeft > 0) {
    leftChip.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    await sleep(60);
    const rangeM = /Showing \d+ to \d+ of ([\d,]+)/.exec(doc.body.textContent);
    const shownTotal = rangeM ? Number(rangeM[1].replace(/,/g, "")) : null;
    const leftSkus = new Set(ironProducts.filter(p => {
      const rec = PB[p.skuId];
      if (rec && Array.isArray(rec.hands) && rec.hands.length)
        return rec.hands.indexOf("Left") !== -1;
      const t = ((p.model || "") + " " + (p.notes || "")).toLowerCase();
      return /\bleft[ -]hand/.test(t) || /\bleft and right hand\b/.test(t);
    }).map(p => p.skuId));
    const tiles = Array.from(doc.querySelectorAll("#app article.tile"));
    const badTiles = tiles.filter(t => !leftSkus.has(t.getAttribute("data-tile-sku")));
    narrowOk = shownTotal === wantLeft && tiles.length === Math.min(24, wantLeft) && badTiles.length === 0;
    narrowDetail = "after Left: range total " + shownTotal + " (record " + wantLeft + "), tiles " + tiles.length +
      ", tiles outside the Left set " + badTiles.length;
    /* Reset the filter so the gate leaves the page as it found it. */
    const allChip = doc.querySelector('[data-filter-key="Iron Sets|hand"][data-filter-value="All"]');
    if (allChip) { allChip.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await sleep(30); }
  } else {
    narrowDetail = "no Left chip rendered or the record holds no Left iron sets";
  }
  report(narrowOk, "iron hand filter narrows", narrowDetail);

  const failed = results.filter(r => !r.ok);
  console.log("render gate: " + (results.length - failed.length) + "/" + results.length + " checks passed" +
    (pageErrors ? " (" + pageErrors + " page script errors logged by the DOM, informational)" : ""));
  if (failed.length) {
    console.log("render gate: FAILED — publish must not proceed");
    process.exit(1);
  }
  console.log("render gate: PASSED");
  process.exit(0);
}

main().catch(e => { console.error("render gate: crashed: " + (e && e.stack || e)); process.exit(1); });
