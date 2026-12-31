#!/usr/bin/env node
/* rendered-lint.js — systematic rendered audit for Canada Golf Price
   Watch (Troy, Dec 11, 2026: find and fix issues without his
   screenshots prompting; the catch it first rule made mechanical).

   Renders EVERY product page plus every section page from the exact
   publish candidate with the page's own code in a DOM, detail reads
   injected so each product page renders settled, and checks the
   fault classes Troy's screenshots kept finding one at a time:
   duplicated facts, two savings bases, delivered equal lines, empty
   sections, disclosure claims vs the record, headline eligibility
   on proven delivered price, hidden ties, feature source
   disagreement, cross audience and cross subcategory tiles, stale
   reads unmarked, expired sale ends, price match forms, orphaned
   lines, photo missing and crop parameters, stitched fragments and
   doubled phrases, counts disagreeing across surfaces, unnamed
   terms lines, was at or below price, stock claims disagreeing on
   one page, answer sentence figures vs the price box, tile price
   vs page price, and the arithmetic behind every claim the page
   makes (gap, next store, lowest ever, only price, cheaper hidden
   stores, related tile prices, buy links).

   Usage: node rendered-lint.js [candidate] [--json] [--today YYYY-MM-DD]
   Exit 0 clean, 1 faults found. A fault class found blocks publish
   until fixed or named to Troy in the same run. */
"use strict";
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole, requestInterceptor } = require("jsdom");

const args = process.argv.slice(2);
const JSON_OUT = args.includes("--json");
const todayArg = (args.find(a => a.startsWith("--today=")) || "").split("=")[1] || null;
const candArg = args.find(a => !a.startsWith("--")) ||
  path.join(process.env.HOME, "workspace/golf-price-watch/public");

const faults = {};   // class -> {count, pages:Set, examples:[]}
const CHECKED_CLASSES = [
  "duplicated fact sentence and box","two savings bases box and card",
  "delivered equal line box","delivered equal line card","empty feature section",
  "empty section","disclosure claim without tracked link",
  "headline unproven delivered","headline not lowest proven delivered",
  "hidden headline tie","hidden next tie","cheaper unproven store hidden",
  "feature source disagreement","feature source unnamed","cross audience tile",
  "cross category tile","cross subcategory nearby tile",
  "cross subcategory same brand tile","stale read unmarked",
  "fresh read marked stale","expired sale end rendered",
  "price match paragraph form","price match on final sale price",
  "final sale line missing","orphaned sale end line","orphaned saves line",
  "photo not rendered","photo caption missing",
  "photo crop parameters","doubled word","stitched fragment",
  "glued source text","French in display copy","process wording in copy",
  "process wording in notes","count disagree","zero count chip",
  "terms line unnamed store","terms checked stale","was at or below price",
  "stated was at or below price rendered","stock claim disagrees row",
  "stock claim disagrees box and row","answer sentence missing",
  "answer figure vs box","answer store vs box","answer gap arithmetic",
  "only price claim false","lowest ever claim false","box figure vs headline record",
  "tile price vs page price","tile saves vs page saves","tile unknown product",
  "related tile price vs page","related link dead","related self link",
  "related duplicate","related short block","buy link missing",
  "buy link retailer mismatch","store row price vs record",
  "store row not in record","store rows out of price order",
  "lowest mark missing","lowest mark store vs headline",
  "box saves recorded high basis","verify line missing",
  "money format","percent claim arithmetic","duplicate product title",
  "sitemap count disagree","sitemap future lastmod","section render error",
  "product render error","tile render error","positioning line missing",
  "dead product link on section","scorecard spread arithmetic",
  "retailer count disagree","coming soon before landed",
  /* Shorter pages pass (Dec 11, 2026): every fault class fixed
     becomes a standing check the same day. */
  "related tile cap exceeded","folded section missing",
  "fold content missing from dom","fold summary missing",
  "signup form unfolded","photo price first screen",
  /* Not Stated display pass (Dec 11, 2026). */
  "visible empty section","not stated open list",
  "not stated count line missing","asset cache version missing",
  /* Prices by store redesign + shopper effort (Dec 11, 2026). */
  "store rows visible cap","buy button clipped","horizontal overflow",
  "store terms repeated","repeated text share",
  /* Judgement audit measurable classes (Dec 11, 2026). */
  "tile saves basis missing","lowest note false","empty was column",
  /* Apex MB page pass (Dec 18, 2026): the crown note and the
     answer sentence must not claim "lowest listed" while a lower
     listing on the same page is recorded sold out, and the history
     graph Low label must not sit unstacked in the edge zones where
     it glues into the Start or Now label. */
  "crown lowest claim false","graph low label overlap",
  /* Sold out row link pass (Dec 18, 2026): a sold out store row
     keeps a way through: where the record holds a product
     address for that row, the store name links to it, plain,
     never a Buy pill. */
  "sold out store link missing",
  /* Stock state pass (Dec 20, 2026): a store row whose latest
     read recorded availability states it under the store name
     (green dot In stock, red dot Out of stock), and the crown
     states the crowned row's in stock read under its store
     line. A row with no recorded availability states nothing:
     the state is never guessed. */
  "stock state line wrong",
  /* Single store price pass (Dec 18, 2026): a product with one
     store row never rendered the crown box (the verdict needs a
     rival to measure a gap against), so its only price was the
     phone store table's shrunken lowest cell at 12.5px, low in a
     tall stack of row notes: the MGI Zip Navigator page Troy
     flagged. A single store in stock page must carry the crown
     box with its headline figure, and the phone price cells must
     stand at the base cell size, never the shrink. */
  "single store price undersized",
  /* Crown crowd pass (Dec 18, 2026): the slim verdict's price
     and store name share one flex line in a narrow column, so a
     long right column (a two store tie for next, a long rival
     name, or a long featured store name) wraps the store name
     word over word and crowds the Next line: the Titleist T400
     page Troy flagged as "Crowded text." A crown in that state
     must carry the crown-crowded class, whose CSS stacks the
     phone form and gives the store name its own line. */
  "crown crowd unstacked",
  /* Crown overlap pass (Dec 21, 2026): the PXG GEN8 0311XP
     Chrome crown passed every character count trigger above
     while its store name's rendered box spilled 18px out of
     its column over the gap line, the Next line and the Buy
     button: rendered width, not character count, is the
     fault's driver (a 17 character name faults beside a
     $101.50 price and an 18 character name passes beside
     $821.09). This class judges the boxes themselves:
     tools/crown-overlap-probe.js renders the exact candidate
     in headless Chromium at 430px and writes
     crown-overlap-state.json; the findings below fault any
     crown whose measured text blocks or Buy button intersect,
     overflow the crown box, or spill out of the left column
     into the side column, and fault closed when a crowned
     page carries no measurement or the state was measured
     on a different app.js or app.css. */
  "crown overlap at phone width",
  /* Per iron pass (Dec 18, 2026): a per iron variant price
     ($436.67 at Niagara Golf Warehouse) was recorded as the
     Callaway Apex Ti Fusion set price and crowned Lowest
     listed while every other carrier sat near $2,600. For
     Iron Sets, a carrier latest price under 45 percent of
     the product's carrier median can never be a set price
     beside its peers, in stock or sold out (a sold out price
     still stands visible on the page, Dec 18, 2026 Apex MB
     rule), so it faults before publish. */
  "carrier price far under set peers",
  /* Condition fault pass (Dec 18, 2026): GlobalGolf Canada
     pages mix conditions on one page (New beside Certified
     Preowned and used grades), and the Dec 17, 2026 carrier
     discovery run recorded used grade prices against new
     products, the XXIO Prime 12 at $532.49 against a $1,199.99
     new price the clearest case. For a club product, a
     GlobalGolf Canada latest price under 70 percent of the
     lowest other carrier latest price cannot be the new
     price beside its peers, so it faults before publish.
     Scoped to club categories: GlobalGolf does not mix
     conditions on balls, shoes or soft goods, where its own
     discounting legitimately runs deeper. */
  "globalgolf price far under peers",
  /* Featured proof gate (Dec 18, 2026): the featured surfaces
     (Scorecard, Drops, and every surface the Drops list feeds)
     draw only from prices with live verification on file: the
     latest read at that store names a live read (live browser
     read, live page read, page read, correction live read, or a
     price audit correction live read) dated within the last
     14 days. A feed read never qualifies, and a carrier
     discovery read names none of the live forms. The class
     recomputes featured standing from the record, independently
     of the site's own gate, so a build that loses the gate
     faults here instead of shipping a false featured row: the
     Dec 17 carrier reads that crowned a per iron price and a
     used grade price on the Scorecard are the fault it exists
     to catch. */
  "featured row lacks live verification",
  /* Grade guard pass (Dec 18, 2026): no Used and Recycled
     product stands on a featured surface (Drops, Scorecard,
     or any list computed from them) while the section is
     barred; recycled prices are pinned grade prices and a
     grade switch otherwise reads as a false drop. */
  "recycled product in featured surface",
  /* Scorecard build pass (Dec 30, 2026, Troy's ruling the same
     day): the Scorecard's top row paired Golf Town's steel build
     of the Cleveland ZipCore XL at $879.98 with GlobalGolf
     Canada's graphite Senior listing at $1,299.99, so the $420
     gap was not like for like. A standing Scorecard row whose
     low and high legs carry different builds as stated in the
     record faults here: the build evidence is the record's own,
     first the leg listing's own address (Golf Town states the
     shaft material in its listing address), then the record
     note's retailer attributed shaft statement. A club row with
     a leg whose build the record does not state is named as a
     WARN under the same class, a gap in the check, never a
     silent pass. The app holds a build mismatched product off
     the Scorecard under the same condition (SCORECARD_BUILD_HOLD
     in app.js); this class is the independent recompute, so a
     build that loses the app hold faults at publish. */
  "scorecard build mismatch",
  /* Prerendered product page pass (Dec 29, 2026, the indexing
     fix Troy approved that day): the app shell serves every
     route with the home page's canonical in its raw HTML, so
     Google filed product pages as alternate versions of home
     and rationed the rest. The publish now carries one static
     page per product under product/<sku>/, generated by
     tools/prerender.js, each with its own self canonical and
     its price content in raw HTML. These classes judge the raw
     files in the candidate, never the rendered DOM: a raw
     canonical pointing anywhere but the page's own address
     reopens the alternate page fault, and a raw page missing
     its Prices by store table or its dated history is the thin
     page fault coming back. A product with no prerendered page
     in the candidate faults the content class once per product,
     so a publish that loses the generator step blocks here. */
  "product page raw canonical not self",
  "product page raw content missing",
  /* Women's filter pass (Dec 18, 2026): Shop carries a For row
     whose only value is Women's, driven by the record's own
     audience field (audienceRec, "womens" where proven in
     inventory.csv, blank elsewhere), never by the name and URL
     heuristic the Gender facet uses. For each category the
     rendered Women's chip count must equal the record's marked
     count in that category, the row must stand exactly where the
     category holds marked products and nowhere else, and with
     the filter on, the grid's stated total must equal that count
     and every tile shown must be a marked product. */
  "womens facet count wrong",
  /* Photo centre pass (Dec 18, 2026): on phone widths the tall
     product photo (Bags, Package Sets) is a fixed 220px img
     inside a frame the caption's one line width stretches
     wider, and with no centring the img sat hard left with a
     wide empty grey field on the right: the XXIO Ladies
     Transport page Troy flagged, measured 1px left gap against
     100.8px right at 390px, on 319 of 323 tall pages. The
     shipped CSS must centre the product photo img in its
     frame: a .product-photo img rule carrying auto side
     margins. True rendered geometry cannot be measured in
     this harness (jsdom lays nothing out), so the class holds
     the measurable CSS form, and the weekly audit carries the
     rendered phone spot check by name. */
  "product photo off centre in frame",
  /* Signup tick pass (Dec 18, 2026): the signup form field
     tick and the submit button tick state, held in their
     measurable shipped code form. */
  "signup tick missing",
  /* Scroll pop pass (Dec 18, 2026): the Shop category bar
     #shop-sticky is position:sticky, and a scroll listener
     adds a .pinned class when it sticks. The pinned styles
     once collapsed the bar from its wrapped rest height
     (238px at 390px) to a single 48px row, so the whole
     page jumped by the collapse the moment a scroll began:
     measured in headless Chrome, the first tile leapt 190px
     on a 40px scroll step. A sticky element whose height
     changes when it sticks will always pop the page, so
     the shipped CSS must give .shop-sticky one layout with
     and without .pinned: no layout property the pinned
     rule sets may differ from the base rule. True rendered
     geometry is beyond this harness, so the class holds
     the measurable CSS form and the weekly audit carries
     the headless scroll probe by name. */
  "shop sticky pin changes layout",
  /* Not stated facts line pass (Dec 18, 2026): the Product
     facts block must carry its unstated fields as ONE list
     line, "Not stated: " plus the fields joined with ", "
     in record order, last in its list and inside the See
     more facts fold when the page has one. The single field
     form used to print as a stray lowercase fragment under
     the fold ("grip not stated.", 352 pages, the Cobra
     OPTM X page Troy flagged) and the several field form
     as a separate count fold inside the block (1,159
     pages). The class faults the fragment anywhere on the
     page, the count fold inside the facts block, a missing
     or wrong labelled line against the items the record
     holds for the block, and a labelled line out of place.
     The Features section's own count fold is a designed
     element on another surface and is not this class. */
  "not stated facts line wrong",
  "related tile store unnamed","thumbnail alt missing",
  "retailer own grammar","stale headline unmarked",
  /* Quantum page pass (Dec 11, 2026). */
  "buy button word stacked","headline date prominence missing",
  "photo frame mostly empty","store terms line long",
  /* Facet sprawl pass (Dec 12, 2026): every facet sits in the
     closed Filters panel, a facet shows by default only values
     with a count of at least 3 capped at 8 (the rest behind
     Show all values with search), Iron Sets carries Brand,
     Gender, Price, Flex, Hand with no Shaft facet and no Set
     makeup facet, and the first product stays inside its fold
     budget (measured 928px at 390px wide, down from 2968px;
     the lint holds the structural form of that budget). */
  "facet chips unbounded","singleton chip default",
  "first product below fold budget","exact shaft facet iron sets",
  "set makeup facet iron sets",
  /* Iron Sets better pass (Dec 12, 2026): single clubs never sit
     in a set category, the Shop default sort is Biggest saving
     with the presentation gate ranking, and Gender counts are
     proven only, untagged never inflated into Men. */
  "single club in set category","default sort not biggest saving",
  "gender untagged inflated",
  /* Correction pass (Dec 12, 2026): loft ranges exact only, never
     an inferred ladder; brand facet values merged across casing;
     proven Gender values always show by default, never behind
     Show all. */
  "facet range ladder inferred","brand facet casing split",
  "gender proven value hidden",
  /* Biggest saving ranking pass (Dec 12, 2026): capped saving
     with an ordinary price tier, so a luxury outlier priced over
     $5,000 saving over $2,000 never sits in the first eight
     default tiles ahead of mainstream products. */
  "default first tile luxury outlier",
  /* ZXi5 page principles audit (Dec 12, 2026): Prices by store
     before Features, at least one stated feature fact visible
     without a tap, the lowest price stated at most three times
     in visible own claim copy (answer, price box, store row;
     folded copy and Keep comparing tiles excluded), related
     tiles proven on audience and generation, terms checked
     dates explicit per retailer and marked stale past 14 days,
     and no award badge wording riding on the photo record.
     Photo subject share is not measurable from the rendered
     page or the record and stays a named manual check. */
  "section order prices before features",
  "visible feature facts zero",
  "lowest price repeat count",
  "related audience unproven",
  "related generation mismatch",
  "related generation unproven",
  "terms stale unmarked",
  "terms checked date defaulted",
  "photo badge wording",
  /* Process, mixed source and photo edge pass (Dec 12, 2026):
     internal queue wording never stands in shopper visible
     copy, a visible feature fact never names a retailer other
     than the stated facts source, and product photos never
     clip their edges under object-fit cover. Related
     generation mismatch and unproven above are strengthened
     in the same pass to the strict symmetric form. */
  "process wording shopper visible",
  "mixed feature source",
  "photo edge clip",
  /* Cobra Air-X package pass (Dec 12, 2026): one store pages
     qualify lowest claims and carry no tie note, sale end
     stands in the price box only, verify line once, related
     tiles inside half to double host price unless the strict
     in band pool cannot fill four, package photo frame tall. */
  "one store tie note","one store lowest claim","sale end repeat",
  "verify line repeat","related price band","photo subject share package",
  /* Cobra Air-X remaining pass (Dec 12, 2026): the price match
     box line is one short line with exclusions in the terms fold
     only, the store section heading is Prices by store with the
     Only store read tag standing once, and Keep comparing tiles
     label Current or Prior where the record proves it. */
  "price match line long","only store repeat",
  "related generation label missing",
  /* Visual additions pass (Dec 12, 2026): phone sticky Buy
     bar, savings percent chip on the stated was basis only,
     and the history graph where the lowest listed range
     actually moved. Each check recomputes its expectation
     from the record, never from the rendered element. */
  "sticky bar overlap safe area","sparkline data exact",
  "savings percent chip arithmetic",
  /* ZXi5 visual remaining pass (Dec 12, 2026): one merged
     history summary with sparkline endpoint labels only,
     Keep comparing grids never leave a half width orphan,
     and the feature source line stays short. */
  "sparkline summary repeat","related grid orphan",
  "source line length",
  /* Troy web app larger text view (Dec 12, 2026): phone nav
     one row, store labels once with no empty labelled cells,
     back to top never overlaps the sticky Buy bar. */
  "nav wraps phone","store row labels repeated",
  "back top sticky overlap",
  /* Home web app corrections (Dec 12, 2026): a clipped phone
     nav carries a fade and arrow affordance that reverses at
     the scroll end with the active section kept visible, the
     Scorecard read date stands clear of the pencil circle
     beside a 64px thumb, the Scorecard saves figure labels
     its basis against the highest store read, home Flagged
     drops rank ordinary priced drops first under the capped
     saving rule, and home Flagged cards stand two compact
     columns on phone. */
  "nav clipped no affordance","scorecard date circle overlap",
  "saves basis unlabelled","flagged luxury first",
  "home card height",
  /* Scorecard verdict first ledger (Dec 12, 2026): store reads
     lowest first with the circle on the leading price, the gap
     verdict in the row head with the basis stated once, a second
     read within a dollar labelled essentially tied, phone rows
     inside the height budget, and an explicit View record cue
     with a full accessible row label. */
  "scorecard lowest not first",
  "scorecard verdict missing or basis repeated",
  "scorecard essentially tied unlabelled",
  "scorecard row height budget",
  "scorecard tap cue missing",
  /* Drops v7 premium ledger (Dec 13, 2026): Filters with live
     facet counts inside the other choices, ordinary ranking on
     the Drops page itself, no listed drop without a displayed
     saving under the single read big drop guard, and the premium
     density form Troy approved in the v7 sample. */
  "drops filters missing",
  "drops facet count disagree",
  "drops first tile luxury outlier",
  "drops listed without saving",
  "drops premium density cheap tells",
  /* Local rules v3 (Dec 13, 2026): trust copy said once, and
     Join by email opens the real Friday signup form. */
  "trust copy repeat",
  "join action missing or broken",
  /* Scorecard pink fix (Dec 13, 2026): dark mode never lightens
     brand red into pink. Save is brass soft at readable contrast,
     the pencil is saturated true red as a graphic mark. */
  "scorecard pink hue",
  /* Scorecard mainstream membership (Dec 13, 2026): rows are
     gear golfers actually shop for. Lowest read at or under the
     $2,500 ordinary line, gap at least $100 and 10 percent of
     the highest read, one row per category, biggest gap first.
     A luxury row leading, or standing at all while ordinary
     gaps exist, faults. */
  "scorecard luxury first",
  /* Photo health gate (Dec 14, 2026): the Samba Golf Vault photo
     404 Troy flagged by screenshot. tools/photo-health.py probes
     every latest photos.csv address before the lint and writes
     photo-health-state.json beside this file. A confirmed dead
     photo faults when it is new against the
     legacy baseline or sits on a featured surface (would-be Drops
     or Scorecard); legacy baseline dead photos warn and stay out
     of Drops through DROPS_DEAD_PHOTO_SKUS, which must equal the
     confirmed dead set exactly. Refused or unreadable hosts are
     unproven, never dead. The dead definition lives in
     tools/photo-health.py (verdicts starting "dead": GET 404 or
     410, GET 403, or GET 200 with non image content, widened
     Dec 17, 2026 for the Bulzai Odyssey fault); this lint consumes
     that state file and holds no second copy of the logic. */
  "photo url confirmed dead","photo url stale",
  "photo dead list stale","photo record differs",
  "delivered tie layout missing",
  "delivered tie verdict arithmetic",
  "delivered tie unproven ranked",
  "delivered tie row figures",
  /* Product top trim A plus Samba correction (Dec 14, 2026):
     title, checked line, big photo, verdict, folded answer,
     Prices by store. Listed, shipping and delivered together
     in the verdict; delivered only headline blocks publish. */
  "product top answer visible","product top clutter",
  "product top order","product photo fill",
  "headline listed delivered clarity",
  /* Product trim v2 one fact once (Dec 14, 2026). */
  "product repeat listed label","product repeat shipping caveat",
  "product repeat row tag","product was above fold",
  "product unlabelled photo flag","product answer fold position",
  /* Product trim v3 conditional verdict (Dec 14, 2026). */
  "conditional verdict presence","conditional verdict delivered repeat",
  "conditional verdict trivial gap","product top fold label",
  "notes fold label repeat","history summary repeat",
  /* History graph winner A (Dec 14, 2026): lowest listed by
     date, endpoint is now at latest priced read, never the
     cumulative recorded low form. */
  "history graph current endpoint",
  /* History detail winner A (Dec 14, 2026): changes table only
     in the fold, one graph on the page, no per store chart or
     legend, rows and tracked line recomputed from the record. */
  "history detail duplicate chart",
  /* Whole product page audit (Dec 14, 2026): every material
     fault class from the audit becomes a standing check. */
  "whole page h1 missing","whole page only store unlabelled",
  "whole page tied crown unlabelled","whole page was saves hidden",
  "whole page verdict buy missing","whole page sticky anchor dead",
  "whole page watch trigger undefined","whole page build line buried",
  "whole page verify after related","whole page related dead photo",
  "whole page related audience unproven","whole page spark store unnamed",
  "whole page checks count missing","whole page footer nav missing",
  "whole page share image missing","whole page row date missing",
  "whole page photo credit buried","whole page related hand mismatch",
  "whole page related pack mismatch","whole page stale saves tile",
  /* Category route audit (Dec 14, 2026): See all Bags landed on
     the whole catalogue. Every See all category link carries its
     category address, every category deep link parses to that
     category alone, and chip, band, retailer and back links keep
     the address in step with the set on screen. */
  "see all category link wrong","category deep link route wrong",
  "category address sync missing",
  "drops sheet form","drops brand cap","drops brand names single",
  "drops intro sort wording","drops address state","drops chip basis",
  /* Deferred sample winner A (Troy approved Dec 14, 2026):
     Product facts top four, shipping and returns one tap,
     related basis nearest first, chrome targets and contrast. */
  "notes wall paragraph","notes fact lost","notes fact rewritten",
  "terms nested fold","terms tap count",
  "related tile basis missing","related tile delivered wrong",
  "related order not nearest","related orphan full width",
  "image dimensions missing","image srcset missing",
  "brass small text contrast","skip link missing",
  "nav tap target under 44","closure label unproven",
  /* Cart price correction (Dec 14, 2026): listed price is
     primary, cart price secondary. Cart never headlines, ranks,
     saves or drops, and every latest cart figure stands beside
     its listed price in the store row. */
  "cart price headlines","cart secondary missing",
  "cart secondary wrong","cart drop basis",
  /* Sold out anchor fault (Dec 15, 2026): a Par Tee feed row at
     $699.99, sold out verified, headlined the Honma Beres Black
     as a buyable anchor. A sold out read keeps its dated price
     and Out of stock line, and never headlines, ranks, counts
     as a Drop, sits on the Scorecard or a related tile, claims
     the answer, or carries a Buy. Expectations recompute from
     the record evidence, never the page's own stock function. */
  "sold out price headlines","sold out tile headlines",
  "sold out drop listed","sold out buy rendered",
  "sold out scorecard ranked","sold out state unshown",
  "sold out answer claim","sold out related tile",
  /* Sold out everywhere plus left hand only (Dec 15, 2026
     evening): GreenTee Honma also sold out, so no buyable
     headline, verdict, sticky or lowest mark stands and the
     state prints plainly on tile, page and answer. The XJ
     Level 2 Golf Vault headline is left hand only and says
     so on tile, page, answer, row and sticky. */
  "sold out everywhere verdict",
  "sold out everywhere state unshown",
  "left hand only state unshown",
];
const warnings = {};
function warn(cls, page, example) {
  if (!warnings[cls]) warnings[cls] = { count: 0, pages: new Set(), examples: [] };
  const f = warnings[cls]; f.count++; if (page) f.pages.add(page);
  if (example && f.examples.length < 5) f.examples.push(page + ": " + example);
}
function fault(cls, page, example) {
  if (!faults[cls]) faults[cls] = { count: 0, pages: new Set(), examples: [] };
  const f = faults[cls];
  f.count++;
  if (page) f.pages.add(page);
  if (example && f.examples.length < 5) f.examples.push(page + ": " + example);
}
/* Photo health findings, pure so the self test can pin the
   ratchet: products is the candidate record, state is
   photo-health-state.json, dropsDeadSkus is the parsed
   DROPS_DEAD_PHOTO_SKUS list, featuredSkus the would-be Drops and
   Scorecard skus. Returns {cls, severity, sku, example} rows. */
function photoHealthFindings(products, state, dropsDeadSkus,
                             featuredSkus, todayIso) {
  const out = [];
  const add = (cls, severity, sku, example) =>
    out.push({ cls, severity, sku, example });
  if (!state || !state.products) {
    add("photo url stale", "fault", "site",
      "photo-health-state.json missing or unreadable, run " +
      "tools/photo-health.py before the lint");
    return out;
  }
  const baseline = new Set(state.baseline_dead || []);
  const featured = new Set(featuredSkus || []);
  const maxAge = state.max_age_days || 7;
  const todayMs = Date.parse(todayIso + "T00:00:00Z");
  const dead = new Set();
  products.forEach(p => {
    const rec = state.products[p.skuId];
    const photo = p.photo || {};
    if (!rec) {
      add("photo record differs", "fault", p.skuId,
        "no photo health record for candidate product");
      return;
    }
    if ((rec.image_url || "") !== (photo.imageUrl || "") ||
        (rec.retailer || "") !== (photo.retailer || "") ||
        (rec.photo_date || "") !== (photo.photoDate || ""))
      add("photo record differs", "fault", p.skuId,
        "candidate photo " + (photo.retailer || "none") + " " +
        (photo.photoDate || "") + " " + (photo.imageUrl || "none") +
        " vs record " + (rec.retailer || "none") + " " +
        (rec.photo_date || "") + " " + (rec.image_url || "none"));
    if (rec.verdict && rec.verdict.indexOf("dead") === 0) {
      dead.add(p.skuId);
      const hard = featured.has(p.skuId) || !baseline.has(p.skuId);
      add("photo url confirmed dead", hard ? "fault" : "warn", p.skuId,
        (featured.has(p.skuId) ? "featured " : "") +
        (baseline.has(p.skuId) ? "legacy baseline " : "new ") +
        "dead photo " + rec.image_url);
    } else if (rec.verdict !== "alive" && rec.verdict !== "missing") {
      add("photo url stale", "warn", p.skuId,
        rec.verdict + " photo not proven alive " + rec.image_url);
    } else if (rec.verdict === "alive") {
      const age = (todayMs -
        Date.parse((rec.checked_date || "") + "T00:00:00Z")) / 86400000;
      if (!(age >= 0 && age <= maxAge))
        add("photo url stale", featured.has(p.skuId) ? "fault" : "warn",
          p.skuId, "photo checked " + (rec.checked_date || "never") +
          ", over " + maxAge + " days before " + todayIso);
    }
  });
  const listed = new Set(dropsDeadSkus || []);
  listed.forEach(sku => {
    if (!dead.has(sku))
      add("photo dead list stale", "fault", sku,
        "in DROPS_DEAD_PHOTO_SKUS but photo not confirmed dead");
  });
  dead.forEach(sku => {
    if (!listed.has(sku))
      add("photo dead list stale", "fault", sku,
        "confirmed dead photo missing from DROPS_DEAD_PHOTO_SKUS");
  });
  return out;
}
const moneyRe = /\$([\d,]+\.\d{2})/g;
/* Prerendered product page findings, pure so synthetic cases
   prove each class: sku is the product, rawHtml the raw bytes of
   its staged product/<sku>/index.html (null when the file is
   absent), hasHistory whether the record holds any dated read
   for the product. The canonical leg reads the raw head only;
   the content leg requires the Prices by store table and, where
   the record holds history, at least one dated history entry in
   the sample's form ("Dec 29, 2026: $819.99"). */
function rawProductPageFindings(sku, rawHtml, hasHistory) {
  const out = [];
  const add = (cls, example) => out.push({ cls, sku, example });
  if (rawHtml == null) {
    add("product page raw content missing",
      "no prerendered page at product/" + sku + "/index.html in " +
      "the candidate, run tools/prerender.js on the candidate " +
      "before the lint");
    return out;
  }
  const head = rawHtml.slice(0, rawHtml.indexOf("</head>") + 7);
  const m = head.match(/<link rel="canonical" href="([^"]*)">/);
  const want = "https://canadagolfpricewatch.ca/product/" + sku + "/";
  if (!m)
    add("product page raw canonical not self",
      "raw head carries no canonical link, want " + want);
  else if (m[1] !== want)
    add("product page raw canonical not self",
      "raw canonical " + m[1] + ", want " + want);
  if (!/<h2>Prices by store<\/h2>/.test(rawHtml) ||
      !/<table>/.test(rawHtml))
    add("product page raw content missing",
      "raw page carries no Prices by store table");
  else if (hasHistory &&
      !/<li>[A-Z][a-z]{2} \d{1,2}, \d{4}: \$/.test(rawHtml))
    add("product page raw content missing",
      "raw page carries no dated price history entry though " +
      "the record holds reads for the product");
  return out;
}
function figures(text) {
  const out = [];
  let m; moneyRe.lastIndex = 0;
  while ((m = moneyRe.exec(text || ""))) out.push(Number(m[1].replace(/,/g, "")));
  return out;
}
function cents(n) { return Math.round(Number(n) * 100); }
function dayNum(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}
const MONTHS = { Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11,
  January:0,February:1,March:2,April:3,May:4,June:5,July:6,August:7,September:8,October:9,November:10,December:11 };
function parseDateText(t) {
  let m = /([A-Z][a-z]+) (\d{1,2}), (\d{4})/.exec(t || "");
  if (m && MONTHS[m[1]] != null) return Date.UTC(Number(m[3]), MONTHS[m[1]], Number(m[2])) / 86400000;
  m = /([A-Z][a-z]{2}) (\d{1,2})\b/.exec(t || "");
  if (m && MONTHS[m[1]] != null) {
    let y = Number((todayArg || new Date().toISOString()).slice(0, 4));
    const todayMonth = Number((todayArg || new Date().toISOString()).slice(5, 7)) - 1;
    if (MONTHS[m[1]] < todayMonth - 6) y += 1; /* Jan sale end read in Dec */
    if (MONTHS[m[1]] > todayMonth + 6) y -= 1;
    return Date.UTC(y, MONTHS[m[1]], Number(m[2])) / 86400000;
  }
  return null;
}
const norm = s => String(s || "").replace(/\s+/g, " ").trim();

/* Related short block, strict pool (Dec 12, 2026, zxi5 related
   pool pass): a short Keep comparing block faults only when the
   shortfall was avoidable. The pool that could have filled it is
   strict: same category, same subcategory (normalized the way
   the page itself tiers it, a leading Golf word and a trailing
   plural s ignored and Complete Set beside Package Set the same
   type), and audience and generation exact. A stated audience or
   generation takes only that same stated value, never an unstated
   candidate and never a stated mismatch; both sides unstated may
   pair, and only both unstated, so an unstated host takes no
   stated candidate either. Generation stated means the Current
   or Prior tag only, the same values the page matches on; any
   other generation wording is unstated. When that strict pool
   holds fewer than four, a block under four tiles is correct,
   however wide a looser pool would run, and no fault is raised.
   Findings on the zxi5c candidate before this pass: the two
   related short faults rested on loose pools of 49 and 150 same
   category products, and the one photo frame fault rested on
   the approved cover crop fill the old check did not recognize.
   Both short hosts are Junior and Prior, one Golf Gloves and
   one Golf Shoes, and each strict pool is 0, so one tile each
   is correct, not avoidable. After this pass the zxi5c lint
   reads 1975 product pages and 9 section pages, related short
   block 2 to 0 and photo frame mostly empty 1 to 0, total
   faults 412 to 409 across 5 to 3 classes, the remaining cross
   category and cross subcategory tile classes unchanged. */
function relatedNormSub(x) {
  let s = String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
  s = s.replace(/^golf /, "").replace(/s$/, "");
  if (s === "complete set" || s === "package set") s = "set";
  return s;
}
/* Cross subcategory tile guard (Dec 12, 2026, zxi5f normSub
   alignment): the guard judges subcategory with the same
   normalization as the strict pool above, relatedNormSub, so
   Complete Set beside Package Set (and Package Sets) is the
   same type here exactly as in the pool, the gate and the app.
   A genuinely different subcategory still faults, but only in
   the avoidable form: a same subcategory product was available
   and not picked. The zxi5e lint raised 64 faults in the two
   cross subcategory classes, every one the Complete Set beside
   Package Set pairing, because the guard carried its own
   normSub without that synonym. */
function crossSubcategoryTileFault(hostSub, tileSub, sameSubAvailable) {
  return !!(hostSub && tileSub && sameSubAvailable &&
    relatedNormSub(tileSub) !== relatedNormSub(hostSub));
}
function relatedGenerationOf(p) {
  const map = globalThis.__GENERATION_MAP;
  if (map && p && p.skuId in map) return map[p.skuId];
  return /^(Current|Prior)$/.test((p && p.generation) || "")
    ? p.generation : null;
}
function relatedExtraEligible(host, q) {
  const dead = globalThis.__DROPS_DEAD_SKUS || new Set();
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
function strictRelatedPool(host, products, audienceOfSku) {
  const hostAudience = audienceOfSku(host.skuId) || null;
  const hostGeneration = relatedGenerationOf(host);
  const hostSub = relatedNormSub(host.subcategory);
  return products.filter(q =>
    q.skuId !== host.skuId &&
    q.category === host.category &&
    relatedNormSub(q.subcategory) === hostSub &&
    q.headlinePriceCad != null && q.headlineRetailer && q.photo &&
    /* Sold out everywhere never tiles (Dec 15, 2026 stock rule;
       Dec 16, 2026: the pool counted sold out Jones bags the
       app correctly excludes, faulting short blocks that were
       correct). The pool matches app relatedPicks eligible(). */
    !q.headlineOutOfStock &&
    (audienceOfSku(q.skuId) || null) === hostAudience &&
    relatedGenerationOf(q) === hostGeneration &&
    relatedExtraEligible(host, q));
}
/* Returns the strict pool size when the short block is an
   avoidable fault, else 0: four or more strict candidates could
   have filled the block and fewer than four tiles rendered. */
function relatedShortPoolFault(host, tileCount, products, audienceOfSku) {
  if (tileCount >= 4) return 0;
  const poolSize = strictRelatedPool(host, products, audienceOfSku).length;
  return poolSize >= 4 ? poolSize : 0;
}

/* Photo frame mostly empty (Dec 12, 2026, zxi5 related pool
   pass): the approved crop fill is a pass. Object fit cover in a
   tight frame fills the frame edge to edge with no empty sides,
   so it is recognized here, not faulted for failing the older
   contain form. Contain in a tight frame still passes. The
   fault is only an empty frame form: contain (or cover) sitting
   in large frame padding, or no cover or contain sizing at all
   (no object fit cover or contain, or no frame height for the
   image to fill). Subject share stays unmeasurable in this
   harness and the photo badge wording class below is untouched;
   both remain as they were. Tight padding is at most 12px on
   any side, the bound the earlier form held; no padding stated
   is a tight frame. */
function photoFrameFaultReason(css) {
  const clean = String(css || "").replace(/\/\*[\s\S]*?\*\//g, "");
  const frameRules = [], imgRules = [];
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(",").map(s => s.trim());
    if (selectors.includes(".product-photo")) frameRules.push(m[2]);
    if (selectors.includes(".product-photo img")) imgRules.push(m[2]);
  }
  let maxPadPx = 0;
  frameRules.forEach(rule => {
    for (const d of rule.matchAll(/(?:^|;)\s*padding(?:-(?:top|right|bottom|left))?\s*:\s*([^;]+)/g)) {
      d[1].trim().split(/\s+/).forEach(v => {
        const vm = /^([\d.]+)(px|rem|em)?$/.exec(v);
        if (vm) maxPadPx = Math.max(maxPadPx,
          Number(vm[1]) * (vm[2] === "rem" || vm[2] === "em" ? 16 : 1));
        else if (v !== "0") maxPadPx = Math.max(maxPadPx, 13);
      });
    }
  });
  const fits = imgRules.flatMap(rule =>
    [...rule.matchAll(/(?:^|;)\s*object-fit\s*:\s*([a-z-]+)/g)].map(m => m[1]));
  const fit = fits.length ? fits[fits.length - 1] : null;
  const sized = imgRules.some(rule =>
    /(?:^|;)\s*(?:height|aspect-ratio)\s*:/.test(rule));
  if (fit !== "cover" && fit !== "contain")
    return "product photo img has no object-fit cover or contain sizing";
  if (!sized)
    return "product photo img object-fit " + fit +
      " with no frame height sizing";
  if (maxPadPx > 12)
    return "product photo frame padding " + maxPadPx +
      "px around object-fit " + fit + " leaves the frame mostly empty";
  return null;
}

/* Process wording shopper visible (Dec 12, 2026): internal
   queue language is process, not shopper copy. "Terms refresh
   queued.", any refresh queued or queued wording, and any
   other queue wording (recheck queue, in the queue, queued
   for refresh) faults wherever a shopper can see it without
   opening a fold, summaries and accessible labels included.
   The honest stale marker the page may print is stale wording
   with its checked date, never the queue behind it. Returns
   the matched phrases in order, longest form first so the
   example names the full wording. */
function processWordingMatches(text) {
  const t = String(text || "");
  const patterns = [
    /\bterms refresh queued\b/i,
    /\brefresh queued\b/i,
    /\bqueued\b/i,
    /\bqueueing\b/i,
    /\bqueue\b/i
  ];
  const spans = [];
  patterns.forEach(re => {
    const g = new RegExp(re.source, "gi");
    let m;
    while ((m = g.exec(t))) {
      const span = [m.index, m.index + m[0].length, m[0]];
      if (!spans.some(x => span[0] < x[1] && x[0] < span[1]))
        spans.push(span);
    }
  });
  return spans.sort((a, b) => a[0] - b[0]).map(x => x[2]);
}

/* Mixed feature source (Dec 12, 2026): the visible stated
   facts line attributes every visible fact to one retailer,
   so a visible fact naming a different retailer is mixed
   source however fully the folded source line discloses it,
   and the facts block sources must agree with each other and
   with the record. Retailer names match longest first with
   the matched span masked, so Just Golf Stuff is never also
   read as a second store inside its own name. */
function retailerNamesInText(text, retailerNames) {
  let hay = String(text || "").toLowerCase();
  const found = [];
  (retailerNames || []).slice()
    .sort((a, b) => b.length - a.length).forEach(name => {
      const needle = String(name || "").toLowerCase();
      if (!needle) return;
      let at = hay.indexOf(needle);
      while (at !== -1) {
        const before = at === 0 ? "" : hay[at - 1];
        const after = hay[at + needle.length] || "";
        if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
          found.push(name);
          hay = hay.slice(0, at) +
            " ".repeat(needle.length) + hay.slice(at + needle.length);
          break;
        }
        at = hay.indexOf(needle, at + 1);
      }
    });
  return found;
}
function statedFactsSourceOf(text) {
  const t = String(text || "").trim();
  const short = /^Facts:\s*(.+?)\s+\d+(?:\s*\([^)]*\))?(?:\s*\u00b7|\.?$)/i
    .exec(t);
  if (short) return short[1].trim();
  const m = /\bstated facts? from (.+?)(?:, read\b|\.\s*$|\.$)/i
    .exec(t);
  return m ? m[1].trim() : null;
}
/* Source line cap (Dec 12, 2026, builder forms pass): 100 chars.
   The old 96 cap was arbitrary; the longest short Facts line in
   the record runs 97 chars (cal-reva-8-set) and the ZXi5 line
   runs 73. The old long prose form still faults on form alone,
   whatever its length. */
function sourceLineLengthFault(text) {
  const t = String(text || "").trim();
  if (!/^Facts:/i.test(t)) return "feature source line is not the short Facts form: " + t;
  if (t.length > 100) return "feature source line " + t.length + " chars: " + t;
  return null;
}
/* Related orphan, builder form (Dec 12, 2026): the odd last tile
   spans both phone columns by CSS selector,
   .related-grid>.related-tile:last-child:nth-child(odd) with
   grid-column 1/-1 inside the phone media query, so no orphan
   class is required on the tile. The class form still passes
   where it stands. An odd grid with neither form faults, and a
   needless orphan class on an even grid still faults. */
function contrastRatio(fg, bg) {
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const a = lum(fg), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function relatedGridOrphanFault(count, orphanTiles, cssSpansOdd) {
  /* Deferred sample Dec 14, 2026: tiles stay in even pairs, an
     odd last tile keeps half width. A full width span faults. */
  if (cssSpansOdd)
    return "odd related tile spans full phone width";
  if (orphanTiles !== 0)
    return count + " related tiles with " + orphanTiles + " full width orphan tiles";
  return null;
}
function featureSourceLeadOf(text, retailerNames) {
  const t = String(text || "").trim();
  return (retailerNames || []).slice()
    .sort((a, b) => b.length - a.length)
    .find(name => t.toLowerCase().startsWith(String(name).toLowerCase())) || null;
}

/* Photo edge clip (Dec 12, 2026): object-fit cover crops the
   photo edges to fill its frame, so a club head or shoe toe
   at the edge of the retailer photo is cut off on the page.
   Every product photo surface, the product page photo, the
   related tile photo, the shop tile photo, the Scorecard
   thumb and the Coming Soon photo, must stand object-fit
   contain with padding on the frame or the image, so the
   whole photo shows with breathing room. Cover faults even
   with padding, contain without padding faults, and a
   surface present in the CSS with no contain sizing faults.
   A surface absent from the CSS entirely is not rendered
   and does not fault. The hero image is not a product photo
   and is not held here. Padding on the product photo frame
   stays inside the tight bound the photo frame mostly empty
   class already holds. */
const PHOTO_EDGE_SURFACES = [
  ["product-photo", ".product-photo", ".product-photo img"],
  ["related-photo", ".related-photo", ".related-photo img"],
  ["tile-photo", ".tile-photo", ".tile-photo img"],
  ["scorecard thumb", ".scorecard .sc-thumb", ".scorecard .sc-thumb img"],
  ["cs-photo", ".cs-photo", ".cs-photo img"]
];
function photoEdgeClipFaults(css) {
  const clean = String(css || "").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    rules.push([m[1].split(",").map(x => x.trim()), m[2]]);
  const reasons = [];
  for (const [label, frameSel, imgSel] of PHOTO_EDGE_SURFACES) {
    const frameRules = rules.filter(r => r[0].includes(frameSel))
      .map(r => r[1]);
    const imgRules = rules.filter(r => r[0].includes(imgSel))
      .map(r => r[1]);
    if (!frameRules.length && !imgRules.length) continue;
    const fits = imgRules.flatMap(rule =>
      [...rule.matchAll(/(?:^|;)\s*object-fit\s*:\s*([a-z-]+)/g)]
        .map(m => m[1]));
    const padValues = frameRules.concat(imgRules).flatMap(rule =>
      [...rule.matchAll(/(?:^|;)\s*padding(?:-(?:top|right|bottom|left))?\s*:\s*([^;]+)/g)]
        .flatMap(m => m[1].trim().split(/\s+/)));
    const hasPadding = padValues.some(v => {
      const vm = /^([\d.]+)(px|rem|em|%)?$/.exec(v);
      return vm && Number(vm[1]) > 0;
    });
    if (fits.includes("cover"))
      reasons.push(label + " img object-fit cover clips the photo " +
        "edges, require object-fit contain plus padding");
    else if (!fits.includes("contain"))
      reasons.push(label + " img has no object-fit contain sizing, " +
        "require object-fit contain plus padding");
    else if (!hasPadding)
      reasons.push(label + " img object-fit contain with no frame " +
        "or image padding, require contain plus padding");
  }
  return reasons;
}

/* Related generation, strict symmetric form (Dec 12, 2026):
   generation proof is exact. Both sides stated Current or
   Prior and different is a mismatch. Exactly one side stated
   is unproven whichever side carries the tag, and a year or
   other generation wording is unstated, never proof. Both
   unstated may pair. A Current tile beside a Current host,
   the ZXiR HL beside the ZXi5 form, passes and stays. */
function relatedGenerationFault(host, tile) {
  const hostGen = relatedGenerationOf(host);
  const tileGen = relatedGenerationOf(tile);
  if (hostGen && tileGen)
    return hostGen === tileGen ? null : "mismatch";
  if (hostGen || tileGen) return "unproven";
  return null;
}


/* Visual additions (Dec 12, 2026): pure recomputations shared
   by the product checks and the synthetic negative proofs.
   The sticky bar CSS must keep the bar phone only, hidden by
   default, clear of the safe area, with page bottom padding
   while it stands. The history graph series is the lowest
   listed price by read date, each store carried forward.
   The percent chip rests on the featured store stated was
   price only, never a recorded high. */
function cssRuleList(css) {
  const clean = String(css || "").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  function parse(text, media) {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open === -1) break;
      const prelude = text.slice(i, open).trim();
      let depth = 1, j = open + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
        j++;
      }
      const body = text.slice(open + 1, j - 1);
      if (/^@media\b/.test(prelude)) parse(body, prelude);
      else if (prelude && !prelude.startsWith("@"))
        prelude.split(",").map(x => x.trim()).filter(Boolean)
          .forEach(sel => rules.push({ sel, body, media }));
      i = j;
    }
  }
  parse(clean, null);
  return rules;
}
/* Unguarded matchMedia in bindStickyBuy (Dec 12, 2026 visual
   gate): the render gate DOM has no window.matchMedia, so a
   bare call throws inside route and the detail load is marked
   failed. The guard the builder landed is an early return,
   if(!window.matchMedia) return; ahead of the call, the same
   form the Scorecard pencil bind uses; an inline
   window.matchMedia && window.matchMedia(...) form is also
   guarded. Only a call with neither guard ahead of it in
   bindStickyBuy faults. */
function stickyMatchMediaUnguarded(appJs) {
  const src = String(appJs || "");
  const bindAt = src.indexOf("function bindStickyBuy");
  const scope = bindAt === -1 ? src : src.slice(bindAt);
  const call = /var phone = window\.matchMedia\(/.exec(scope);
  if (!call) return false;
  const before = scope.slice(0, call.index);
  if (/if\s*\(\s*!\s*window\.matchMedia\s*\)\s*return\s*;/.test(before))
    return false;
  if (/typeof\s+window\.matchMedia\s*===?\s*["']function["']/.test(before))
    return false;
  return true;
}
function stickyBarCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const isPhone = r => r.media && /max-width:\s*767px/.test(r.media);
  const base = rules.filter(r => !r.media && r.sel === ".sticky-buy");
  if (!base.some(r => /display\s*:\s*none/.test(r.body)))
    reasons.push("sticky bar has no display none base rule, " +
      "desktop widths would show it");
  rules.filter(r => !isPhone(r) &&
      (r.sel === ".sticky-buy" || r.sel === ".sticky-buy.show") &&
      !(r.media && /prefers-reduced-motion/.test(r.media)))
    .forEach(r => {
      if (/display\s*:\s*(block|flex)/.test(r.body) ||
          /position\s*:\s*fixed/.test(r.body) ||
          /opacity\s*:\s*1(\s|;|$)/.test(r.body))
        reasons.push("sticky bar rule outside the phone media " +
          "shows the bar: " + r.sel + " in " + (r.media || "base css"));
    });
  const phoneBar = rules.filter(r => isPhone(r) && r.sel === ".sticky-buy")
    .map(r => r.body).join(";");
  if (!phoneBar)
    reasons.push("no sticky bar rule inside the phone media query");
  else {
    if (!/position\s*:\s*fixed/.test(phoneBar) ||
        !/bottom\s*:\s*0(\s|;|$)/.test(phoneBar))
      reasons.push("phone sticky bar is not fixed to the bottom");
    if (!/opacity\s*:\s*0(\s|;|$)/.test(phoneBar) ||
        !/visibility\s*:\s*hidden/.test(phoneBar))
      reasons.push("phone sticky bar is not hidden by default");
    if (!/env\(\s*safe-area-inset-bottom/.test(phoneBar))
      reasons.push("phone sticky bar padding carries no " +
        "safe-area-inset-bottom");
  }
  const phoneShow = rules.filter(r => isPhone(r) &&
    r.sel === ".sticky-buy.show").map(r => r.body).join(";");
  if (!/opacity\s*:\s*1(\s|;|$)/.test(phoneShow) ||
      !/visibility\s*:\s*visible/.test(phoneShow))
    reasons.push("phone sticky bar has no visible show state");
  const bodyPad = rules.filter(r => isPhone(r) &&
    r.sel === "body.sticky-buy-visible").map(r => r.body).join(";");
  const padPx = /padding-bottom\s*:\s*calc\(\s*([\d.]+)px/.exec(bodyPad);
  if (!padPx || Number(padPx[1]) < 58 ||
      !/env\(\s*safe-area-inset-bottom/.test(bodyPad))
    reasons.push("no page bottom padding rule of at least the " +
      "58px bar height plus the safe area while the bar stands");
  const reduced = rules.filter(r => r.media &&
    /prefers-reduced-motion:\s*reduce/.test(r.media) &&
    r.sel === ".sticky-buy").map(r => r.body).join(";");
  if (!/transition\s*:\s*none/.test(reduced))
    reasons.push("sticky bar motion is not removed under " +
      "prefers-reduced-motion");
  return reasons;
}
function savingsChipCssFaults(css) {
  const rules = cssRuleList(css);
  const chip = rules.filter(r => r.sel === ".price-box .saves-pct")
    .map(r => r.body).join(";");
  return /display\s*:\s*inline-block/.test(chip) ? [] :
    ["savings percent chip has no .price-box .saves-pct rule"];
}
function sparklineCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  if (!rules.some(r => r.sel === ".ph-spark"))
    reasons.push("sparkline has no .ph-spark rule");
  const svg = rules.filter(r => r.sel === ".ph-spark-svg")
    .map(r => r.body).join(";");
  if (!/height\s*:\s*[\d.]+px/.test(svg))
    reasons.push("sparkline svg has no fixed height rule");
  if (!rules.some(r => r.sel === ".ph-spark-ends"))
    reasons.push("sparkline has no .ph-spark-ends endpoint rule");
  return reasons;
}
const LINT_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun",
  "Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtDateLint(iso) {
  const p = String(iso || "").split("-");
  return LINT_MONTHS[Number(p[1]) - 1] + " " + Number(p[2]) +
    ", " + p[0];
}
function moneyLint(n) {
  return new Intl.NumberFormat("en-CA",
    { style: "currency", currency: "CAD" }).format(n);
}
function lowestListedSeries(reads) {
  const priced = (reads || [])
    .map((r, idx) => ({ r, idx }))
    .filter(x => x.r.priceCad != null)
    .sort((a, b) => a.r.readDate === b.r.readDate
      ? a.idx - b.idx
      : (a.r.readDate < b.r.readDate ? -1 : 1));
  const carried = {};
  const series = [];
  let i = 0;
  while (i < priced.length) {
    const date = priced[i].r.readDate;
    while (i < priced.length && priced[i].r.readDate === date) {
      carried[priced[i].r.retailer] = priced[i].r;
      i++;
    }
    /* Sold out carried reads never set the low while a buyable
       carried read stands (Dec 15, 2026). */
    const names = Object.keys(carried);
    const buyable = names.filter(name =>
      !soldOutRecordOos({}, name, carried[name]));
    const pool = buyable.length ? buyable : names;
    let low = null, lowStore = null;
    pool.forEach(name => {
      if (low == null || cents(carried[name].priceCad) < cents(low)) {
        low = carried[name].priceCad; lowStore = name;
      }
    });
    series.push({ readDate: date, low, store: lowStore });
  }
  return series;
}
function sparklineExpected(reads) {
  const series = lowestListedSeries(reads);
  if (series.length < 2) return { eligible: false, series };
  const first = series[0], last = series[series.length - 1];
  let hiP = first.low, loP = first.low, lowPoint = first;
  series.forEach(x => {
    if (cents(x.low) > cents(hiP)) hiP = x.low;
    if (cents(x.low) < cents(loP)) { loP = x.low; lowPoint = x; }
  });
  if (cents(hiP) === cents(loP)) return { eligible: false, series };
  const lowShown = lowPoint !== first && cents(loP) !== cents(last.low);
  const endDate = iso => iso.slice(0, 4) === last.readDate.slice(0, 4)
    ? fmtDateLint(iso).replace(/, \d{4}$/, "")
    : fmtDateLint(iso);
  const summary = "Price history \u00b7 latest read " +
    fmtDateLint(last.readDate);
  const nowWord = (globalThis.__LINT_TODAY &&
    dayNum(globalThis.__LINT_TODAY) - dayNum(last.readDate) > 7)
    ? "Latest" : "Now";
  const ends = [moneyLint(first.low) + " at " + first.store +
      " \u00b7 " + endDate(first.readDate)];
  if (lowShown) ends.push("Low " + moneyLint(loP) + " at " +
    lowPoint.store + " \u00b7 " + endDate(lowPoint.readDate));
  ends.push(nowWord + " " + moneyLint(last.low) + " at " +
    last.store + " \u00b7 " + endDate(last.readDate));
  /* Accessible name, builder form (Dec 14, 2026): visible
     labels carry the short form and the aria label states
     every exact point, the recorded low, and now, the form
     app.js lowestListedSpark builds. */
  const label = "Lowest listed price by date. Start " +
    moneyLint(first.low) + " at " + first.store + " on " +
    fmtDateLint(first.readDate) + ". Recorded low " +
    moneyLint(loP) + " at " + lowPoint.store + " on " +
    fmtDateLint(lowPoint.readDate) + ". " + nowWord + " " +
    moneyLint(last.low) + " at " + last.store + " on " +
    fmtDateLint(last.readDate) + ".";
  const W = 680, H = 64, L = 4, R = 4, T = 10, B = 10;
  const iw = W - L - R, ih = H - T - B;
  const minD = dayNum(first.readDate), maxD = dayNum(last.readDate);
  const spanD = maxD - minD;
  const X = iso => spanD === 0 ? L + iw / 2
    : L + (dayNum(iso) - minD) / spanD * iw;
  let bandHi = hiP, bandLo = loP;
  const minBand = Math.max(hiP, loP) * 0.05;
  if (bandHi - bandLo < minBand) {
    const mid = (bandHi + bandLo) / 2;
    bandHi = mid + minBand / 2; bandLo = mid - minBand / 2;
  }
  const Y = v => T + (bandHi - v) / (bandHi - bandLo) * ih;
  const pt = (x, y) => x.toFixed(1) + "," + y.toFixed(1);
  let path = "M " + pt(X(first.readDate), Y(first.low));
  for (let j = 1; j < series.length; j++)
    path += " L " + pt(X(series[j].readDate), Y(series[j - 1].low)) +
      " L " + pt(X(series[j].readDate), Y(series[j].low));
  const markers = cents(loP) !== cents(last.low)
    ? [X(lowPoint.readDate).toFixed(1)] : [];
  const nowMarker = X(last.readDate).toFixed(1);
  const lowPct = Math.max(16, Math.min(84,
    X(lowPoint.readDate) / W * 100)).toFixed(1);
  return { eligible: true, series, first, last, loP, lowPoint,
    lowShown, summary, ends, label, path, markers, nowMarker,
    lowPct };
}
/* History graph endpoint faults (Dec 14, 2026): pure check
   shared by product pages and synthetic proofs. Rendered ends
   and aria against recomputed expectation and headline. The
   cumulative recorded low form faults on every leg. */
function historyEndpointFaults(exp, headlinePriceCad, rendered) {
  const out = [];
  if (!exp.eligible) {
    if (rendered.sparkCount)
      out.push("history graph renders on a flat or one date range");
    return out;
  }
  if (rendered.sparkCount !== 1) {
    out.push(rendered.sparkCount + " history graphs, expected 1");
    return out;
  }
  const ends = rendered.ends || [];
  const nowLabel = ends[ends.length - 1] || "";
  if (!/^(Now|Latest) \$/.test(nowLabel))
    out.push("right label is not Now or Latest: " + nowLabel);
  if (headlinePriceCad != null &&
      cents(exp.last.low) !== cents(headlinePriceCad))
    out.push("endpoint " + moneyLint(exp.last.low) +
      " differs from headline lowest listed " +
      moneyLint(headlinePriceCad));
  if (nowLabel.indexOf(moneyLint(exp.last.low)) === -1)
    out.push("Now label " + nowLabel + " carries no endpoint " +
      moneyLint(exp.last.low));
  if (/^Recorded low by date/.test(rendered.aria || ""))
    out.push("cumulative recorded low form stands");
  if ((rendered.aria || "").indexOf(moneyLint(exp.last.low) +
      " at " + exp.last.store + " on " +
      fmtDateLint(exp.last.readDate)) === -1)
    out.push("aria carries no Now endpoint at latest priced read " +
      fmtDateLint(exp.last.readDate));
  if (rendered.heading &&
      rendered.heading.indexOf(fmtDateLint(exp.last.readDate)) === -1)
    out.push("heading " + rendered.heading +
      " differs from latest priced read " +
      fmtDateLint(exp.last.readDate));
  return out;
}
/* History detail winner A (Dec 14, 2026): pure recomputation
   shared by product pages and synthetic proofs. Changes are a
   store price moving from that store previous priced read,
   newest first, exact to the cent. Tracked since is the first
   priced read, stores read the distinct priced stores. */
function historyDetailExpected(reads) {
  const priced = (reads || [])
    .map((r, idx) => ({ r, idx }))
    .filter(x => x.r.priceCad != null);
  if (!priced.length) return null;
  const byStore = {};
  const closing = {};
  priced.forEach(({ r, idx }) => {
    closing[r.retailer + "|" + r.readDate] =
      { retailer: r.retailer, priceCad: r.priceCad,
        readDate: r.readDate, idx,
        availability: r.availability, source: r.source };
  });
  Object.values(closing).forEach(c => {
    (byStore[c.retailer] = byStore[c.retailer] || []).push(c);
  });
  const changes = [];
  Object.keys(byStore).forEach(name => {
    const storeReads = byStore[name].sort((a, b) =>
      a.readDate === b.readDate ? a.idx - b.idx
        : (a.readDate < b.readDate ? -1 : 1));
    for (let i = 1; i < storeReads.length; i++)
      if (cents(storeReads[i].priceCad) !==
          cents(storeReads[i - 1].priceCad))
        changes.push({ retailer: name,
          readDate: storeReads[i].readDate, idx: storeReads[i].idx,
          from: storeReads[i - 1].priceCad, to: storeReads[i].priceCad,
          soldOut: soldOutRecordOos({}, name, storeReads[i]) });
  });
  changes.sort((a, b) => a.readDate === b.readDate
    ? b.idx - a.idx : (a.readDate < b.readDate ? 1 : -1));
  const dates = priced.map(x => x.r.readDate).sort();
  const first = dates[0], latest = dates[dates.length - 1];
  const stores = Object.keys(byStore).length;
  const rows = changes.map(c => {
    const fell = cents(c.to) < cents(c.from);
    const when = c.readDate.slice(0, 4) === latest.slice(0, 4)
      ? fmtDateLint(c.readDate).replace(/, \d{4}$/, "")
      : fmtDateLint(c.readDate);
    return {
      text: when + " \u00b7 " + c.retailer +
        (c.soldOut ? " \u00b7 sold out" : "") + " " +
        moneyLint(c.from) + " \u2192 " + moneyLint(c.to),
      dir: fell ? "ph-down" : "ph-up",
      aria: c.retailer + ", " + fmtDateLint(c.readDate) +
        ", price " + (fell ? "fell" : "rose") + " from " +
        moneyLint(c.from) + " to " + moneyLint(c.to) +
        (c.soldOut ? ", recorded sold out" : "") + "."
    };
  });
  return { rows, zero: changes.length === 0,
    tracked: "Tracked since " + fmtDateLint(first) + " \u00b7 " +
      stores + (stores === 1 ? " store read" : " stores read"),
    checksCount: new Set((reads || []).map(r =>
      r.retailer + "|" + r.readDate + "|" + r.priceCad)).size };
}
function historyDetailFaults(exp, rendered) {
  const out = [];
  if (!exp) {
    if (rendered.detailPresent)
      out.push("history detail stands with no priced read");
    return out;
  }
  if (!rendered.detailPresent) {
    out.push("history detail missing with priced reads");
    return out;
  }
  if (rendered.chartCount)
    out.push(rendered.chartCount +
      " per store charts in detail, expected none");
  if (rendered.legendCount)
    out.push(rendered.legendCount +
      " history legends in detail, expected none");
  if (rendered.recordedHead)
    out.push("Recorded prices heading stands in detail");
  if (rendered.graphCount > 1)
    out.push(rendered.graphCount +
      " graphs in price history, expected at most 1");
  const expTexts = exp.rows.map(r => r.text);
  if (JSON.stringify(rendered.rows || []) !==
      JSON.stringify(expTexts))
    out.push("change rows " + (rendered.rows || []).join(" | ") +
      " expected " + expTexts.join(" | "));
  const expDirs = exp.rows.map(r => r.dir);
  if (JSON.stringify(rendered.dirs || []) !==
      JSON.stringify(expDirs))
    out.push("change row directions " +
      (rendered.dirs || []).join(",") + " expected " +
      expDirs.join(","));
  const expArias = exp.rows.map(r => r.aria);
  if (JSON.stringify(rendered.arias || []) !==
      JSON.stringify(expArias))
    out.push("change row aria labels differ from the record");
  if (exp.zero && rendered.zeroLine !== "No price change recorded.")
    out.push("zero change line " + (rendered.zeroLine || "missing") +
      " expected No price change recorded.");
  if (!exp.zero && rendered.zeroLine)
    out.push("zero change line stands beside change rows: " +
      rendered.zeroLine);
  if (rendered.tracked !== exp.tracked)
    out.push("tracked line " + (rendered.tracked || "missing") +
      " expected " + exp.tracked);
  if (rendered.checksCount !== exp.checksCount)
    out.push("all checks holds " + rendered.checksCount +
      " rows, record holds " + exp.checksCount);
  if (rendered.foldLabel !== "See price history detail")
    out.push("history fold label " +
      (rendered.foldLabel || "missing"));
  return out;
}
/* Builder CSS forms (Dec 12, 2026): pure recomputations shared
   by the site checks, the product checks and the synthetic
   negative proofs. Each verifies the exact form the builder
   landed, so a visually correct page passes and a regression
   to the old visible form still faults. */
function relatedOrphanCssSpansOdd(css) {
  return cssRuleList(css).some(r =>
    r.media && /max-width:\s*767px/.test(r.media) &&
    r.sel.replace(/\s+/g, "") ===
      ".related-grid>.related-tile:last-child:nth-child(odd)" &&
    /grid-column\s*:\s*1\s*\/\s*-1/.test(r.body));
}
function relatedOrphanClassRule(css) {
  return cssRuleList(css).some(r =>
    r.sel === ".related-tile--orphan" &&
    /grid-column\s*:\s*1\s*\/\s*-1/.test(r.body));
}
/* Store labels, builder form: per row .rlabel spans stand
   visually hidden on phone (absolute, 1px, clipped) inside
   .store-ruled and display none on desktop, while one header
   row stands visible at both widths, .store-ruled .r-head
   display grid on phone and .ruled .r-head display grid on
   desktop. Visible labels therefore stand once. */
function storeLabelCssFaults(css) {
  const rules = cssRuleList(css);
  const phone = r => r.media && /max-width:\s*767px/.test(r.media);
  const desktop = r => r.media && /min-width:\s*768px/.test(r.media);
  const reasons = [];
  const phoneLabel = rules.filter(r => phone(r) &&
    (r.sel === ".store-ruled .r-cell .rlabel" ||
     r.sel === ".store-ruled .rlabel"))
    .map(r => r.body).join(";");
  if (!/position\s*:\s*absolute/.test(phoneLabel) ||
      !/width\s*:\s*1px/.test(phoneLabel) ||
      !/height\s*:\s*1px/.test(phoneLabel) ||
      !/overflow\s*:\s*hidden/.test(phoneLabel))
    reasons.push("per row store labels are not visually hidden " +
      "on phone, they would repeat beside the one header row");
  const desktopLabel = rules.filter(r => desktop(r) &&
    (r.sel === ".r-cell .rlabel" ||
     r.sel === ".store-ruled .r-cell .rlabel" ||
     r.sel === ".store-ruled .rlabel"))
    .map(r => r.body).join(";");
  if (!/display\s*:\s*none/.test(desktopLabel))
    reasons.push("per row store labels are not display none " +
      "on desktop, they would repeat beside the one header row");
  const phoneHead = rules.filter(r => phone(r) &&
    r.sel === ".store-ruled .r-head").map(r => r.body).join(";");
  if (!/display\s*:\s*grid/.test(phoneHead))
    reasons.push("store header row is not display grid on phone, " +
      "no visible store labels stand there");
  const desktopHead = rules.filter(r => desktop(r) &&
    (r.sel === ".ruled .r-head" || r.sel === ".store-ruled .r-head"))
    .map(r => r.body).join(";");
  if (!/display\s*:\s*grid/.test(desktopHead))
    reasons.push("store header row is not display grid on " +
      "desktop, no visible store labels stand there");
  return reasons;
}
/* Phone nav, builder form: nav.main is one nowrap scroll row
   and the slim header is hidden entirely on phone, so no slim
   nav can wrap. The older slim nowrap form still passes where
   the slim header stands. */
function navPhoneCssFaults(css) {
  const rules = cssRuleList(css);
  const phone = r => r.media && /max-width:\s*767px/.test(r.media);
  const reasons = [];
  const main = rules.filter(r => phone(r) && r.sel === "nav.main")
    .map(r => r.body).join(";");
  if (!/flex-wrap\s*:\s*nowrap/.test(main) ||
      !/overflow-x\s*:\s*auto/.test(main))
    reasons.push("phone main nav is not one nowrap scroll row");
  const slimHidden = rules.some(r => phone(r) && r.sel === ".slim" &&
    /display\s*:\s*none/.test(r.body));
  if (!slimHidden) {
    const slimNav = rules.filter(r => phone(r) && r.sel === ".slim nav")
      .map(r => r.body).join(";");
    const slimIn = rules.filter(r => phone(r) &&
      r.sel === ".slim .slim-in").map(r => r.body).join(";");
    if (!/flex-wrap\s*:\s*nowrap/.test(slimNav) ||
        !/overflow-x\s*:\s*auto/.test(slimNav) ||
        !/flex-wrap\s*:\s*nowrap/.test(slimIn))
      reasons.push("slim header stands on phone and its nav is " +
        "not one nowrap scroll row");
  }
  return reasons;
}
/* Back to top, builder form: while the sticky Buy bar stands
   the button lifts to bottom calc(84px plus the safe area),
   clear of the 58px bar with measured overlap zero, or it
   hides. A lift under 84px, or 84px and over with no safe
   area term, faults. */
function backTopCssFaults(css) {
  const bodies = cssRuleList(css)
    .filter(r => r.sel === "body.sticky-buy-visible .to-top")
    .map(r => r.body);
  const ok = bodies.some(body => {
    if (/display\s*:\s*none/.test(body)) return true;
    const m = /bottom\s*:\s*calc\(\s*([\d.]+)px/.exec(body);
    return !!m && Number(m[1]) >= 84 &&
      /env\(\s*safe-area-inset-bottom/.test(body);
  });
  return ok ? [] :
    ["back to top must hide or lift to bottom 84px or more " +
     "plus the safe area while sticky Buy stands"];
}
function savingsChipExpected(o) {
  if (!o.isDrop || !(o.featuredSaving > 0) ||
      o.statedWas == null || o.featuredPrice == null ||
      cents(o.statedWas) <= cents(o.featuredPrice)) return null;
  const pct = Math.round(o.featuredSaving / o.statedWas * 100);
  return pct >= 1 ? pct : null;
}

/* Synthetic negative proofs for the classes above, run with
   node rendered-lint.js --self-test. Each case states the
   verdict it must produce: an avoidable short faults, a strict
   short passes, an empty contain frame faults, the approved
   cover crop fill in a tight frame passes, Complete Set beside
   Package Set is not cross subcategory, and a genuinely
   different subcategory still faults when avoidable, queue
   wording faults in shopper copy, a visible fact naming
   another retailer is mixed source, cover faults photo edge
   clip on every surface while contain plus padding passes,
   and related generation holds its strict symmetric form. */

/* Home web app corrections (Dec 12, 2026): pure recomputations
   shared by the site checks, the home rendered checks and the
   synthetic negative proofs. Each verifies the exact form the
   builder landed, so a regression to the old home form faults. */
function cssBodies(rules, sel, mediaKind) {
  return rules.filter(r => r.sel === sel &&
    (mediaKind === "phone"
      ? (r.media && /max-width:\s*767px/.test(r.media))
      : mediaKind === "base" ? !r.media : true))
    .map(r => r.body);
}
function cssLastPx(bodies, prop) {
  let value = null;
  bodies.forEach(body => {
    const re = new RegExp("(?:^|;)\\s*" + prop +
      "\\s*:\\s*(-?[\\d.]+px|0(?=\\s*(?:;|$)))", "g");
    let m; while ((m = re.exec(body))) value = parseFloat(m[1]);
  });
  return value;
}
function navAffordanceFaults(css, js, html) {
  const rules = cssRuleList(css);
  const reasons = [];
  const phone = sel => cssBodies(rules, sel, "phone").join(";");
  const base = sel => cssBodies(rules, sel, "base").join(";");
  if (!/display\s*:\s*none/.test(base(".nav-scroll-hint")))
    reasons.push("nav scroll hint has no display none base rule, " +
      "wide screens would show it");
  if (!/width\s*:\s*100%/.test(phone(".nav-wrap")))
    reasons.push("phone nav wrap is not full width");
  const navMain = phone("nav.main");
  if (!/width\s*:\s*calc\(\s*100%\s*-\s*40px\s*\)/.test(navMain) ||
      !(cssLastPx([navMain], "padding-right") >= 44))
    reasons.push("phone nav does not reserve its own 40px hint " +
      "strip with 44px right padding, a link could sit under " +
      "the arrow");
  if (cssLastPx([phone(".nav-wrap.nav-at-end nav.main")],
        "margin-left") !== 40)
    reasons.push("at the nav scroll end the row does not shift " +
      "40px clear of the reversed hint");
  const hint = phone(".nav-scroll-hint");
  if (!/position\s*:\s*absolute/.test(hint) ||
      !/right\s*:\s*0(\s|;|$)/.test(hint) ||
      cssLastPx([hint], "width") !== 40 ||
      !/display\s*:\s*flex/.test(hint) ||
      !/opacity\s*:\s*0(\s|;|$)/.test(hint) ||
      !/visibility\s*:\s*hidden/.test(hint) ||
      !/pointer-events\s*:\s*none/.test(hint))
    reasons.push("phone nav hint is not a hidden by default 40px " +
      "absolute strip at the right edge");
  const fade = phone(".nav-scroll-hint::before");
  if (cssLastPx([fade], "width") !== 28 ||
      !/right\s*:\s*100%/.test(fade) ||
      !/linear-gradient\(\s*90deg/.test(fade))
    reasons.push("phone nav hint carries no 28px right edge fade");
  [".nav-wrap.nav-can-right .nav-scroll-hint",
   ".nav-wrap.nav-at-end .nav-scroll-hint"].forEach(sel => {
    const body = phone(sel);
    if (!/opacity\s*:\s*1(\s|;|$)/.test(body) ||
        !/visibility\s*:\s*visible/.test(body) ||
        !/pointer-events\s*:\s*auto/.test(body))
      reasons.push(sel + " does not make the hint visible and " +
        "tappable while sections stand off screen");
  });
  const atEnd = phone(".nav-wrap.nav-at-end .nav-scroll-hint");
  if (!/right\s*:\s*auto/.test(atEnd) ||
      !/left\s*:\s*0(\s|;|$)/.test(atEnd))
    reasons.push("nav hint does not reverse to the left edge at " +
      "the scroll end");
  const fadeBack = phone(".nav-wrap.nav-at-end .nav-scroll-hint::before");
  if (!/left\s*:\s*100%/.test(fadeBack) ||
      !/linear-gradient\(\s*270deg/.test(fadeBack))
    reasons.push("nav fade does not reverse with the hint at the " +
      "scroll end");
  const jsTokens = [
    ["function syncNavHint", "no syncNavHint behaviour"],
    ['classList.toggle("nav-can-right", canRight)',
      "hint does not track sections off screen to the right"],
    ['classList.toggle("nav-at-end", !canRight && canLeft)',
      "hint does not reverse only at the scroll end"],
    ["\\u2039", "reversed arrow glyph missing"],
    ["\\u203A", "forward arrow glyph missing"],
    ["Scroll navigation back to the first sections",
      "reversed hint aria label missing"],
    ["Scroll navigation to see more sections",
      "forward hint aria label missing"],
    ['addEventListener("scroll", syncNavHint',
      "hint does not follow nav scrolling"],
    ['addEventListener("resize", syncNavHint)',
      "hint does not follow resize"],
    ["back ? -1 : 1", "tapping the hint does not scroll back " +
      "at the end and forward otherwise"],
    ["bindNavHint();", "nav hint is never bound"],
    ["curRect.right > navRect.right - 44",
      "active section is not kept visible clear of the fade"]
  ];
  jsTokens.forEach(([token, reason]) => {
    if (!String(js || "").includes(token)) reasons.push(reason);
  });
  const wrapAt = String(html || "").indexOf('id="main-nav-wrap"');
  const navAt = String(html || "").indexOf('id="main-nav"');
  const hintAt = String(html || "").indexOf('id="nav-scroll-hint"');
  if (wrapAt === -1 || navAt === -1 || hintAt === -1 ||
      !(wrapAt < navAt && navAt < hintAt) ||
      !/class="nav-wrap"/.test(html) ||
      !/class="nav-scroll-hint"/.test(html) ||
      !/aria-label="Scroll navigation to see more sections"/.test(html) ||
      !/(&#8250;|\u203A)/.test(html))
    reasons.push("index carries no nav wrap with the scroll hint " +
      "button and forward arrow after the main nav");
  return reasons;
}
function scorecardDateCircleCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const pencil = cssBodies(rules, ".pencil", "any").join(";");
  const left = cssLastPx([pencil], "left");
  const top = cssLastPx([pencil], "top");
  const rightExt = left == null ? null : -left;
  const bottomExt = top == null ? null : -top;
  if (rightExt == null || bottomExt == null ||
      !/width\s*:\s*calc\(\s*100%\s*\+\s*22px\s*\)/.test(pencil) ||
      !/height\s*:\s*calc\(\s*100%\s*\+\s*16px\s*\)/.test(pencil))
    reasons.push("pencil circle geometry is not the approved " +
      "11px side and 8px top and bottom extension");
  const baseThumb = cssBodies(rules, ".scorecard .sc-thumb", "base");
  if (!(cssLastPx(baseThumb, "width") >= 64) ||
      !(cssLastPx(baseThumb, "height") >= 64))
    reasons.push("desktop Scorecard thumb is under 64 by 64px, " +
      cssLastPx(baseThumb, "width") + " by " +
      cssLastPx(baseThumb, "height") + "px");
  const phoneThumb = cssBodies(rules, ".scorecard .sc-thumb", "phone");
  if (cssLastPx(phoneThumb, "width") !== 72 ||
      cssLastPx(phoneThumb, "height") !== 72)
    reasons.push("phone Scorecard thumb is not 72 by 72px");
  ["base", "phone"].forEach(kind => {
    const wrap = cssBodies(rules, ".scorecard .sc-price-wrap", kind)
      .join(";");
    const gap = cssLastPx([wrap], "gap");
    if (!/display\s*:\s*flex/.test(wrap) || gap == null ||
        (rightExt != null && gap <= rightExt))
      reasons.push(kind + " Scorecard price and read date do not " +
        "stand side by side with a gap over the pencil circle " +
        rightExt + "px side extension, gap is " + gap + "px");
    const date = cssBodies(rules, ".scorecard .sc-read-date", kind);
    if (cssLastPx(date, "margin-top") !== 0)
      reasons.push(kind + " Scorecard read date is not on the " +
        "price line, margin-top is not 0");
  });
  const reduced = rules.filter(r => r.media &&
    /prefers-reduced-motion:\s*reduce/.test(r.media) &&
    r.sel === ".pencil path").map(r => r.body).join(";");
  if (!/stroke-dashoffset\s*:\s*0(\s|;|$)/.test(reduced) ||
      !/opacity\s*:\s*\.92/.test(reduced))
    reasons.push("pencil circle is not settled under " +
      "prefers-reduced-motion");
  return reasons;
}
function savesBasisLabelFaults(sectionLine, basisLabels, headLabels) {
  const reasons = [];
  const wantLine = "Biggest gaps first. Listed prices are dated. " +
    "Save compares the lowest read with the highest store read.";
  if (norm(sectionLine) !== wantLine)
    reasons.push("Scorecard section line does not state the basis " +
      "once, line is " + JSON.stringify(norm(sectionLine)));
  const heads = (headLabels || []).map(t => norm(t));
  if (heads.join("|") !== "PRODUCT|STORE READS LOWEST FIRST|GAP")
    reasons.push("Scorecard head labels are [" + heads.join(", ") +
      "], not Product, Store reads lowest first, Gap");
  (basisLabels || []).forEach((t, i) => {
    if (norm(t) !== "vs highest store read")
      reasons.push("Scorecard row " + (i + 1) + " verdict basis " +
        "label is " + JSON.stringify(norm(t)) +
        ", not the short vs highest store read");
  });
  if (!(basisLabels || []).length)
    reasons.push("Scorecard carries no verdict basis labels");
  return reasons;
}
function scorecardLowestFirstFaults(rows) {
  const reasons = [];
  if (!(rows || []).length) {
    reasons.push("Scorecard renders no rows");
    return reasons;
  }
  (rows || []).forEach((row, i) => {
    const reads = row.reads || [];
    const name = row.sku || ("row " + (i + 1));
    if (reads.length < 2) {
      reasons.push(name + " carries under two store reads");
      return;
    }
    for (let k = 1; k < reads.length; k++) {
      if (cents(reads[k].price) < cents(reads[k - 1].price))
        reasons.push(name + " store reads are not lowest first, " +
          reads.map(r => r.price).join(", "));
    }
    if (norm(reads[0].tag) !== "Lowest read")
      reasons.push(name + " first store read carries no Lowest " +
        "read label");
    reads.forEach((r, k) => {
      if (k > 0 && norm(r.tag) === "Lowest read")
        reasons.push(name + " read " + (k + 1) +
          " also claims Lowest read");
      if (!!r.circled !== (k === 0))
        reasons.push(name + " pencil circle state is wrong on " +
          "read " + (k + 1) + ", the circle belongs on the first " +
          "store read alone");
    });
  });
  return reasons;
}
function scorecardVerdictFaults(sectionText, rows) {
  const reasons = [];
  const text = norm(sectionText);
  if (/Saves vs highest store we read/i.test(text))
    reasons.push("Scorecard repeats the long saves basis label " +
      "instead of stating the basis once in the section head");
  const shortCount = (text.match(/vs highest store read/g) || []).length;
  if ((rows || []).length && shortCount !== rows.length)
    reasons.push("Scorecard short verdict basis label stands " +
      shortCount + " times for " + rows.length + " rows");
  (rows || []).forEach((row, i) => {
    const name = row.sku || ("row " + (i + 1));
    if (!/^Save \$[\d,]+$/.test(norm(row.verdictText)))
      reasons.push(name + " row head carries no Save verdict, " +
        "verdict is " + JSON.stringify(norm(row.verdictText)));
    if (norm(row.basisText) !== "vs highest store read")
      reasons.push(name + " verdict basis is " +
        JSON.stringify(norm(row.basisText)));
  });
  if (!(rows || []).length)
    reasons.push("Scorecard renders no verdict rows");
  return reasons;
}
function scorecardTiedFaults(rows) {
  const reasons = [];
  (rows || []).forEach((row, i) => {
    const reads = row.reads || [];
    const name = row.sku || ("row " + (i + 1));
    const lowest = Math.min(...reads.map(r => r.price));
    reads.forEach((r, k) => {
      const delta = Math.round((r.price - lowest) * 100) / 100;
      if (delta > 0 && delta <= 1 &&
          norm(r.tag) !== "Essentially tied")
        reasons.push(name + " read " + (k + 1) + " is within " +
          "a dollar of the lowest read, delta " + delta +
          ", with no Essentially tied label");
      if (delta > 1 && norm(r.tag) === "Essentially tied")
        reasons.push(name + " read " + (k + 1) +
          " claims Essentially tied at delta " + delta);
    });
  });
  return reasons;
}
function scorecardRowHeightCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const phone = sel => cssBodies(rules, sel, "phone");
  const rowBodies = phone(".scorecard .sc-row");
  let pad = null;
  rowBodies.forEach(body => {
    const m = /(?:^|;)\s*padding\s*:\s*([^;]+)/g;
    let hit; while ((hit = m.exec(body))) pad = hit[1].trim();
  });
  const padParts = pad ? pad.split(/\s+/).map(v => parseFloat(v)) : [];
  const padTop = padParts[0], padRight = padParts[1],
    padBottom = padParts.length > 2 ? padParts[2] : padParts[0],
    padLeft = padParts.length > 3 ? padParts[3] : padParts[1];
  const thumb = cssLastPx(phone(".scorecard .sc-thumb"), "height");
  const readsMargin = cssLastPx(phone(".scorecard .sc-reads"),
    "margin-top");
  const readsPad = cssLastPx(phone(".scorecard .sc-reads"),
    "padding-top");
  const readH = cssLastPx(phone(".scorecard .sc-read"), "min-height");
  const lowH = cssLastPx(phone(".scorecard .sc-read-lowest"),
    "min-height");
  const parts = [padTop, padBottom, thumb, readsMargin, readsPad,
    readH, lowH];
  if (parts.some(v => v == null || isNaN(v))) {
    reasons.push("phone Scorecard row geometry is incomplete, " +
      "padding " + pad + ", thumb " + thumb + ", reads margin " +
      readsMargin + ", reads padding " + readsPad + ", read " +
      readH + ", lowest read " + lowH);
    return reasons;
  }
  if (!(padLeft >= 14) || !(padRight >= 14))
    reasons.push("phone Scorecard row side margins are " + padLeft +
      " and " + padRight + "px, under the 14px floor");
  const base = padTop + thumb + readsMargin + 1 + readsPad + lowH +
    padBottom;
  const three = base + 2 * readH;
  const two = base + readH;
  if (three > 196)
    reasons.push("phone Scorecard three store row geometry is " +
      three + "px, over the 196px budget");
  if (two > 166)
    reasons.push("phone Scorecard two store row geometry is " +
      two + "px, over the 166px budget");
  return reasons;
}
function scorecardTapCueCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const row = cssBodies(rules, ".scorecard .sc-row", "base");
  if (!(cssLastPx(row, "min-height") >= 44))
    reasons.push("Scorecard tap row minimum height is under 44px");
  if (!rules.some(r => r.sel === ".scorecard .sc-view"))
    reasons.push("Scorecard carries no View record cue rule");
  return reasons;
}
function scorecardTapCueFaults(rows) {
  const reasons = [];
  (rows || []).forEach((row, i) => {
    const name = row.sku || ("row " + (i + 1));
    if (!/^View record/.test(norm(row.viewText)))
      reasons.push(name + " carries no View record tap cue");
    const aria = norm(row.ariaLabel);
    const wants = [row.title, row.lowStore, row.lowPriceText,
      row.lowDateText, row.saveText ? "Save " + row.saveText : ""];
    wants.forEach(want => {
      if (want && !aria.includes(norm(want)))
        reasons.push(name + " accessible row label does not name " +
          JSON.stringify(want));
    });
    if (!/^View record for /.test(aria))
      reasons.push(name + " accessible row label does not open " +
        "with View record for the product");
  });
  if (!(rows || []).length)
    reasons.push("Scorecard renders no tappable rows");
  return reasons;
}
function flaggedOrdinaryOrder(drops) {
  const priceOf = p => p.headlinePriceCad == null
    ? Infinity : p.headlinePriceCad;
  const pctOf = p => p.savingCad > 0 && p.highPriceCad > 0
    ? p.savingCad / p.highPriceCad : 0;
  return (drops || []).slice().sort((a, b) => {
    const aMissing = a.headlinePriceCad == null;
    const bMissing = b.headlinePriceCad == null;
    if (aMissing !== bMissing) return aMissing ? 1 : -1;
    if (aMissing && bMissing) return b.savingCad - a.savingCad;
    const tier = (priceOf(a) <= 2500 ? 0 : 1) -
      (priceOf(b) <= 2500 ? 0 : 1);
    if (tier) return tier;
    const rank = Math.min(b.savingCad || 0, 1000) -
      Math.min(a.savingCad || 0, 1000);
    if (rank) return rank;
    const pct = pctOf(b) - pctOf(a);
    if (pct) return pct;
    if (priceOf(a) !== priceOf(b)) return priceOf(a) - priceOf(b);
    return ((a.brand || "") + " " + (a.model || ""))
      .localeCompare((b.brand || "") + " " + (b.model || ""));
  });
}
function flaggedLuxuryFirstFaults(rendered, drops) {
  const reasons = [];
  const list = rendered || [];
  if (!list.length) {
    if ((drops || []).length)
      reasons.push("home Flagged drops renders no cards");
    return reasons;
  }
  const ordinary = (drops || []).some(p =>
    p.headlinePriceCad != null && p.headlinePriceCad <= 2500);
  if (ordinary && list[0].headlinePriceCad > 2500)
    reasons.push("home Flagged first card is luxury priced " +
      list[0].skuId + " at " + list[0].headlinePriceCad +
      " ahead of ordinary priced drops at or under 2500");
  const expected = flaggedOrdinaryOrder(drops).slice(0, list.length);
  const got = list.map(p => p.skuId).join(",");
  const want = expected.map(p => p.skuId).join(",");
  if (got !== want)
    reasons.push("home Flagged order [" + got + "] is not the " +
      "ordinary capped saving order [" + want + "]");
  return reasons;
}

function dropsPremiumCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const phoneGrid = cssBodies(rules, ".drops-grid", "phone").join(";");
  if (!/grid-template-columns\s*:\s*1fr/.test(phoneGrid) ||
      /repeat\(\s*2/.test(phoneGrid))
    reasons.push("Drops phone grid is not one editorial column, " +
      "the cramped two column form is a cheap tell");
  const baseGrid = cssBodies(rules, ".drops-grid", "base").join(";");
  if (!/grid-template-columns\s*:\s*repeat\(\s*3\s*,\s*1fr\s*\)/.test(baseGrid))
    reasons.push("Drops desktop grid is not three columns");
  const photo = cssLastPx(cssBodies(rules, ".drops-photo", "base"), "height");
  const phonePhoto = cssLastPx(cssBodies(rules, ".drops-photo", "phone"), "height");
  if (!(photo >= 190))
    reasons.push("Drops card photo height " + photo +
      "px is under the 190px premium floor, small photos are a cheap tell");
  if (!(phonePhoto >= 170))
    reasons.push("Drops phone card photo height " + phonePhoto +
      "px is under the 170px premium floor");
  /* Photo share floor: the photo frame holds at least 45 percent
     of a 400px editorial card budget. */
  if (photo != null && photo / 400 < 0.45)
    reasons.push("Drops card photo share " +
      Math.round(photo / 400 * 100) + " percent is under the 45 percent floor");
  const val = cssBodies(rules, ".drops-val", "base").join(";");
  if (/border\s*:\s*1px\s+solid/.test(val) ||
      /border-radius\s*:\s*([5-9]|\d{2,})px/.test(val))
    reasons.push("Drops facet rows are boxed chips or pills, " +
      "not ledger rows with dotted leaders");
  if (!/border-bottom\s*:\s*1px\s+dotted/.test(val))
    reasons.push("Drops facet rows carry no dotted ledger leader");
  const valH = cssLastPx(cssBodies(rules, ".drops-val", "base"), "min-height");
  if (valH !== 44)
    reasons.push("Drops sheet facet rows are " + valH + "px, not 44px targets");
  const sheet = cssBodies(rules, ".drops-sheet", "base").join(";");
  if (!/position\s*:\s*fixed/.test(sheet))
    reasons.push("Drops filters are not a fixed sheet over the list");
  const off = cssBodies(rules, ".drops-off", "base").join(";");
  if (/background\s*:\s*var\(--red\)/.test(off) ||
      /border-radius\s*:\s*([5-9]|\d{2,})px/.test(off))
    reasons.push("Drops percent chip is a red pill, red stays " +
      "rationed to the saving, the was strike and Clear all");
  const price = cssLastPx(cssBodies(rules, ".drops-card .price", "base"), "font-size");
  if (!(price >= 30))
    reasons.push("Drops card price size " + price +
      "px is under the 30px editorial floor");
  return reasons;
}

function joinActionCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const summary = cssBodies(rules, ".lr-action .fold>summary", "base").join(";");
  if (cssLastPx([summary], "min-height") !== 56)
    reasons.push("Join by email phone target min-height is " +
      cssLastPx([summary], "min-height") + "px, not 56px");
  if (/(^|;)\s*height\s*:/.test(summary) ||
      /white-space\s*:\s*nowrap/.test(summary))
    reasons.push("Join by email target has a fixed height or nowrap, " +
      "larger text would clip instead of growing it");
  const desk = rules.filter(r => r.media &&
    /min-width:\s*768px/.test(r.media) &&
    r.sel === ".lr-action .fold>summary").map(r => r.body).join(";");
  if (cssLastPx([desk], "min-height") !== 64)
    reasons.push("Join by email desktop target min-height is " +
      cssLastPx([desk], "min-height") + "px, not 64px");
  const lrRules = rules.filter(r => /^\.lr-/.test(r.sel));
  if (lrRules.some(r => /overflow\s*:\s*hidden/.test(r.body) ||
      /white-space\s*:\s*nowrap/.test(r.body)))
    reasons.push("Local rules copy can clip at larger text size " +
      "(overflow hidden or nowrap in an lr rule)");
  return reasons;
}
function scorecardPinkCssFaults(css) {
  const reasons = [];
  const dark = css.match(/@media\(prefers-color-scheme:dark\)\{([\s\S]*?)\n  \}/);
  const block = dark ? dark[1] : "";
  const hexes = [...block.matchAll(/#[0-9a-fA-F]{6}/g)].map(m => m[0].toUpperCase());
  const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16)/255);
  const hsv = h => { const [r,g,b]=rgb(h), mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
    let hue=0; if(d){ if(mx===r) hue=((g-b)/d)%6; else if(mx===g) hue=(b-r)/d+2; else hue=(r-g)/d+4; hue*=60; if(hue<0)hue+=360; }
    return {hue, sat:mx?d/mx:0, val:mx}; };
  const lum = h => { const c=rgb(h).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
    return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
  const contrast = (a,b) => { const x=lum(a),y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
  hexes.forEach(h => { const c=hsv(h);
    if ((c.hue>=320 || c.hue<=15) && c.sat<.65 && c.val>.55)
      reasons.push("Scorecard dark colour " + h + " is pink hue " +
        Math.round(c.hue) + " saturation " + Math.round(c.sat*100) + " percent"); });
  const accent = (block.match(/--sc-accent:(#[0-9a-fA-F]{6})/)||[])[1];
  if (!accent || accent.toUpperCase()!=="#D3B96F" || contrast(accent,"#0B382B")<4.5)
    reasons.push("Scorecard dark Save accent " + (accent||"missing") +
      " is not brass soft #D3B96F at 4.5 to 1 or better on deep green");
  const pencil = (block.match(/\.sc-card \.pencil path\{stroke:(#[0-9a-fA-F]{6})\}/)||[])[1];
  if (!pencil || hsv(pencil).sat<.65 || contrast(pencil,"#0B382B")<3)
    reasons.push("Scorecard dark pencil " + (pencil||"missing") +
      " is not saturated true red at 3 to 1 or better on deep green");
  return reasons;
}
function scorecardLuxuryFirstFaults(rows) {
  const reasons = [];
  const seenCats = {};
  (rows || []).forEach((row, i) => {
    const reads = row.reads || [];
    const name = row.sku || ("row " + (i + 1));
    if (reads.length < 2) return;
    const prices = reads.map(r => r.price);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const gap = Math.round((highest - lowest) * 100) / 100;
    if (lowest > 2500)
      reasons.push(name + " lowest read $" + lowest +
        " is over the $2,500 ordinary line" +
        (i === 0 ? " and leads the Scorecard" : "") +
        ", luxury gear does not stand on the Scorecard");
    if (gap < 100 || gap / highest < 0.10)
      reasons.push(name + " gap $" + gap +
        " is under the $100 and 10 percent material line");
    if (row.category) {
      if (seenCats[row.category])
        reasons.push(name + " repeats category " + row.category +
          ", one Scorecard row per category");
      seenCats[row.category] = 1;
    }
  });
  return reasons;
}
function homeCardHeightCssFaults(css) {
  const rules = cssRuleList(css);
  const reasons = [];
  const grid = cssBodies(rules, ".flagged-grid", "phone").join(";");
  if (!/grid-template-columns\s*:\s*repeat\(\s*2\s*,\s*minmax\(\s*0\s*,\s*1fr\s*\)\s*\)/.test(grid) ||
      cssLastPx([grid], "gap") !== 12)
    reasons.push("phone home Flagged cards are not two columns " +
      "with a 12px gap");
  const photo = cssBodies(rules, ".flagged-grid .tile-photo", "phone");
  if (cssLastPx(photo, "height") !== 104)
    reasons.push("phone home Flagged card photo height is " +
      cssLastPx(photo, "height") + "px, not the compact 104px");
  const panel = cssBodies(rules, ".flagged-grid .panel", "phone")
    .join(";");
  if (!/min-height\s*:\s*0(\s|;|$)/.test(panel))
    reasons.push("phone home Flagged card panel keeps a minimum " +
      "height, cards stand taller than the compact form");
  const model = cssBodies(rules, ".flagged-grid .panel .pmodel",
    "phone");
  if (cssLastPx(model, "font-size") !== 15)
    reasons.push("phone home Flagged card model size is not 15px");
  const body = cssBodies(rules, ".flagged-grid .tile .body", "phone");
  if (cssLastPx(body, "padding") !== 10)
    reasons.push("phone home Flagged card body padding is not 10px");
  const price = cssBodies(rules, ".flagged-grid .tile .price", "phone");
  if (cssLastPx(price, "font-size") !== 19)
    reasons.push("phone home Flagged card price size is not 19px");
  const see = cssBodies(rules, ".flagged-grid .tile .see", "phone");
  if (cssLastPx(see, "min-height") !== 32)
    reasons.push("phone home Flagged card record link minimum " +
      "height is not 32px");
  return reasons;
}

/* Delivered tie layout (Dec 14, 2026): expected figures are
   recomputed from current reads and delivered amounts; rendered
   verdict, divider, row arithmetic and was basis must match.
   Pure so synthetic Samba mutations prove each class. */
function deliveredTieJoinLint(names) {
  if (names.length === 1) return names[0];
  return names.slice(0, -1).join(", ") + " and " +
    names[names.length - 1];
}
function productRepeatFaults(topText, flags) {
  const out = [];
  const listed = (String(topText).match(/\blisted\b/gi) || []).length;
  if (listed > 2) out.push("listed label " + listed + " times");
  const caveat = (String(topText).match(
    /Online shipping not proven/gi) || []).length;
  if (caveat > 1 || flags.verdictDeliveredLine)
    out.push("shipping caveat repeated");
  if (flags.rowTags) out.push("row rank tag repeats verdict");
  if (flags.wasAboveFold) out.push("was line above fold");
  if (flags.photoFlag) out.push("unlabelled photo flag");
  if (flags.foldBeforePrices) out.push("answer fold before Prices");
  return out;
}
function deliveredTieFaults(expected, rendered) {
  const out = { layout: [], verdict: [], unproven: [], rows: [] };
  if (!expected.qualifies) {
    if (rendered.hasBox || rendered.rows.length)
      out.layout.push("delivered tie layout rendered where the " +
        "record does not qualify");
    return out;
  }
  if (rendered.hasBox)
    out.layout.push("tie page renders a verdict box, rows only expected");
  if (rendered.rows.length !== expected.rows.length)
    out.layout.push(rendered.rows.length + " delivered tie rows, " +
      "expected " + expected.rows.length);
  if (rendered.mainBuyCount)
    out.layout.push("duplicate main Buy button inside delivered " +
      "tie verdict box");
  const verdict = norm(rendered.verdictText);
  if (verdict)
    out.verdict.push("tie page verdict text stands: " +
      verdict.slice(0, 140));
  const crown = rendered.rows.find(r =>
    r.retailer === expected.featured);
  const crownText = crown ? norm(crown.text) : "";
  /* Crown words follow the record state (Dec 18, 2026, Apex MB
     pass): in the cheaper sold out state (expected.cheaperOos,
     computed by crownCheaperOos exactly as crownLowestFindings
     computes it) the crown must read lowest in stock; in every
     other state it must read lowest listed and the in stock
     words fault, so the two crown checks can never disagree. */
  if (expected.cheaperOos) {
    if (!crown || !/(Lowest in stock|Tied lowest in stock)/.test(crownText))
      out.verdict.push("crown row does not carry lowest in stock once");
  } else if (!crown ||
      !/(Lowest listed|Tied lowest listed|Only store read)/.test(crownText) ||
      /(Lowest in stock|Tied lowest in stock)/.test(crownText))
    out.verdict.push("crown row does not carry lowest listed once");
  if (rendered.dividerBeforeFirstUnproven)
    out.unproven.push("listed ranking must not divider off unproven rows");
  expected.rows.forEach((exp, idx) => {
    const got = rendered.rows[idx];
    if (!got) return;
    if (got.retailer !== exp.retailer)
      out.rows.push("row " + (idx + 1) + " is " + got.retailer +
        ", expected " + exp.retailer);
    const wantPrice = exp.listed;
    if (got.price == null || cents(got.price) !== cents(wantPrice))
      out.rows.push(exp.retailer + " row price " + got.price +
        ", expected " + wantPrice);
    const text = norm(got.text);
    if (exp.delivered != null) {
      if (cents(exp.delivered) > cents(exp.listed)) {
        const want = "+ " +
          moneyLint((cents(exp.delivered) - cents(exp.listed)) / 100) +
          " shipping = " + moneyLint(exp.delivered) + " delivered online";
        if (!text.includes(want))
          out.rows.push(exp.retailer + " row arithmetic missing " +
            want + ": " + text.slice(0, 140));
      } else if ((cents(exp.listed) !== cents(expected.headline) &&
            false) ||
          !/(Free shipping|Shipping included)/.test(text)) {
        out.rows.push(exp.retailer + " delivered equals listed " +
          "without free or included shipping stated: " +
          text.slice(0, 140));
      }
      if (got.actionText && got.actionText !== "Buy")
        out.rows.push(exp.retailer + " proven row action is " +
          got.actionText + ", expected Buy");
    } else {
      if (!got.unprovenClass)
        out.unproven.push(exp.retailer + " online shipping " +
          "unproven note missing");
      if (got.actionText && got.actionText !== "Buy")
        out.unproven.push(exp.retailer + " listed row action " +
          "is " + got.actionText + ", expected Buy");
      if (!/(Shipping not stated|Fee under the free shipping threshold not stated|Shipping terms do not state a fee we can add)/.test(text))
        out.rows.push(exp.retailer + " unproven row does not " +
          "state listed only with the shipping reason: " +
          text.slice(0, 140));
    }
  });
  if (expected.wasGroups.length) {
    const want = "Was " + expected.wasGroups.map(g =>
      (cents(g.was) === cents(expected.headline)
        ? "the same figure" : moneyLint(g.was)) +
      " at " + deliveredTieJoinLint(g.names)
    ).join(", ") + ".";
    if (norm(rendered.wasText) !== want)
      out.rows.push("was basis line is " +
        norm(rendered.wasText).slice(0, 140) +
        ", expected " + want);
  } else if (norm(rendered.wasText)) {
    out.rows.push("was basis line rendered with no stated was " +
      "above listed: " + norm(rendered.wasText).slice(0, 140));
  }
  return out;
}

/* Trim v3 conditional verdict: present only at $5 and 2 percent
   of next listed, slim, no delivered repeat, no trivial gap,
   short fold labels, no notes or history summary repeat. */
function conditionalVerdictFaults(expected, rendered) {
  const out = { presence: [], delivered: [], trivial: [],
    fold: [], notes: [], history: [] };
  const want = !expected.soldOutEverywhere &&
    !!(expected.rivals && expected.rivals.length &&
    expected.gapCents >= 500 &&
    expected.gapCents * 100 >= 2 * cents(expected.nextAmount));
  /* Single crown form (Dec 18, 2026): a one store page carries
     its price in the single crown box, which is a price
     presentation, not a gap verdict, so gap presence logic does
     not apply; the box must be the single crown form, and its
     absence is owned by the single store price undersized
     class. */
  if (expected.singleCrown) {
    if (rendered.hasVerdict && !rendered.hasSingleCrown)
      out.presence.push("verdict present on a one store page " +
        "but not in the single crown form: " +
        norm(rendered.verdictText).slice(0, 120));
  } else if (want !== !!rendered.hasVerdict)
    out.presence.push("verdict " + (rendered.hasVerdict
      ? "present" : "absent") + ", gap " + expected.gapCents +
      " cents against next " + expected.nextAmount);
  const verdict = norm(rendered.verdictText);
  if (rendered.hasVerdict && want) {
    const gapMoney = expected.gapCents % 100 === 0
      ? "$" + (expected.gapCents / 100).toLocaleString("en-CA")
      : moneyLint(expected.gapCents / 100);
    const wantGap = gapMoney + " under " +
      deliveredTieJoinLint(expected.rivals);
    if (!verdict.includes("LOWEST LISTED") ||
        !verdict.includes(moneyLint(expected.headline)) ||
        !verdict.includes(expected.featured) ||
        !verdict.includes(wantGap))
      out.presence.push("slim verdict missing lowest, figure, " +
        "store or exact gap " + wantGap + ": " +
        verdict.slice(0, 160));
    if (expected.featuredDelivered == null &&
        !verdict.includes("Shipping not stated"))
      out.presence.push("verdict shipping caveat missing");
  }
  if (/LOWEST DELIVERED/.test(verdict) ||
      (verdict.indexOf("delivered") !== -1 &&
       verdict.indexOf("delivered") < verdict.indexOf("LOWEST LISTED")))
    out.delivered.push("delivered figure leads verdict: " +
      verdict.slice(0, 140));
  if (/\d+\u00a2 under|Listed tie|Call it a .*tie/.test(verdict))
    out.trivial.push("trivial gap claim in verdict: " +
      verdict.slice(0, 140));
  if (rendered.foldLabel !== "Full answer")
    out.fold.push("top fold label is " +
      JSON.stringify(rendered.foldLabel));
  if (rendered.emailLabel &&
      rendered.emailLabel !== "Email me at a new low")
    out.fold.push("email label is " +
      JSON.stringify(rendered.emailLabel));
  if (/See product notes/.test(rendered.notesText || ""))
    out.notes.push("See product notes repeats Notes heading");
  if (rendered.historySummary)
    out.history.push("history summary sentence stands: " +
      norm(rendered.historySummary).slice(0, 120));
  if (rendered.historyHeading &&
      !/^Price history \u00b7 latest read /.test(
        rendered.historyHeading))
    out.history.push("history heading carries no latest read: " +
      rendered.historyHeading);
  return out;
}

function cartPriceFindings(p, renderedText) {
  const out = [];
  const latest = {};
  (p.reads || []).forEach(r => {
    if (r.priceCad == null) return;
    if (!latest[r.retailer] || r.readDate >= latest[r.retailer].readDate)
      latest[r.retailer] = r;
  });
  const rows = Object.values(latest);
  const cartRows = rows.filter(r => r.cartPriceCad != null &&
    cents(r.cartPriceCad) < cents(r.priceCad));
  const minListed = rows.length ?
    Math.min(...rows.map(r => cents(r.priceCad))) : null;
  cartRows.forEach(r => {
    if (p.headlineListedPriceCad != null &&
        cents(p.headlineListedPriceCad) === cents(r.cartPriceCad) &&
        cents(p.headlineListedPriceCad) !== minListed)
      out.push({ cls:"cart price headlines",
        example:"headline " + p.headlineListedPriceCad +
          " is cart price at " + r.retailer +
          ", listed there " + r.priceCad });
    const want = moneyLint(r.cartPriceCad) + " in cart";
    const shownCount = String(renderedText || "").split(want).length - 1;
    if (shownCount < 2)
      out.push({ cls:"cart secondary missing",
        example:r.retailer + " " + want + " must stand in store row and answer, shown " + shownCount });
    if (p.savingCad > 0 && p.highPriceCad != null &&
        cents(p.savingCad) === cents(p.highPriceCad) - cents(r.cartPriceCad) &&
        cents(p.savingCad) !== cents(p.highPriceCad) -
          cents(p.headlineListedPriceCad))
      out.push({ cls:"cart drop basis",
        example:"saving " + p.savingCad + " rests on cart " +
          r.cartPriceCad });
  });
  const shown = [...String(renderedText || "")
    .matchAll(/\$([0-9,]+\.[0-9]{2}) in cart/g)]
    .map(m => cents(Number(m[1].replace(/,/g, ""))));
  shown.forEach(v => {
    if (!cartRows.some(r => cents(r.cartPriceCad) === v))
      out.push({ cls:"cart secondary wrong",
        example:"rendered cart cents " + v + " not in record" });
  });
  return out;
}
/* Sold out findings, pure so synthetic Honma mutations prove each
   class. Record evidence only: a latest read carrying availability
   sold_out (or the out_of_stock variant token app.js also reads as
   sold out, Dec 18, 2026), a source line stating sold out, or a
   details stock note read at that store on that read date. ctx carries rendered
   facts: text, answerText, rows [{name,oos}], buyRetailers,
   inDrops, scorecardRetailers, relatedTargets [{skuId,
   headlineOutOfStock}], tilePrice. */
function soldOutLatest(p) {
  const latest = {};
  (p.reads || []).forEach(r => {
    if (r.priceCad == null) return;
    if (!latest[r.retailer] || r.readDate >= latest[r.retailer].readDate)
      latest[r.retailer] = r;
  });
  return latest;
}
function soldOutRecordOos(p, retailer, read) {
  if (!read) return false;
  /* Mirrors app.js readIsOutOfStock exactly (Dec 18, 2026 lintfix):
     the renderer treats availability "out_of_stock" as sold out
     evidence alongside the canonical "sold_out", so this check must
     too, or it faults pages for rendering the record's stock fact.
     The canonical record token stays "sold_out"; the 46 rows that
     carried the variant token were normalized in the record the same
     day, and this leg stands so the two computations cannot drift
     apart on the token again. */
  if (read.availability === "sold_out" ||
      read.availability === "out_of_stock") return true;
  if (read.availability === "in_stock") return false;
  if (/\bsold out\b/i.test(String(read.source || ""))) return true;
  const d = p.details;
  return !!(d && d.stockNote && d.sourceRetailer === retailer &&
    d.sourceDate === read.readDate);
}
/* Crown lowest claim truth (Dec 18, 2026, Apex MB page pass):
   pure so synthetic cases prove it. When a buyable latest read
   stands and another store's latest read is recorded sold out at
   a lower price, no rendered surface on the product page may call
   the buyable price "lowest listed": the crown note must read
   lowest in stock, and the answer sentence must read lowest in
   stock. ctx carries crownTexts (every .crown-note text on the
   page) and answerText. */
/* The cheaper sold out state, shared by crownLowestFindings
   and the delivered tie crown check so the two always agree:
   the names of stores whose latest read is recorded sold out
   below the lowest buyable latest read. */
function crownCheaperOosList(p) {
  const latest = soldOutLatest(p);
  const names = Object.keys(latest);
  const oos = names.filter(n => soldOutRecordOos(p, n, latest[n]));
  const buyable = names.filter(n => !oos.includes(n));
  if (!buyable.length || !oos.length) return [];
  const lowestBuyable = Math.min.apply(null,
    buyable.map(n => latest[n].priceCad));
  return oos.filter(n => latest[n].priceCad < lowestBuyable);
}
function crownCheaperOos(p) {
  return crownCheaperOosList(p).length > 0;
}
function crownLowestFindings(p, ctx) {
  ctx = ctx || {};
  const out = [];
  const cheaperOos = crownCheaperOosList(p);
  if (!cheaperOos.length) return out;
  const add = (cls, example) => out.push({ cls, example });
  (ctx.crownTexts || []).forEach(t => {
    if (/\bLowest listed\b/.test(t) || /\bTied lowest listed\b/.test(t))
      add("crown lowest claim false",
        "crown note \"" + String(t).slice(0, 80) + "\" while " +
        cheaperOos.join(", ") + " lists lower recorded sold out");
  });
  if (ctx.answerText &&
      /lowest listed Canadian price we have read/.test(ctx.answerText))
    add("crown lowest claim false",
      "answer sentence claims lowest listed while " +
      cheaperOos.join(", ") + " lists lower recorded sold out: " +
      String(ctx.answerText).slice(0, 120));
  return out;
}
/* Graph Low label overlap (Dec 18, 2026, Apex MB page pass): pure
   so synthetic cases prove it. The Low label centred on its date
   in the edge zones (55 percent or more, 35 percent or less of
   the span, after the build's 16 to 84 clamp) collides with the
   Now or Start label on the same line; the build must render the
   stacked form there. ctx carries lowPct (the rendered left
   percent, or null when no Low label renders) and stacked. */
function graphLabelFindings(ctx) {
  ctx = ctx || {};
  const out = [];
  if (ctx.lowPct == null || ctx.stacked) return out;
  if (ctx.lowPct >= 55 || ctx.lowPct <= 35)
    out.push({ cls:"graph low label overlap",
      example:"Low label centred at " + ctx.lowPct +
        "% unstacked, in the Start/Now collision zone" });
  return out;
}
/* Sold out store link (Dec 18, 2026): pure so synthetic cases
   prove it. A store row recorded sold out carries no Buy pill
   (the "sold out buy rendered" class), and where the record
   holds a product address for that row's read, the store name
   on the row must link to that exact address, so a sold out
   listing still leaves the shopper a way through. ctx carries
   oos (the record state for the row), productUrl (the recorded
   address, or null) and nameHref (the href of the anchor inside
   the row's store name, or null). */
function soldOutStoreLinkFindings(ctx) {
  ctx = ctx || {};
  const out = [];
  if (!ctx.oos || !ctx.productUrl) return out;
  if (ctx.nameHref !== ctx.productUrl)
    out.push({ cls:"sold out store link missing",
      example:"sold out row store name href " +
        (ctx.nameHref || "none") + ", record " + ctx.productUrl });
  return out;
}
/* Stock state line (Dec 20, 2026): pure so synthetic cases
   prove it. Record evidence only: each store row's latest
   priced read and its recorded availability token (in_stock,
   sold_out, the out_of_stock variant token app.js also reads
   as sold out, or none). ctx carries rows [{name, availability,
   stockIn, stockOut, hasBuy}] read off the rendered rows
   (.stock-line.stock-in / .stock-line.stock-out presence and
   any Buy pill in the row) and crown {store, availability,
   readDateText, lineText}: the crowned store named by the
   rendered verdict store line, that row's latest read token
   and its date in site form, and the rendered crown stock
   line text or null. The crown leg applies only where the
   page renders a verdict store line; with none, a crown stock
   line must not stand either. */
function stockStateFindings(ctx) {
  ctx = ctx || {};
  const out = [];
  (ctx.rows || []).forEach(r => {
    const tok = r.availability || "";
    const isIn = tok === "in_stock";
    const isOut = tok === "sold_out" || tok === "out_of_stock";
    if (isIn && !r.stockIn)
      out.push({ cls:"stock state line wrong",
        example:r.name + " latest read is in_stock but the row " +
          "renders no In stock line" });
    if (isOut && !r.stockOut)
      out.push({ cls:"stock state line wrong",
        example:r.name + " latest read is sold out but the row " +
          "renders no Out of stock line" });
    if (isOut && r.hasBuy)
      out.push({ cls:"stock state line wrong",
        example:r.name + " sold out row renders a Buy pill" });
    if (!isIn && !isOut && (r.stockIn || r.stockOut))
      out.push({ cls:"stock state line wrong",
        example:r.name + " latest read records no availability " +
          "but the row renders a stock line" });
  });
  const c = ctx.crown;
  if (c) {
    if (c.store && c.availability === "in_stock") {
      const want = "In stock at " + c.store + ", read " +
        c.readDateText;
      if (c.lineText == null)
        out.push({ cls:"stock state line wrong",
          example:"crown names " + c.store + ", whose latest " +
            "read is in_stock, but renders no crown stock line" });
      else if (c.lineText !== want)
        out.push({ cls:"stock state line wrong",
          example:"crown stock line reads \"" + c.lineText +
            "\", record says \"" + want + "\"" });
    } else if (c.lineText != null) {
      out.push({ cls:"stock state line wrong",
        example:"crown renders the stock line \"" + c.lineText +
          "\" but the crowned row's latest read records no " +
          "in_stock availability" });
    }
  }
  return out;
}
/* Single store crown (Dec 18, 2026, MGI Zip Navigator page
   pass): pure so synthetic cases prove it. A product with
   exactly one store row, a priced headline and a headline that
   is not out of stock must carry a price box holding the
   headline figure: the crown is the page's full size price
   presentation, and without it the only price on the page is
   the store row's cell. Sold out headlines keep the SOLD OUT
   box and unpriced pages the unpriced box; both are judged by
   their own classes, so this one stays out of their way.
   ctx carries storeCount (distinct retailers in the record's
   latest reads), hasPrice, headlineOos, boxPresent and
   boxCarriesFigure (the rendered price box text names the
   headline figure). */
function singleStoreCrownFindings(p, ctx) {
  ctx = ctx || {};
  const out = [];
  if (ctx.storeCount !== 1 || !ctx.hasPrice || ctx.headlineOos)
    return out;
  if (!ctx.boxPresent)
    out.push({ cls:"single store price undersized",
      example:"single store page renders no crown box; the only " +
        "price is the store row cell" });
  else if (!ctx.boxCarriesFigure)
    out.push({ cls:"single store price undersized",
      example:"single store crown box does not carry the " +
        "headline figure" });
  return out;
}
/* Crown crowd state (Dec 18, 2026, Titleist T400 page pass):
   pure so synthetic cases prove it. The crowded state is a
   property of the crown's own text: the gap names two or more
   rival stores (a tie for next), or any rival named in the gap
   or Next line runs 20 or more characters, or the featured
   store name runs 20 or more characters. A slim verdict in
   that state must carry the crown-crowded class, whose CSS
   gives the store name its own line and stacks the phone
   form; without the class the store name wraps word over
   word beside the price and crowds the Next line.
   ctx carries hasSlimVerdict, rivalCount, rivalNames,
   featuredStore and boxCrowded. */
function crownCrowdState(ctx) {
  ctx = ctx || {};
  if ((ctx.rivalCount || 0) >= 2) return true;
  if ((ctx.rivalNames || []).some(n => String(n).length >= 20))
    return true;
  return String(ctx.featuredStore || "").length >= 20;
}
function crownCrowdFindings(ctx) {
  ctx = ctx || {};
  const out = [];
  if (!ctx.hasSlimVerdict || !crownCrowdState(ctx)) return out;
  if (!ctx.boxCrowded)
    out.push({ cls:"crown crowd unstacked",
      example:"crown in the crowded state (rivals " +
        (ctx.rivalNames || []).join(" and ") + ", featured " +
        (ctx.featuredStore || "") + ") carries no crown-crowded " +
        "class, so the store name wraps beside the price" });
  return out;
}
/* Crown overlap at phone width (Dec 21, 2026): pure, over the
   boxes tools/crown-overlap-probe.js measured on the exact
   candidate in a real layout engine at 430px. measured is the
   per page state entry: { form, crowded, intersections,
   overflow, spill }. A null entry means the page renders a
   crown but the probe never measured it, which faults closed:
   an unmeasured crown is an unproven crown. An intersection
   is two crown leaf boxes (text blocks, the Buy button)
   overlapping by more than 1px on both axes; overflow is a
   leaf box extending past the crown box; spill is a left
   column leaf's right edge passing the side column's left
   edge in the two column form. */
function crownOverlapFindings(measured) {
  const out = [];
  if (!measured) {
    out.push({ cls:"crown overlap at phone width",
      example:"crown page carries no phone width box " +
        "measurement; run tools/crown-overlap-probe.js on " +
        "the candidate before the lint" });
    return out;
  }
  if (measured.form === "error") {
    out.push({ cls:"crown overlap at phone width",
      example:"crown probe could not render this page: " +
        (measured.err || "unknown error") });
    return out;
  }
  (measured.intersections || []).forEach(h => out.push({
    cls:"crown overlap at phone width",
    example:"crown blocks intersect at 430px: " + h.a + " (\"" +
      h.aText + "\") over " + h.b + " (\"" + h.bText + "\") by " +
      h.ox + "x" + h.oy + "px" }));
  (measured.overflow || []).forEach(o => out.push({
    cls:"crown overlap at phone width",
    example:"crown block " + o.label + " (\"" + o.text +
      "\") extends " + o.dx + "px past the crown box at 430px" }));
  (measured.spill || []).forEach(s => out.push({
    cls:"crown overlap at phone width",
    example:"crown block " + s.label + " (\"" + s.text +
      "\") spills " + s.dx + "px into the side column at 430px" }));
  return out;
}
/* Carrier price far under set peers (Dec 18, 2026, per iron
   pass): pure so synthetic cases prove it. Record evidence
   only: for an Iron Sets product, each carrier's latest
   listed price (soldOutLatest, the same latest per retailer
   recomputation the sold out classes use, which counts sold
   out carriers because their price still stands visible on
   the page). With at least two carriers, a latest price
   under 45 percent of the median of the product's carrier
   latest prices is not a set price beside its peers: the
   Apex Ti Fusion fault, a $436.67 per iron variant price
   recorded as the set price against a $2,599.95 median. */
function carrierPriceFarUnderFindings(p) {
  const out = [];
  if (!p || p.category !== "Iron Sets") return out;
  const latest = soldOutLatest(p);
  const names = Object.keys(latest);
  if (names.length < 2) return out;
  const prices = names.map(n => latest[n].priceCad)
    .sort((a, b) => a - b);
  const median = prices.length % 2
    ? prices[(prices.length - 1) / 2]
    : (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2;
  names.forEach(n => {
    if (latest[n].priceCad < median * 0.45)
      out.push({ cls:"carrier price far under set peers",
        example:n + " latest " + moneyLint(latest[n].priceCad) +
          " is under 45 percent of the carrier median " +
          moneyLint(median) + " for this Iron Sets product" });
  });
  return out;
}
/* GlobalGolf price far under peers (Dec 18, 2026, condition
   fault pass): pure so synthetic cases prove it. Record
   evidence only: for a club category product, GlobalGolf
   Canada's latest listed price (soldOutLatest, the same
   latest per retailer recomputation the sold out classes
   use) against the lowest latest price among the product's
   other carriers. GlobalGolf pages mix New with Certified
   Preowned and used grades, so a GlobalGolf figure under
   70 percent of the lowest peer is a condition variant
   price recorded against the new product until a live read
   proves it the New price for the record build: the XXIO
   Prime 12 fault, $532.49 recorded against Niagara Golf
   Warehouse at $1,199.99. Club categories only; balls,
   shoes and soft goods are exempt because GlobalGolf does
   not mix conditions there. */
const GLOBALGOLF_CLUB_CATEGORIES = ["Drivers",
  "Fairways and Hybrids", "Iron Sets", "Wedges",
  "Putters", "Single Irons", "Package Sets"];
function globalgolfFarUnderFindings(p) {
  const out = [];
  if (!p || GLOBALGOLF_CLUB_CATEGORIES.indexOf(p.category) === -1)
    return out;
  const latest = soldOutLatest(p);
  const gg = latest["GlobalGolf Canada"];
  if (!gg) return out;
  const others = Object.keys(latest)
    .filter(n => n !== "GlobalGolf Canada")
    .map(n => latest[n].priceCad);
  if (!others.length) return out;
  const lowestOther = Math.min.apply(null, others);
  if (gg.priceCad < lowestOther * 0.70)
    out.push({ cls:"globalgolf price far under peers",
      example:"GlobalGolf Canada latest " +
        moneyLint(gg.priceCad) + " is under 70 percent of " +
        "the lowest other carrier latest " +
        moneyLint(lowestOther) + " for this club product" });
  return out;
}
/* Featured proof gate (Dec 18, 2026): pure so synthetic cases
   prove it. lintReadLiveVerified mirrors the rule exactly: the
   read is dated within the last 14 days of the cutoff's today
   (ctx.cutoff is today minus 14 days as YYYY-MM-DD) and its
   source names a live read, with a feed read excluded first so
   it can never qualify. featuredLiveFindings judges only the
   rows the candidate actually features (ctx.inScorecard,
   ctx.inDrops, both read off the rendered candidate's own
   computations): for a Scorecard row, every buyable latest read
   standing at the lowest price and every one standing at the
   highest price must be live verified; for a Drops row, the
   flag read itself (flag retailer, flag date, flag price) must
   be live verified. Record evidence only. */
function lintReadLiveVerified(read, cutoff) {
  if (!read || !/^\d{4}-\d{2}-\d{2}$/.test(read.readDate || "")) return false;
  if (cutoff && read.readDate < cutoff) return false;
  const s = String(read.source || "").toLowerCase();
  if (s.includes("feed read")) return false;
  if (s.includes("live browser read")) return true;
  if (s.includes("live page read")) return true;
  if (s.includes("correction live read")) return true;
  if (s.includes("page read")) return true;
  if (s.includes("audit") && s.includes("live read")) return true;
  return false;
}
/* Women's facet findings, pure so the self test can pin them.
   input: { expected, rowPresent, chipCount, filteredTotal,
   filteredSkus, markedBySku } where expected is the record's
   marked count in the rendered scope, chipCount the rendered
   Women's chip count (null when no chip), filteredTotal the
   grid's stated total with the For filter on (null when the
   filtered render was not taken), filteredSkus the skus of the
   tiles the filtered render shows, and markedBySku the record's
   audienceRec value per sku. */
function womensFacetFindings(input) {
  const out = [];
  const add = example => out.push({
    cls:"womens facet count wrong", example });
  if (input.expected === 0) {
    if (input.rowPresent)
      add("For row renders where the record marks no products");
    return out;
  }
  if (!input.rowPresent) {
    add("For row missing with " + input.expected +
      " record marked products");
    return out;
  }
  if (input.chipCount !== input.expected)
    add("Women's chip count " + input.chipCount +
      " against record marked " + input.expected);
  if (input.filteredTotal != null &&
      input.filteredTotal !== input.expected)
    add("For filter grid total " + input.filteredTotal +
      " against record marked " + input.expected);
  for (const sku of input.filteredSkus || [])
    if (input.markedBySku[sku] !== "womens")
      add("For filter shows unmarked product " + sku);
  return out;
}
/* Photo centre findings, pure so the self test can pin them.
   Takes the candidate's app.css text. The product photo img
   is a fixed width box in its tall states (220px at phone
   width) inside a frame that can stand wider, so the shipped
   CSS must centre it: some .product-photo img rule carrying
   auto side margins (margin-left and margin-right auto, the
   margin-inline pair, or a margin shorthand with auto in the
   horizontal slots). Rendered geometry itself is beyond this
   harness; this holds the CSS form the fix stands on. */
function photoCentreFindings(css) {
  const out = [];
  const add = example => out.push({
    cls:"product photo off centre in frame", example });
  let sawRule = false, centred = false;
  for (const m of String(css || "").matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!/\.product-photo[^{}]*\bimg\b/.test(m[1])) continue;
    sawRule = true;
    const body = m[2];
    if ((/margin-left\s*:\s*auto/.test(body) &&
         /margin-right\s*:\s*auto/.test(body)) ||
        /margin-inline\s*:\s*auto/.test(body) ||
        (/margin-inline-start\s*:\s*auto/.test(body) &&
         /margin-inline-end\s*:\s*auto/.test(body)) ||
        /margin\s*:\s*auto\s*(;|$)/.test(body) ||
        /margin\s*:\s*\S+\s+auto\s*(;|$)/.test(body) ||
        /margin\s*:\s*\S+\s+auto\s+\S+\s*(;|$)/.test(body) ||
        /margin\s*:\s*\S+\s+auto\s+\S+\s+auto\s*(;|$)/.test(body))
      centred = true;
  }
  if (!centred)
    add(sawRule
      ? "no .product-photo img rule carries auto side margins, " +
        "so a fixed width product photo sits at the frame's " +
        "left edge wherever the frame stands wider"
      : "no .product-photo img rule found in the candidate CSS");
  return out;
}
/* Signup tick findings, pure so the self test can pin them.
   Takes the candidate's app.js and app.css text. The signup
   form carries two tick behaviours (Dec 18, 2026): a field
   tick shown while the typed address passes the form's own
   validity rule, and a submit button tick state that holds
   on success. Neither behaviour can be exercised inside
   this harness (no live endpoint, no layout), so the class
   holds the measurable shipped code form: the tick element
   in the form markup, the input wiring that toggles it on
   the shared validity rule, the success state that marks
   the button, and the tick styles. The behaviour itself is
   proven in the build's jsdom test with a stubbed endpoint,
   recorded in the pass findings. */
function signupTickFindings(js, css) {
  const out = [];
  const add = example => out.push({
    cls:"signup tick missing", example });
  const j = String(js || ""), c = String(css || "");
  if (!/data-signup-tick/.test(j) ||
      !/signup-tick/.test(j))
    add("app.js signup form markup carries no signup tick " +
      "element, so the email field can never show the tick");
  if (!/addEventListener\("input"/.test(j) ||
      !/SIGNUP_EMAIL_RE/.test(j) ||
      !/tick\.hidden\s*=/.test(j))
    add("app.js carries no input wiring toggling the signup " +
      "tick on the shared validity rule");
  if (!/signup-sent/.test(j) ||
      !/data-signup-sent/.test(j))
    add("app.js success path sets no signup-sent tick state " +
      "on the submit button");
  if (!/\.signup-tick\s*\{/.test(c))
    add("app.css carries no .signup-tick rule, so the field " +
      "tick has no shipped style");
  return out;
}
/* Shop sticky pin findings, pure so the self test can pin
   them. Takes the candidate's app.css text. #shop-sticky is
   position:sticky and a scroll listener toggles a .pinned
   class on it as it sticks; if any layout property the
   .pinned rule sets computes differently from the base
   .shop-sticky rule, the bar's in flow height changes at
   the pin moment and the page below it jumps (Dec 18, 2026:
   238px wrapped at rest to 48px pinned at 390px, a 190px
   jump on the first scroll). The fix stands on the base
   rule carrying the single row layout itself, so this
   class holds that CSS form: for display, flex-wrap,
   overflow-x and overflow-y, the effective base value and
   the effective pinned value must agree. */
function shopStickyPinFindings(css) {
  const out = [];
  const add = example => out.push({
    cls:"shop sticky pin changes layout", example });
  const watched = ["display", "flex-wrap", "overflow-x",
    "overflow-y"];
  const base = {}, pinned = {};
  let sawBase = false;
  for (const m of String(css || "").matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sels = m[1].split(",").map(s =>
      s.trim().replace(/^.*[{};]/, "").trim());
    const target = sels.includes(".shop-sticky.pinned")
      ? pinned
      : sels.includes(".shop-sticky") ? base : null;
    if (!target) continue;
    if (target === base) sawBase = true;
    for (const decl of m[2].split(";")) {
      const at = decl.indexOf(":");
      if (at < 0) continue;
      const prop = decl.slice(0, at).trim().toLowerCase();
      if (!watched.includes(prop)) continue;
      target[prop] = decl.slice(at + 1).trim()
        .toLowerCase().replace(/\s*!important\s*$/, "");
    }
  }
  if (!sawBase) {
    add("no .shop-sticky rule found in the candidate CSS");
    return out;
  }
  for (const prop of watched) {
    if (prop in pinned && pinned[prop] !== base[prop])
      add(".shop-sticky.pinned sets " + prop + ": " +
        pinned[prop] + " but the base .shop-sticky rule " +
        (prop in base ? "sets " + base[prop]
          : "never sets it") +
        ", so the bar's layout changes when it pins and " +
        "the page jumps");
  }
  return out;
}
/* Not stated facts line findings, pure so the self test can
   pin them. Takes what the product page loop extracted from
   one rendered product page: the stray fragment lines
   (.not-stated-plain) anywhere on the page, whether the
   Product facts block still carries its own not stated
   count fold, the labelled lines found in the facts lists
   with their placement, and the unstated items the record
   holds for the block (computed in the page context from
   the product's own note with the site's segment splitter,
   deduped against the Features card's stated source
   exactly as the site's merge does). */
function notStatedFactsFindings(input) {
  const out = [];
  const add = example => out.push({
    cls:"not stated facts line wrong", example });
  (input.plains || []).forEach(t => add(
    "stray not stated fragment printed outside the facts " +
    "list: " + t));
  if (input.factsFoldInFacts)
    add("Product facts still carries a separate not stated " +
      "count fold instead of the labelled list line");
  const expected = input.expected || [];
  const labelled = input.labelled || [];
  if (expected.length && !labelled.length)
    add("record holds unstated fields (" +
      expected.join(", ") + ") but the facts list carries " +
      "no Not stated line");
  if (labelled.length > 1)
    add("facts list carries " + labelled.length +
      " Not stated lines instead of one");
  if (labelled.length === 1) {
    const line = labelled[0];
    if (expected.length &&
        line.text !== "Not stated: " + expected.join(", "))
      add("Not stated line reads \"" + line.text +
        "\" but the record holds \"" +
        expected.join(", ") + "\"");
    if (!expected.length)
      add("facts list carries a Not stated line but the " +
        "record holds no unstated fields for the block");
    if (!line.isLast)
      add("Not stated line is not the last item of its " +
        "facts list");
    if (line.hasMoreFold && !line.inFold)
      add("Not stated line stands outside the See more " +
        "facts fold the page carries");
  }
  return out;
}
/* Not stated open list findings, pure so the self test can pin
   them. Amended Dec 18, 2026 under the parent ruling on the
   Dec 18 approved form: a labelled "Not stated: a, b" line may
   stand visible as the last facts line on a page with NO facts
   fold, so a visible line faults only when the page HAS a
   facts fold it should sit inside. The old open list forms
   fault at full strength, unchanged: a read card named NOT
   STATED faults anywhere, and the amendment touches nothing
   else in this class. obs.cards holds the body text of every
   read card named NOT STATED; obs.lines holds one entry per
   labelled Not stated line with its item count, whether it
   sits inside a closed fold, and whether the page carries a
   facts fold. */
function notStatedOpenListFindings(obs) {
  obs = obs || {};
  const out = [];
  const add = example => out.push({
    cls:"not stated open list", example });
  (obs.cards || []).forEach(body => add(body));
  (obs.lines || []).forEach(l => {
    if (l.itemCount > 1 && !l.inClosedFold && l.pageHasFactsFold)
      add(l.text);
  });
  return out;
}
/* Notes fact lost, top four leg, pure so the self test can
   pin it. Amended Dec 18, 2026 under the parent ruling: the
   Dec 14 top four leg counts record facts. The labelled
   "Not stated: ..." line is a completeness label, not a
   record fact, and per Ruling A it may stand as an extra
   visible line on a page with no facts fold, so it never
   counts toward the four. Every other leg of "notes fact
   lost" stands unchanged, including the fold label count
   leg exactly as Ruling B left it. obs.visible holds the
   text of every visible facts list item outside the fold. */
function notesFactTopFourFindings(obs) {
  obs = obs || {};
  const out = [];
  const recordFacts = (obs.visible || []).filter(
    t => !/^Not stated:/.test(t || ""));
  if (recordFacts.length > 4)
    out.push({ cls: "notes fact lost",
      example: recordFacts.length +
        " facts visible, top four only" });
  return out;
}
/* Grade guard pass (Dec 18, 2026, Troy approved): the whole
   Used and Recycled section is barred from every featured
   surface until Troy lifts the bar on audit evidence, because
   a recycled ball price is only meaningful for its one pinned
   grade and a grade switch reads as a false drop (the TP5 Pix
   Recycled Mint to Grade A switch that led Drops on Dec 18,
   2026). The featured surfaces on this site are the DROPS list
   (the Drops page, the home flagged drops, and every list
   computed from DROPS) and the home Scorecard, both read off
   the candidate's own computations in ctx, the same evidence
   the featured proof gate class judges. A recycled product
   standing in either faults, whatever its figures prove. */
function recycledFeaturedFindings(p, ctx) {
  ctx = ctx || {};
  const out = [];
  if (!p || p.subcategory !== "Used and Recycled") return out;
  const surfaces = [];
  if (ctx.inDrops) surfaces.push("Drops");
  if (ctx.inScorecard) surfaces.push("Scorecard");
  surfaces.forEach(s => out.push({
    cls:"recycled product in featured surface",
    example: s + " row: Used and Recycled product stands on a " +
      "featured surface while the section is barred (grade " +
      "guard, Dec 18, 2026)" }));
  return out;
}
function featuredLiveFindings(p, ctx) {
  ctx = ctx || {};
  const out = [];
  const add = example => out.push({
    cls:"featured row lacks live verification", example });
  if (ctx.inScorecard) {
    const latest = soldOutLatest(p);
    const names = Object.keys(latest).filter(n =>
      !soldOutRecordOos(p, n, latest[n]));
    if (names.length >= 2) {
      const prices = names.map(n => latest[n].priceCad);
      const lowest = Math.min.apply(null, prices);
      const highest = Math.max.apply(null, prices);
      names.forEach(n => {
        const r = latest[n];
        if (r.priceCad !== lowest && r.priceCad !== highest) return;
        if (!lintReadLiveVerified(r, ctx.cutoff))
          add("Scorecard row: " + n + " latest " +
            moneyLint(r.priceCad) + " rests on \"" +
            String(r.source || "no source") + "\" read " +
            (r.readDate || "undated") +
            ", not a live verified read within 14 days");
      });
    }
  }
  if (ctx.inDrops) {
    const flagRead = (p.reads || []).find(r =>
      r.retailer === p.flagRetailer && r.readDate === p.flagReadDate &&
      r.priceCad != null && cents(r.priceCad) === cents(p.flagToCad));
    if (!flagRead)
      add("Drops row: flag read at " + (p.flagRetailer || "none") +
        " on " + (p.flagReadDate || "undated") + " at " +
        moneyLint(p.flagToCad) + " not found in the record");
    else if (!lintReadLiveVerified(flagRead, ctx.cutoff))
      add("Drops row: flag read at " + flagRead.retailer +
        " rests on \"" + String(flagRead.source || "no source") +
        "\" read " + (flagRead.readDate || "undated") +
        ", not a live verified read within 14 days");
  }
  return out;
}
/* Scorecard build pass (Dec 30, 2026): pure so the self test
   can pin it. Mirrors scorecardLegBuild and scorecardBuildsDiffer
   in app.js exactly, so the lint and the app hold judge the same
   evidence the same way: a leg's build is the shaft material the
   record states for that leg, from the leg listing's own address
   first, then the record note's retailer attributed shaft
   statement ("Not included" clauses state an absence and never
   assign a build). Findings carry gap:true when a club row's leg
   build cannot be determined from the record; the call site
   routes those to WARN under the same class name, so the gap is
   named on every run instead of passing silently. Non club rows
   carry no build to compare and stay out of the class entirely. */
function scorecardLegBuildLint(p, retailer, read) {
  const url = String((read && read.productUrl) || "").toLowerCase();
  const urlSteel = url.indexOf("steel") !== -1;
  const urlGraphite = url.indexOf("graphite") !== -1;
  if (urlSteel && !urlGraphite) return "steel";
  if (urlGraphite && !urlSteel) return "graphite";
  if (urlSteel && urlGraphite) return null;
  const clauses = String((p && p.notes) || "").split(/[;.]/);
  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    if (/not included/i.test(c)) continue;
    if (c.indexOf(retailer) === -1) continue;
    const hasSteel = /steel shafts?\b/i.test(c);
    const hasGraphite = /graphite shafts?\b/i.test(c);
    if (hasSteel && !hasGraphite) return "steel";
    if (hasGraphite && !hasSteel) return "graphite";
    if (hasSteel && hasGraphite) return null;
  }
  return null;
}
const SCORECARD_BUILD_CATEGORIES = ["Drivers", "Iron Sets",
  "Package Sets", "Fairways and Hybrids", "Wedges", "Single Irons"];
function scorecardBuildFindings(p, ctx) {
  ctx = ctx || {};
  const out = [];
  if (!p || !ctx.inScorecard) return out;
  const latest = soldOutLatest(p);
  const names = Object.keys(latest).filter(n =>
    !soldOutRecordOos(p, n, latest[n]));
  if (names.length < 2) return out;
  const prices = names.map(n => latest[n].priceCad);
  const lowest = Math.min.apply(null, prices);
  const highest = Math.max.apply(null, prices);
  if (cents(lowest) === cents(highest)) return out;
  const lowLegs = names.filter(n =>
    cents(latest[n].priceCad) === cents(lowest));
  const highLegs = names.filter(n =>
    cents(latest[n].priceCad) === cents(highest));
  const isClub = SCORECARD_BUILD_CATEGORIES.indexOf(p.category) !== -1;
  let gapNamed = false;
  lowLegs.forEach(lo => {
    highLegs.forEach(hi => {
      if (lo === hi) return;
      const bLo = scorecardLegBuildLint(p, lo, latest[lo]);
      const bHi = scorecardLegBuildLint(p, hi, latest[hi]);
      if (bLo && bHi) {
        if (bLo !== bHi)
          out.push({ cls: "scorecard build mismatch",
            example: "Scorecard row: " + lo + " latest " +
              moneyLint(latest[lo].priceCad) + " is the " + bLo +
              " build, " + hi + " latest " +
              moneyLint(latest[hi].priceCad) + " is the " + bHi +
              " build; the gap is not like for like (Troy, " +
              "Dec 30, 2026)" });
      } else if (isClub && !gapNamed) {
        gapNamed = true;
        const missing = !bLo ? lo : hi;
        out.push({ cls: "scorecard build mismatch", gap: true,
          example: "Scorecard row: the record states no build " +
            "for the " + missing + " leg (" +
            moneyLint(latest[missing].priceCad) +
            "), so this club row's like for like build match " +
            "is unproven; the check names the gap rather than " +
            "passing the row silently" });
      }
    });
  });
  return out;
}
function soldOutFindings(p, ctx) {
  ctx = ctx || {};
  const out = [];
  const latest = soldOutLatest(p);
  const names = Object.keys(latest);
  const oos = names.filter(n => soldOutRecordOos(p, n, latest[n]));
  if (!oos.length && !(ctx.relatedTargets || []).length &&
      !names.some(n => latest[n].availability === "left_hand_only"))
    return out;
  const buyable = names.filter(n => !oos.includes(n));
  const add = (cls, example) => out.push({ cls, example });
  if (p.headlineRetailer && oos.includes(p.headlineRetailer) &&
      buyable.length)
    add("sold out price headlines",
      "headline " + p.headlinePriceCad + " at " + p.headlineRetailer +
      " is recorded sold out, buyable read stands at " +
      buyable.join(", "));
  if (ctx.tilePrice != null && p.headlineRetailer &&
      oos.includes(p.headlineRetailer) && buyable.length &&
      cents(ctx.tilePrice) === cents(latest[p.headlineRetailer].priceCad))
    add("sold out tile headlines",
      "tile price " + ctx.tilePrice + " at " + p.headlineRetailer +
      " is recorded sold out");
  if (p.flagRetailer && oos.includes(p.flagRetailer))
    add("sold out drop listed",
      "drop flag rests on sold out read at " + p.flagRetailer +
      " " + p.flagToCad);
  if (p.isDrop && p.headlineRetailer &&
      oos.includes(p.headlineRetailer))
    add("sold out drop listed",
      "isDrop saving " + p.savingCad + " rests on sold out headline at " +
      p.headlineRetailer);
  if (ctx.inDrops && ((p.flagRetailer && oos.includes(p.flagRetailer)) ||
      (p.headlineRetailer && oos.includes(p.headlineRetailer))))
    add("sold out drop listed", "listed in Drops on a sold out read");
  (ctx.buyRetailers || []).forEach(n => {
    if (oos.includes(n))
      add("sold out buy rendered", "Buy rendered for sold out " + n);
  });
  (ctx.scorecardRetailers || []).forEach(n => {
    if (oos.includes(n))
      add("sold out scorecard ranked",
        "Scorecard read at " + n + " is recorded sold out");
  });
  (ctx.rows || []).forEach(r => {
    const rec = names.find(n =>
      n.toLowerCase() === String(r.name || "").toLowerCase());
    if (rec && oos.includes(rec) && !r.oos)
      add("sold out state unshown",
        rec + " row carries no Out of stock line");
    if (rec && oos.includes(rec) && /saves \$/i.test(r.text || ""))
      add("sold out drop listed",
        rec + " sold out row carries a saves claim");
  });
  if (ctx.text != null && p.headlinePriceCad != null) {
    oos.forEach(n => {
      if (latest[n].priceCad < p.headlinePriceCad &&
          !new RegExp("Cheaper at " + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
            ",[^.]*recorded out of stock").test(ctx.text) &&
          !(ctx.answerText || "").includes("recorded out of stock"))
        add("sold out state unshown",
          "cheaper sold out price at " + n + " " + latest[n].priceCad +
          " not stated recorded out of stock");
    });
  }
  if (ctx.answerText) {
    const first = String(ctx.answerText).split(". ")[0];
    oos.forEach(n => {
      if (/lowest/i.test(first) && first.includes(n) &&
          buyable.length)
        add("sold out answer claim",
          "answer claims lowest at sold out " + n + ": " +
          first.slice(0, 140));
    });
  }
  const leftOnly = names.filter(n =>
    latest[n].availability === "left_hand_only");
  if (names.length && !buyable.length) {
    if (ctx.verdictText && /LOWEST LISTED/.test(ctx.verdictText))
      add("sold out everywhere verdict",
        "buyable verdict stands with every store sold out: " +
        String(ctx.verdictText).slice(0, 120));
    if (ctx.stickyText)
      add("sold out everywhere verdict",
        "sticky Buy stands with every store sold out");
    (ctx.rows || []).forEach(r => {
      if (r.lowest)
        add("sold out everywhere verdict",
          r.name + " row carries the lowest mark sold out");
      /* Only store read is a coverage fact, not a lowest claim
         (Dec 16, 2026): a sold out single store page must carry
         it, whole page only store unlabelled requires it, so it
         is not banned here. Lowest and Tied stay banned. */
      if (/Lowest listed|Tied lowest listed/.test(r.text || ""))
        add("sold out everywhere verdict",
          r.name + " row carries a lowest claim sold out");
    });
    if (ctx.text != null &&
        !/Sold out at every store we read/.test(ctx.text))
      add("sold out everywhere state unshown",
        "page carries no plain sold out everywhere line");
    if (ctx.answerText &&
        !/recorded out of stock at every store we read/.test(ctx.answerText))
      add("sold out everywhere state unshown",
        "answer does not state sold out at every store: " +
        String(ctx.answerText).slice(0, 120));
    if (ctx.tileText != null &&
        !/Sold out at every store we read/.test(ctx.tileText))
      add("sold out everywhere state unshown",
        "tile carries no plain sold out everywhere line");
  }
  leftOnly.forEach(n => {
    const row = (ctx.rows || []).find(r =>
      String(r.name || "").toLowerCase() === n.toLowerCase());
    if (row && !row.leftHand && !/Left hand only/.test(row.text || ""))
      add("left hand only state unshown",
        n + " row carries no Left hand only line");
    if (p.headlineRetailer === n) {
      if (ctx.tileText != null && !/Left hand only/.test(ctx.tileText))
        add("left hand only state unshown",
          "tile headlines " + n + " with no Left hand only line");
      if (ctx.text != null && !/Left hand only/.test(ctx.text))
        add("left hand only state unshown",
          "page headlines " + n + " with no Left hand only line");
      if (ctx.answerText && !/left hand only/i.test(ctx.answerText))
        add("left hand only state unshown",
          "answer headlines " + n + " with no left hand only line");
      if (ctx.stickyText && !/Left hand only/.test(ctx.stickyText))
        add("left hand only state unshown",
          "sticky headlines " + n + " with no Left hand only line");
    }
  });
  (ctx.relatedTargets || []).forEach(t => {
    if (t.headlineOutOfStock)
      add("sold out related tile",
        "related tile " + t.skuId + " headlines a sold out read");
  });
  return out;
}
function selfTest() {
  const cand = (skuId, over) => Object.assign({
    skuId, category: "Gloves", subcategory: "Golf Gloves",
    generation: "Current", headlinePriceCad: 20,
    headlineRetailer: "Store", photo: { imageUrl: "x.jpg" }
  }, over || {});
  const host = cand("host");
  const strictFour = [host, cand("a"), cand("b"), cand("c"), cand("d")];
  const audJunior = sku => sku === "host" || "abcd".includes(sku)
    ? "Junior" : null;
  /* Strict short: two strict candidates, the rest of the loose
     pool cross subcategory, stated audience mismatch, stated
     generation mismatch, or unstated beside the stated host. */
  const strictTwo = [host, cand("a"), cand("b"),
    cand("e", { subcategory: "Shoes" }),
    cand("f", { generation: "Prior" }),
    cand("g"), cand("h", { category: "Shoes" })];
  const audMixed = sku =>
    ({ host: "Junior", a: "Junior", b: "Junior", e: "Junior",
       f: "Junior", g: null, h: "Junior" })[sku] || null;
  /* Both unstated pair, a stated candidate beside an unstated
     host does not enter the pool. */
  const unstatedHost = cand("host", { generation: "" });
  const unstatedPool = [unstatedHost,
    cand("a", { generation: "" }), cand("b", { generation: "2024" }),
    cand("c", { generation: "" }), cand("d", { generation: "Current" })];
  const audUnstated = sku => sku === "d" ? "Men" : null;
  const GOOD_STICKY_CSS =
    ".sticky-buy{display:none}" +
    "@media(max-width:767px){" +
    ".sticky-buy{display:block;position:fixed;bottom:0;" +
    "padding:6px 16px calc(6px + env(safe-area-inset-bottom, 0px));" +
    "opacity:0;visibility:hidden}" +
    ".sticky-buy.show{opacity:1;visibility:visible}" +
    "body.sticky-buy-visible{padding-bottom:" +
    "calc(72px + env(safe-area-inset-bottom, 0px))}}" +
    "@media(prefers-reduced-motion:reduce){" +
    ".sticky-buy{transition:none}}";
  const GOOD_RELATED_CSS =
    "@media(max-width:767px){.related-grid{grid-auto-rows:1fr}" +
    ".related-grid>.related-tile:last-child:nth-child(odd)" +
    "{grid-column:1/-1}}";
  const GOOD_STORE_LABEL_CSS =
    "@media(min-width:768px){.ruled .r-head{display:grid}" +
    ".r-cell .rlabel{display:none}}" +
    "@media(max-width:767px){.store-ruled .r-head{display:grid}" +
    ".store-ruled .r-cell .rlabel{position:absolute;width:1px;" +
    "height:1px;overflow:hidden;clip:rect(0 0 0 0);" +
    "clip-path:inset(50%);white-space:nowrap}}";
  const GOOD_NAV_CSS =
    "@media(max-width:767px){.slim{display:none!important}" +
    "nav.main{flex-wrap:nowrap;overflow-x:auto}}";
  const GOOD_NAV_CSS_FULL =
    ".nav-scroll-hint{display:none}" +
    "@media(max-width:767px){.nav-wrap{width:100%}" +
    "nav.main{width:calc(100% - 40px);padding-right:44px}" +
    ".nav-wrap.nav-at-end nav.main{margin-left:40px}" +
    ".nav-scroll-hint{position:absolute;right:0;width:40px;" +
    "display:flex;opacity:0;visibility:hidden;pointer-events:none}" +
    ".nav-scroll-hint::before{width:28px;right:100%;" +
    "background:linear-gradient(90deg,transparent,#000)}" +
    ".nav-wrap.nav-can-right .nav-scroll-hint," +
    ".nav-wrap.nav-at-end .nav-scroll-hint{opacity:1;" +
    "visibility:visible;pointer-events:auto}" +
    ".nav-wrap.nav-at-end .nav-scroll-hint{right:auto;left:0}" +
    ".nav-wrap.nav-at-end .nav-scroll-hint::before{left:100%;" +
    "background:linear-gradient(270deg,transparent,#000)}}";
  const GOOD_NAV_JS =
    "function syncNavHint(){" +
    'wrap.classList.toggle("nav-can-right", canRight);' +
    'wrap.classList.toggle("nav-at-end", !canRight && canLeft);' +
    'hint.textContent = back ? "\\u2039" : "\\u203A";' +
    '"Scroll navigation back to the first sections";' +
    '"Scroll navigation to see more sections";' +
    'nav.addEventListener("scroll", syncNavHint);' +
    'window.addEventListener("resize", syncNavHint);' +
    "left:(back ? -1 : 1) * 160;" +
    "if(curRect.right > navRect.right - 44) scroll();}" +
    "bindNavHint();";
  const GOOD_NAV_HTML =
    '<div class="nav-wrap" id="main-nav-wrap">' +
    '<nav id="main-nav"></nav>' +
    '<button class="nav-scroll-hint" id="nav-scroll-hint" ' +
    'aria-label="Scroll navigation to see more sections">' +
    "<span>&#8250;</span></button></div>";
  const GOOD_SCORECARD_CSS =
    ".pencil{left:-11px;top:-8px;width:calc(100% + 22px);" +
    "height:calc(100% + 16px)}" +
    ".scorecard .sc-thumb{width:72px;height:72px}" +
    ".scorecard .sc-price-wrap{display:flex;gap:14px}" +
    ".scorecard .sc-read-date{margin-top:0}" +
    ".scorecard .sc-row{min-height:44px}" +
    ".scorecard .sc-view{display:block}" +
    "@media(prefers-reduced-motion:reduce){" +
    ".pencil path{stroke-dashoffset:0;opacity:.92}}" +
    "@media(max-width:767px){" +
    ".scorecard .sc-thumb{width:72px;height:72px}" +
    ".scorecard .sc-price-wrap{display:flex;gap:14px}" +
    ".scorecard .sc-read-date{margin-top:0}" +
    ".scorecard .sc-row{padding:8px 14px 6px}" +
    ".scorecard .sc-reads{margin-top:6px;padding-top:4px}" +
    ".scorecard .sc-read{min-height:30px}" +
    ".scorecard .sc-read-lowest{min-height:34px}}";
  const GOOD_SC_ROW = {
    sku:"garmin-approach-r50", title:"Garmin Approach R50",
    ariaLabel:"View record for Garmin Approach R50. Lowest read " +
      "Golf Vault $6,299.95 read Dec 10. Save $950 versus the " +
      "highest store we read.",
    viewText:"View record \u203a", verdictText:"Save $950",
    basisText:"vs highest store read", savesText:"$950",
    lowStore:"Golf Vault", lowPriceText:"$6,299.95",
    lowDateText:"read Dec 10",
    reads:[
      { price:6299.95, tag:"Lowest read", circled:true },
      { price:6299.98, tag:"Essentially tied", circled:false },
      { price:7249.99, tag:"", circled:false }
    ]
  };
  const GOOD_SC_SECTION =
    "Biggest gaps first. Listed prices are dated. Save compares " +
    "the lowest read with the highest store read. Save $950 " +
    "vs highest store read View record";
  const GOOD_HOME_CARD_CSS =
    "@media(max-width:767px){" +
    ".flagged-grid{grid-template-columns:repeat(2,minmax(0,1fr));" +
    "gap:12px}" +
    ".flagged-grid .tile-photo{height:104px}" +
    ".flagged-grid .panel{min-height:0;padding:10px}" +
    ".flagged-grid .panel .pmodel{font-size:15px}" +
    ".flagged-grid .tile .body{padding:10px}" +
    ".flagged-grid .tile .price{font-size:19px}" +
    ".flagged-grid .tile .see{min-height:32px}}";
  const flaggedDrops = [
    { skuId:"luxury", brand:"Garmin", model:"R50",
      headlinePriceCad:6299.95, savingCad:950, highPriceCad:7249.95 },
    { skuId:"cobra", brand:"Cobra", model:"AIR-X Combo",
      headlinePriceCad:449.95, savingCad:450, highPriceCad:899.95 },
    { skuId:"capped", brand:"A", model:"Capped",
      headlinePriceCad:2000, savingCad:1500, highPriceCad:3500 },
    { skuId:"pct-low", brand:"B", model:"Pct",
      headlinePriceCad:500, savingCad:400, highPriceCad:1000 }
  ];
  const DT_EXPECTED = {
    qualifies: true, headline: 89.95, featured: "Golf Vault",
    rivals: ["Just Golf Stuff"], gapCents: 4, cheaperUnprovenCount: 0,
    rows: [
      { retailer: "Golf Vault", listed: 89.95, delivered: null },
      { retailer: "Just Golf Stuff", listed: 89.99, delivered: 104.98 },
      { retailer: "Golf Town", listed: 105, delivered: 105 }
    ],
    wasGroups: [
      { was: 149.95, names: ["Golf Vault"] },
      { was: 150, names: ["Just Golf Stuff", "Golf Town"] }
    ]
  };
  const DT_GOOD = {
    hasBox: false,
    verdictText: "",
    dividerBeforeFirstUnproven: false,
    mainBuyCount: 0,
    rows: [
      { retailer: "Golf Vault", price: 89.95,
        text: "Golf Vault Lowest listed \u00b7 Fee under the free shipping threshold not stated",
        actionText: "Buy", lowest: true, tie: true,
        unprovenClass: true },
      { retailer: "Just Golf Stuff", price: 89.99,
        text: "Just Golf Stuff + $14.99 shipping = $104.98 delivered online",
        actionText: "Buy", lowest: false, tie: true,
        unprovenClass: false },
      { retailer: "Golf Town", price: 105,
        text: "Golf Town Free shipping",
        actionText: "Buy", lowest: false, tie: false,
        unprovenClass: false }
    ],
    wasText: "Was $149.95 at Golf Vault, " +
      "$150.00 at Just Golf Stuff and Golf Town."
  };
  const dtClone = () => JSON.parse(JSON.stringify(DT_GOOD));
  const cases = [
    ["delivered tie Samba form passes",
      (() => { const f = deliveredTieFaults(DT_EXPECTED, DT_GOOD);
        return !f.layout.length && !f.verdict.length &&
          !f.unproven.length && !f.rows.length; })()],
    ["delivered tie cheaper sold out crown in stock passes",
      (() => { const exp = Object.assign(
          JSON.parse(JSON.stringify(DT_EXPECTED)),
          { cheaperOos: true });
        const r = dtClone();
        r.rows[0].text = r.rows[0].text.replace(
          "Lowest listed", "Lowest in stock");
        const f = deliveredTieFaults(exp, r);
        return !f.layout.length && !f.verdict.length &&
          !f.unproven.length && !f.rows.length; })()],
    ["delivered tie cheaper sold out crown listed faults",
      (() => { const exp = Object.assign(
          JSON.parse(JSON.stringify(DT_EXPECTED)),
          { cheaperOos: true });
        return deliveredTieFaults(exp, dtClone())
          .verdict.length === 1; })()],
    ["delivered tie in stock crown on true listed faults",
      (() => { const r = dtClone();
        r.rows[0].text = r.rows[0].text.replace(
          "Lowest listed", "Lowest in stock");
        return deliveredTieFaults(DT_EXPECTED, r)
          .verdict.length === 1; })()],
    ["delivered tie verdict box faults layout",
      deliveredTieFaults(DT_EXPECTED,
        Object.assign(dtClone(), { hasBox: true }))
        .layout.length === 1],
    ["delivered tie verdict text faults",
      deliveredTieFaults(DT_EXPECTED, Object.assign(dtClone(), {
        verdictText: "LOWEST LISTED $89.95 Golf Vault " +
          "4\u00a2 under Just Golf Stuff listed."
      })).verdict.length === 1],
    ["conditional verdict material gap passes",
      (() => { const f = conditionalVerdictFaults(
        { rivals: ["Golf Town"], gapCents: 55000,
          nextAmount: 2199.99, headline: 1649.99,
          featured: "Just Golf Stuff", featuredDelivered: 1649.99 },
        { hasVerdict: true,
          verdictText: "LOWEST LISTED $1,649.99 Just Golf Stuff " +
            "$550 under Golf Town",
          foldLabel: "Full answer",
          emailLabel: "Email me at a new low", notesText: "Product facts",
          historySummary: "",
          historyHeading: "Price history \u00b7 latest read Dec 14, 2026" });
        return !f.presence.length && !f.delivered.length &&
          !f.trivial.length && !f.fold.length && !f.notes.length &&
          !f.history.length; })()],
    ["conditional verdict trivial gap faults",
      (() => { const f = conditionalVerdictFaults(
        { rivals: ["Just Golf Stuff"], gapCents: 4,
          nextAmount: 89.99, headline: 89.95,
          featured: "Golf Vault", featuredDelivered: null },
        { hasVerdict: true,
          verdictText: "LOWEST LISTED $89.95 Golf Vault " +
            "4\u00a2 under Just Golf Stuff $104.98 delivered online",
          foldLabel: "The full answer, was prices, terms and photo credit",
          emailLabel: "Get an email when this product records a new low.",
          notesText: "Product facts See product notes",
          historySummary: "Recorded low by date. Latest read Dec 14, 2026.",
          historyHeading: "Price history" });
        return f.presence.length === 1 && f.delivered.length === 0 &&
          f.trivial.length === 1 && f.fold.length === 2 &&
          f.notes.length === 1 && f.history.length === 2; })()],
    ["conditional verdict missing material gap faults",
      conditionalVerdictFaults(
        { rivals: ["Golf Town"], gapCents: 600,
          nextAmount: 100, headline: 94, featured: "Store A",
          featuredDelivered: 94 },
        { hasVerdict: false, verdictText: "",
          foldLabel: "Full answer" })
        .presence.length === 1],
    ["conditional verdict single crown passes",
      conditionalVerdictFaults(
        { rivals: [], gapCents: null, nextAmount: undefined,
          headline: 1599.20, featured: "Just Golf Stuff",
          featuredDelivered: null, singleCrown: true },
        { hasVerdict: true, hasSingleCrown: true,
          verdictText: "ONLY STORE READ $1,599.20 " +
            "Just Golf Stuff before tax Was $1,999.00, saves $400",
          foldLabel: "Full answer" })
        .presence.length === 0],
    ["conditional verdict single crown wrong form faults",
      conditionalVerdictFaults(
        { rivals: [], gapCents: null, nextAmount: undefined,
          headline: 1599.20, featured: "Just Golf Stuff",
          featuredDelivered: null, singleCrown: true },
        { hasVerdict: true, hasSingleCrown: false,
          verdictText: "LOWEST LISTED $1,599.20 Just Golf Stuff",
          foldLabel: "Full answer" })
        .presence.length === 1],
    ["delivered tie unproven ranked faults",
      (() => { const r = dtClone();
        r.dividerBeforeFirstUnproven = true;
        r.rows[0].unprovenClass = false;
        r.rows[0].actionText = "Check shipping";
        return deliveredTieFaults(DT_EXPECTED, r)
          .unproven.length === 3; })()],
    ["delivered tie row arithmetic faults",
      (() => { const r = dtClone();
        r.rows[1].text = r.rows[1].text.replace("$14.99", "$14.98");
        return deliveredTieFaults(DT_EXPECTED, r)
          .rows.length === 1; })()],
    ["product repeat clean form passes",
      productRepeatFaults(
        "Golf Vault Lowest listed shipping not stated $89.95",
        {}).length === 0],
    ["product repeat live form faults",
      productRepeatFaults(
        "listed listed listed Online shipping not proven " +
        "Online shipping not proven",
        { verdictDeliveredLine: true, rowTags: true,
          wasAboveFold: true, photoFlag: true,
          foldBeforePrices: true }).length === 6],
    ["avoidable short faults",
      relatedShortPoolFault(host, 1, strictFour, audJunior) === 4],
    ["sold out candidate leaves strict pool",
      relatedShortPoolFault(host, 3,
        [host, cand("a"), cand("b"), cand("c"),
         cand("d", { headlineOutOfStock: true })], audJunior) === 0 &&
      strictRelatedPool(host,
        [host, cand("a"), cand("b"), cand("c"),
         cand("d", { headlineOutOfStock: true })],
        audJunior).length === 3],
    ["strict short passes",
      relatedShortPoolFault(host, 2, strictTwo, audMixed) === 0 &&
      strictRelatedPool(host, strictTwo, audMixed).length === 2],
    ["both unstated allowed, stated beside unstated excluded",
      strictRelatedPool(unstatedHost, unstatedPool, audUnstated).length === 3],
    ["empty contain frame faults",
      photoFrameFaultReason(
        ".product-photo{padding:48px}" +
        ".product-photo img{height:300px;object-fit:contain}") !== null],
    ["cover crop fill tight frame passes",
      photoFrameFaultReason(
        ".product-photo{overflow:hidden}" +
        ".product-photo img{height:300px;object-fit:cover}") === null],
    ["contain tight frame passes",
      photoFrameFaultReason(
        ".product-photo{padding:8px}" +
        ".product-photo img{height:300px;object-fit:contain}") === null],
    ["no cover or contain sizing faults",
      photoFrameFaultReason(
        ".product-photo{padding:0}" +
        ".product-photo img{height:300px}") !== null],
    ["Complete Set beside Package Set not cross subcategory",
      !crossSubcategoryTileFault("Complete Set", "Package Set", true) &&
      !crossSubcategoryTileFault("Package Set", "Complete Set", true) &&
      !crossSubcategoryTileFault("Package Sets", "Complete Set", true)],
    ["genuinely different subcategory still faults when avoidable",
      crossSubcategoryTileFault("Complete Set", "Iron Set", true) &&
      crossSubcategoryTileFault("Golf Gloves", "Shoes", true)],
    ["different subcategory unavoidable passes",
      !crossSubcategoryTileFault("Complete Set", "Iron Set", false)],
    ["terms refresh queued faults as process wording",
      processWordingMatches("Golf Town terms checked Nov 30, 2026. " +
        "Terms refresh queued.").join("|") === "Terms refresh queued"],
    ["refresh queued and queued fault as process wording",
      processWordingMatches("Refresh queued").length === 1 &&
      processWordingMatches("recheck queued for the next run").length === 1],
    ["internal queue wording faults",
      processWordingMatches("in the recheck queue").length === 1 &&
      processWordingMatches("queued for refresh").length === 1],
    ["stale checked date without queue wording passes",
      processWordingMatches("Golf Town terms checked Nov 30, 2026. " +
        "Stale.").length === 0],
    ["visible fact naming another retailer is mixed source",
      retailerNamesInText(
        "variants listed at Just Golf Stuff are right hand Regular",
        ["Golf Town", "Just Golf Stuff", "Golf Stuff"])
        .join("|") === "Just Golf Stuff"],
    ["facts block source lines parse to their retailers",
      statedFactsSourceOf("Facts: Golf Town 8 (Dec 10) \u00b7 Just Golf Stuff 2.") ===
        "Golf Town" &&
      featureSourceLeadOf("Golf Town, read Dec 10, 2026.",
        ["Golf Town", "Just Golf Stuff"]) === "Golf Town"],
    ["short feature source line passes length",
      sourceLineLengthFault("Facts: Golf Town 8 (Dec 10) \u00b7 Just Golf Stuff 2 \u00b7 Dunlop Sports Canada 1.") === null],
    ["long feature source prose faults length",
      !!sourceLineLengthFault("8 stated facts from Golf Town, read Dec 10, 2026, plus 2 stated facts from Just Golf Stuff and 1 stated fact from Dunlop Sports Canada.")],
    ["97 char Facts line passes the 100 cap",
      sourceLineLengthFault("Facts: Golf Town 8 (Dec 10) \u00b7 Golf Town and Golf Vault and Just Golf Stuff 1 \u00b7 Just Golf Stuff 1.") === null],
    ["100 char Facts line passes, 101 faults",
      sourceLineLengthFault("Facts: " + "A".repeat(92) + ".") === null &&
      !!sourceLineLengthFault("Facts: " + "A".repeat(93) + ".")],
    ["related odd grid half width orphan passes",
      relatedGridOrphanFault(3, 0, false) === null &&
      relatedGridOrphanFault(1, 0, false) === null],
    ["related full width orphan faults",
      !!relatedGridOrphanFault(3, 1, false) &&
      !!relatedGridOrphanFault(1, 0, true)],
    ["related odd grid css span faults form",
      relatedOrphanCssSpansOdd(GOOD_RELATED_CSS) &&
      !!relatedGridOrphanFault(3, 0, true)],
    ["related selector missing or desktop only faults form",
      !relatedOrphanCssSpansOdd(".related-grid{display:grid}") &&
      !relatedOrphanCssSpansOdd(
        ".related-grid>.related-tile:last-child:nth-child(odd)" +
        "{grid-column:1/-1}") &&
      !relatedOrphanCssSpansOdd(
        "@media(max-width:767px){.related-grid>.related-tile" +
        ":last-child:nth-child(odd){grid-column:1/2}}")],
    ["related even grid needless orphan class still faults",
      !!relatedGridOrphanFault(2, 1, true) &&
      !!relatedGridOrphanFault(4, 1, false)],
    ["deferred brass text contrast passes",
      contrastRatio("#8A6D2F", "#FAF7EE") >= 4.5 &&
      contrastRatio("#AE8A3C", "#FAF7EE") < 4.5],
    ["store labels hidden phone and desktop, header visible passes",
      storeLabelCssFaults(GOOD_STORE_LABEL_CSS).length === 0],
    ["store labels visible on phone faults",
      storeLabelCssFaults(GOOD_STORE_LABEL_CSS.replace(
        "position:absolute;width:1px;height:1px;overflow:hidden;",
        "display:block;")).length === 1],
    ["store labels visible on desktop faults",
      storeLabelCssFaults(GOOD_STORE_LABEL_CSS.replace(
        ".r-cell .rlabel{display:none}", ".r-cell .rlabel{display:block}"))
        .length === 1],
    ["store header missing on phone faults",
      storeLabelCssFaults(GOOD_STORE_LABEL_CSS.replace(
        ".store-ruled .r-head{display:grid}", ".store-ruled .r-head{display:none}"))
        .length === 1],
    ["nav slim hidden phone plus main one row passes",
      navPhoneCssFaults(GOOD_NAV_CSS).length === 0],
    ["nav main wrapping phone faults even with slim hidden",
      navPhoneCssFaults(GOOD_NAV_CSS.replace(
        "flex-wrap:nowrap", "flex-wrap:wrap")).length === 1],
    ["nav slim standing and wrapping phone faults",
      navPhoneCssFaults(
        "@media(max-width:767px){nav.main{flex-wrap:nowrap;" +
        "overflow-x:auto}.slim nav{flex-wrap:wrap}}").length === 1],
    ["nav slim standing nowrap form still passes",
      navPhoneCssFaults(
        "@media(max-width:767px){nav.main{flex-wrap:nowrap;" +
        "overflow-x:auto}.slim nav{flex-wrap:nowrap;overflow-x:auto}" +
        ".slim .slim-in{flex-wrap:nowrap}}").length === 0],
    ["back top bottom 84 plus safe area passes",
      backTopCssFaults(
        "@media(max-width:767px){body.sticky-buy-visible .to-top{" +
        "bottom:calc(84px + max(env(safe-area-inset-bottom, 0px), " +
        "var(--bottom-padding, 0px)) + var(--vvb, 0px))}}").length === 0],
    ["back top hidden while sticky stands passes",
      backTopCssFaults(
        "body.sticky-buy-visible .to-top{display:none}").length === 0],
    ["back top bottom 83 plus safe area faults",
      backTopCssFaults(
        "body.sticky-buy-visible .to-top{bottom:calc(83px + " +
        "env(safe-area-inset-bottom, 0px))}").length === 1],
    ["back top bottom 84 without safe area faults",
      backTopCssFaults(
        "body.sticky-buy-visible .to-top{bottom:calc(84px + 0px)}")
        .length === 1],
    ["back top no lift rule faults",
      backTopCssFaults(".to-top{bottom:16px}").length === 1],
    ["cover on every photo surface faults edge clip",
      photoEdgeClipFaults(
        ".product-photo img{object-fit:cover}" +
        ".related-photo img{object-fit:cover}" +
        ".tile-photo img{object-fit:cover}" +
        ".scorecard .sc-thumb img{object-fit:cover}" +
        ".cs-photo img{object-fit:cover}").length === 5],
    ["contain plus padding passes edge clip",
      photoEdgeClipFaults(
        ".product-photo{padding:8px}" +
        ".product-photo img{object-fit:contain}").length === 0],
    ["contain without padding faults edge clip",
      photoEdgeClipFaults(
        ".tile-photo img{object-fit:contain}").length === 1],
    ["cover with padding still faults edge clip",
      photoEdgeClipFaults(
        ".cs-photo{padding:8px}.cs-photo img{object-fit:cover}")
        .length === 1],
    ["absent photo surface does not fault edge clip",
      photoEdgeClipFaults(".hero img{object-fit:cover}").length === 0],
    ["Current tile beside Current host stays",
      relatedGenerationFault({ generation: "Current" },
        { generation: "Current" }) === null],
    ["Current beside Prior is generation mismatch",
      relatedGenerationFault({ generation: "Current" },
        { generation: "Prior" }) === "mismatch"],
    ["stated beside unstated generation is unproven both ways",
      relatedGenerationFault({ generation: "Current" },
        { generation: "" }) === "unproven" &&
      relatedGenerationFault({ generation: "" },
        { generation: "Current" }) === "unproven" &&
      relatedGenerationFault({ generation: "Current" },
        { generation: "2024" }) === "unproven"],
    ["both unstated generation may pair",
      relatedGenerationFault({ generation: "" },
        { generation: "2024" }) === null],
    /* Visual additions negative proofs (Dec 12, 2026). */
    ["sticky bar phone safe area css passes",
      stickyBarCssFaults(GOOD_STICKY_CSS).length === 0],
    ["sticky bar without safe area faults",
      stickyBarCssFaults(GOOD_STICKY_CSS
        .replace(/env\(safe-area-inset-bottom, 0px\)/g, "0px"))
        .some(r => /safe-area/.test(r))],
    ["sticky bar shown on desktop faults",
      stickyBarCssFaults(GOOD_STICKY_CSS +
        ".sticky-buy{display:block;position:fixed;bottom:0}")
        .some(r => /outside the phone media/.test(r))],
    ["sticky bar without page bottom padding faults",
      stickyBarCssFaults(GOOD_STICKY_CSS.replace(
        /body\.sticky-buy-visible\{[^}]*\}/, ""))
        .some(r => /bottom padding/.test(r))],
    ["sticky bar visible by default faults",
      stickyBarCssFaults(GOOD_STICKY_CSS.replace(
        "opacity:0;visibility:hidden", "opacity:1;visibility:visible"))
        .some(r => /hidden by default/.test(r))],
    ["sticky matchMedia bare call faults",
      stickyMatchMediaUnguarded(
        "function bindStickyBuy(app){ var phone = " +
        "window.matchMedia(\"(max-width: 767px)\"); }")],
    ["sticky matchMedia early return guard passes",
      !stickyMatchMediaUnguarded(
        "function bindStickyBuy(app){ if(!window.matchMedia) " +
        "return; var phone = " +
        "window.matchMedia(\"(max-width: 767px)\"); }")],
    ["history graph rise after low exact labels and points",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 105, readDate: "2026-11-23" },
          { retailer: "B", priceCad: 75, readDate: "2026-12-02" },
          { retailer: "B", priceCad: 105, readDate: "2026-12-03" },
          { retailer: "C", priceCad: 89.99, readDate: "2026-12-03" },
          { retailer: "D", priceCad: 89.95, readDate: "2026-12-10" },
          { retailer: "D", priceCad: 89.95, readDate: "2026-12-14" }]);
        return e.eligible && e.series.length === 5 &&
          e.ends.join("|") ===
            "$105.00 at A \u00b7 Nov 23|Low $75.00 at B \u00b7 Dec 2|" +
            "Now $89.95 at D \u00b7 Dec 14" &&
          e.label === "Lowest listed price by date. Start " +
            "$105.00 at A on Nov 23, 2026. Recorded low $75.00 " +
            "at B on Dec 2, 2026. Now $89.95 at D on Dec 14, 2026." &&
          historyEndpointFaults(e, 89.95, { sparkCount: 1,
            ends: e.ends, aria: e.label,
            heading: e.summary }).length === 0; })()],
    ["history graph cumulative form faults endpoint",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 105, readDate: "2026-11-23" },
          { retailer: "B", priceCad: 75, readDate: "2026-12-02" },
          { retailer: "B", priceCad: 105, readDate: "2026-12-03" },
          { retailer: "D", priceCad: 89.95, readDate: "2026-12-14" }]);
        const faults = historyEndpointFaults(e, 89.95,
          { sparkCount: 1,
            ends: ["$105.00 \u00b7 Nov 23, 2026",
              "$75.00 \u00b7 Dec 2, 2026"],
            aria: "Recorded low by date: $105.00 on Nov 23, 2026; " +
              "$75.00 on Dec 2, 2026. Latest read Dec 14, 2026.",
            heading: e.summary });
        return faults.length >= 3; })()],
    ["history graph fall to new low at now hides low label",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 1999.99, readDate: "2026-11-21" },
          { retailer: "A", priceCad: 1599.99, readDate: "2026-12-08" },
          { retailer: "A", priceCad: 1599.99, readDate: "2026-12-12" }]);
        return e.eligible && !e.lowShown &&
          e.ends.join("|") ===
            "$1,999.99 at A \u00b7 Nov 21|Now $1,599.99 at A \u00b7 Dec 12" &&
          e.markers.length === 0; })()],
    ["history graph low equals now after rise hides low label",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 100, readDate: "2026-11-21" },
          { retailer: "A", priceCad: 120, readDate: "2026-12-01" },
          { retailer: "A", priceCad: 100, readDate: "2026-12-12" }]);
        return e.eligible && !e.lowShown &&
          e.ends[1] === "Now $100.00 at A \u00b7 Dec 12"; })()],
    ["history graph flat history renders none",
      !sparklineExpected([
        { retailer: "A", priceCad: 100, readDate: "2026-11-21" },
        { retailer: "B", priceCad: 120, readDate: "2026-12-01" },
        { retailer: "A", priceCad: 100, readDate: "2026-12-12" }]).eligible],
    ["history graph same date multiple stores one point",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 200, readDate: "2026-11-21" },
          { retailer: "B", priceCad: 150, readDate: "2026-11-21" },
          { retailer: "B", priceCad: 150, readDate: "2026-12-12" }]);
        return !e.eligible && e.series.length === 2 &&
          e.series[0].low === 150; })()],
    ["history graph stale store carried forward",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 80, readDate: "2026-11-21" },
          { retailer: "B", priceCad: 100, readDate: "2026-11-21" },
          { retailer: "B", priceCad: 90, readDate: "2026-12-12" }]);
        return !e.eligible && e.series[1].low === 80; })()],
    ["history graph single date renders none",
      !sparklineExpected([
        { retailer: "A", priceCad: 100, readDate: "2026-12-12" }]).eligible],
    ["history graph endpoint headline mismatch faults",
      (() => { const e = sparklineExpected([
          { retailer: "A", priceCad: 100, readDate: "2026-11-21" },
          { retailer: "A", priceCad: 90, readDate: "2026-12-12" }]);
        return historyEndpointFaults(e, 85, { sparkCount: 1,
          ends: e.ends, aria: e.label,
          heading: e.summary }).length === 1; })()],
    ["history detail changes table exact passes",
      (() => { const reads = [
          { retailer: "Adidas Canada", priceCad: 105, readDate: "2026-11-23" },
          { retailer: "Golf Town", priceCad: 75, readDate: "2026-12-02" },
          { retailer: "Golf Town", priceCad: 105, readDate: "2026-12-03" },
          { retailer: "Just Golf Stuff", priceCad: 89.99, readDate: "2026-12-02" },
          { retailer: "Golf Vault", priceCad: 89.95, readDate: "2026-12-10" },
          { retailer: "Golf Vault", priceCad: 89.95, readDate: "2026-12-14" }];
        const e = historyDetailExpected(reads);
        return e.rows.length === 1 &&
          e.rows[0].text === "Dec 3 \u00b7 Golf Town $75.00 \u2192 $105.00" &&
          e.rows[0].dir === "ph-up" &&
          e.tracked === "Tracked since Nov 23, 2026 \u00b7 4 stores read" &&
          historyDetailFaults(e, { detailPresent: true,
            chartCount: 0, legendCount: 0, recordedHead: false,
            graphCount: 1, rows: e.rows.map(r => r.text),
            dirs: e.rows.map(r => r.dir),
            arias: e.rows.map(r => r.aria), zeroLine: "",
            tracked: e.tracked, checksCount: reads.length,
            foldLabel: "See price history detail" }).length === 0; })()],
    ["history detail duplicate chart and legend fault",
      (() => { const e = historyDetailExpected([
          { retailer: "A", priceCad: 100, readDate: "2026-12-01" },
          { retailer: "A", priceCad: 90, readDate: "2026-12-12" }]);
        const faults = historyDetailFaults(e, { detailPresent: true,
          chartCount: 1, legendCount: 1, recordedHead: true,
          graphCount: 2, rows: e.rows.map(r => r.text),
          dirs: e.rows.map(r => r.dir),
          arias: e.rows.map(r => r.aria), zeroLine: "",
          tracked: e.tracked, checksCount: 2,
          foldLabel: "See price history detail" });
        return faults.length === 4 &&
          e.rows[0].dir === "ph-down"; })()],
    ["history detail zero change line exact",
      (() => { const e = historyDetailExpected([
          { retailer: "A", priceCad: 100, readDate: "2026-12-01" },
          { retailer: "A", priceCad: 100, readDate: "2026-12-12" }]);
        return e.zero && e.tracked ===
          "Tracked since Dec 1, 2026 \u00b7 1 store read" &&
          historyDetailFaults(e, { detailPresent: true,
            chartCount: 0, legendCount: 0, recordedHead: false,
            graphCount: 0, rows: [], dirs: [], arias: [],
            zeroLine: "No price change recorded.",
            tracked: e.tracked, checksCount: 2,
            foldLabel: "See price history detail" }).length === 0 &&
          historyDetailFaults(e, { detailPresent: true,
            chartCount: 0, legendCount: 0, recordedHead: false,
            graphCount: 0, rows: [], dirs: [], arias: [],
            zeroLine: "", tracked: e.tracked, checksCount: 2,
            foldLabel: "See price history detail" }).length === 1; })()],
    ["history detail wrong row figures fault",
      (() => { const e = historyDetailExpected([
          { retailer: "A", priceCad: 100, readDate: "2025-12-01" },
          { retailer: "A", priceCad: 90, readDate: "2026-01-12" }]);
        return e.rows[0].text ===
          "Jan 12 \u00b7 A $100.00 \u2192 $90.00" &&
          historyDetailFaults(e, { detailPresent: true,
            chartCount: 0, legendCount: 0, recordedHead: false,
            graphCount: 1,
            rows: ["Jan 12 \u00b7 A $100.00 \u2192 $95.00"],
            dirs: ["ph-down"], arias: e.rows.map(r => r.aria),
            zeroLine: "", tracked: e.tracked, checksCount: 2,
            foldLabel: "See price history detail" }).length === 1; })()],
    ["percent chip stated was arithmetic",
      savingsChipExpected({ isDrop: true, featuredSaving: 400,
        statedWas: 1999.99, featuredPrice: 1599.99 }) === 20 &&
      savingsChipExpected({ isDrop: true, featuredSaving: 550,
        statedWas: 2199.99, featuredPrice: 1649.99 }) === 25],
    ["percent chip recorded high basis renders none",
      savingsChipExpected({ isDrop: true, featuredSaving: 400,
        statedWas: null, featuredPrice: 1599.99 }) === null &&
      savingsChipExpected({ isDrop: true, featuredSaving: 400,
        statedWas: 1599.99, featuredPrice: 1599.99 }) === null],
    ["percent chip under one percent renders none",
      savingsChipExpected({ isDrop: true, featuredSaving: 4,
        statedWas: 1000, featuredPrice: 996 }) === null],
    ["percent chip without drop gate renders none",
      savingsChipExpected({ isDrop: false, featuredSaving: 400,
        statedWas: 1999.99, featuredPrice: 1599.99 }) === null],
    /* Home web app negative proofs (Dec 12, 2026). */
    ["nav fade arrow affordance reverses at end passes",
      navAffordanceFaults(GOOD_NAV_CSS_FULL, GOOD_NAV_JS,
        GOOD_NAV_HTML).length === 0],
    ["nav clipped with no affordance faults",
      navAffordanceFaults(GOOD_NAV_CSS, "", "<nav></nav>").length >= 10],
    ["nav hint visible by default faults",
      navAffordanceFaults(GOOD_NAV_CSS_FULL.replace(
        "opacity:0;visibility:hidden", "opacity:1;visibility:visible"),
        GOOD_NAV_JS, GOOD_NAV_HTML).length === 1],
    ["nav hint not reversing at end faults",
      navAffordanceFaults(GOOD_NAV_CSS_FULL.replace(
        ".nav-wrap.nav-at-end .nav-scroll-hint{right:auto;left:0}",
        ".nav-wrap.nav-at-end .nav-scroll-hint{right:0}"),
        GOOD_NAV_JS, GOOD_NAV_HTML).length === 1],
    ["nav active section under fade faults",
      navAffordanceFaults(GOOD_NAV_CSS_FULL,
        GOOD_NAV_JS.replace("navRect.right - 44", "navRect.right"),
        GOOD_NAV_HTML).length === 1],
    ["scorecard date clear of circle thumb 72 passes",
      scorecardDateCircleCssFaults(GOOD_SCORECARD_CSS).length === 0],
    ["scorecard date under circle desktop faults",
      scorecardDateCircleCssFaults(GOOD_SCORECARD_CSS.replace(
        "margin-top:0", "margin-top:10px")).length === 1],
    ["scorecard date gap inside circle extension faults",
      scorecardDateCircleCssFaults(GOOD_SCORECARD_CSS.replace(
        "gap:14px", "gap:11px")).length === 1],
    ["scorecard thumb under 72 faults",
      scorecardDateCircleCssFaults(GOOD_SCORECARD_CSS.replace(
        "width:72px;height:72px", "width:56px;height:56px"))
        .length === 1],
    ["scorecard circle motion unsettled faults",
      scorecardDateCircleCssFaults(GOOD_SCORECARD_CSS.replace(
        "stroke-dashoffset:0", "stroke-dashoffset:100"))
        .length === 1],
    ["saves basis stated once short verdict labels passes",
      savesBasisLabelFaults(
        "Biggest gaps first. Listed prices are dated. Save " +
        "compares the lowest read with the highest store read.",
        ["vs highest store read", "vs highest store read"],
        ["PRODUCT", "STORE READS LOWEST FIRST", "GAP"]).length === 0],
    ["saves basis long row label faults",
      savesBasisLabelFaults(
        "Biggest gaps first. Listed prices are dated. Save " +
        "compares the lowest read with the highest store read.",
        ["Saves vs highest store we read"],
        ["PRODUCT", "STORE READS LOWEST FIRST", "GAP"]).length === 1],
    ["saves basis retailer union head faults",
      savesBasisLabelFaults(
        "Store listed prices. Each price carries its read date.",
        [],
        ["PRODUCT", "GOLF TOWN",
         "SAVES VS THE HIGHEST STORE WE READ"]).length === 3],
    ["scorecard lowest first circled passes",
      scorecardLowestFirstFaults([GOOD_SC_ROW]).length === 0],
    ["scorecard lowest second faults",
      scorecardLowestFirstFaults([Object.assign({}, GOOD_SC_ROW, {
        reads:[
          { price:6299.98, tag:"", circled:false },
          { price:6299.95, tag:"Lowest read", circled:true },
          { price:7249.99, tag:"", circled:false }
        ] })]).length >= 2],
    ["scorecard circle on second read faults",
      scorecardLowestFirstFaults([Object.assign({}, GOOD_SC_ROW, {
        reads:[
          { price:6299.95, tag:"Lowest read", circled:false },
          { price:6299.98, tag:"Essentially tied", circled:true },
          { price:7249.99, tag:"", circled:false }
        ] })]).length === 2],
    ["scorecard verdict in row head passes",
      scorecardVerdictFaults(GOOD_SC_SECTION,
        [GOOD_SC_ROW]).length === 0],
    ["scorecard verdict missing faults",
      scorecardVerdictFaults(GOOD_SC_SECTION,
        [Object.assign({}, GOOD_SC_ROW,
          { verdictText:"", basisText:"" })]).length === 2],
    ["scorecard basis repeated long form faults",
      scorecardVerdictFaults(GOOD_SC_SECTION +
        " Saves vs highest store we read $950",
        [GOOD_SC_ROW]).length === 1],
    ["scorecard essentially tied labelled passes",
      scorecardTiedFaults([GOOD_SC_ROW]).length === 0],
    ["scorecard essentially tied unlabelled faults",
      scorecardTiedFaults([Object.assign({}, GOOD_SC_ROW, {
        reads:[
          { price:6299.95, tag:"Lowest read", circled:true },
          { price:6299.98, tag:"", circled:false },
          { price:7249.99, tag:"", circled:false }
        ] })]).length === 1],
    ["scorecard false essentially tied faults",
      scorecardTiedFaults([Object.assign({}, GOOD_SC_ROW, {
        reads:[
          { price:1649.99, tag:"Lowest read", circled:true },
          { price:2199.99, tag:"Essentially tied", circled:false }
        ] })]).length === 1],
    ["scorecard row height budget passes",
      scorecardRowHeightCssFaults(GOOD_SCORECARD_CSS).length === 0],
    ["scorecard row height over budget faults",
      scorecardRowHeightCssFaults(GOOD_SCORECARD_CSS.replace(
        "min-height:30px", "min-height:40px")).length === 2],
    ["scorecard row side margin under 14 faults",
      scorecardRowHeightCssFaults(GOOD_SCORECARD_CSS.replace(
        "padding:8px 14px 6px", "padding:8px 10px 6px"))
        .length === 1],
    ["scorecard tap cue and label passes",
      scorecardTapCueFaults([GOOD_SC_ROW]).length === 0 &&
      scorecardTapCueCssFaults(GOOD_SCORECARD_CSS).length === 0],
    ["scorecard tap cue missing faults",
      scorecardTapCueFaults([Object.assign({}, GOOD_SC_ROW,
        { viewText:"" })]).length === 1],
    ["scorecard tap label missing lowest faults",
      scorecardTapCueFaults([Object.assign({}, GOOD_SC_ROW,
        { ariaLabel:"View Garmin Approach R50" })]).length >= 4],
    ["scorecard mainstream membership passes",
      scorecardLuxuryFirstFaults([
        { sku:"srixon-zxi5-irons", category:"Iron Sets",
          reads:[{price:1649.99},{price:2199.99}] },
        { sku:"cal-reva-8-set", category:"Package Sets",
          reads:[{price:1199.87},{price:1699.99}] },
        { sku:"wilson-dynapwr-carbon-driver", category:"Drivers",
          reads:[{price:379.98},{price:699.99}] }
      ]).length === 0],
    ["scorecard luxury first faults",
      scorecardLuxuryFirstFaults([
        { sku:"honma-beres-09-3-star-ladies-irons",
          category:"Iron Sets",
          reads:[{price:4331.24},{price:5774.99}] }
      ]).length === 1],
    ["scorecard repeat category faults",
      scorecardLuxuryFirstFaults([
        { sku:"a", category:"Iron Sets",
          reads:[{price:900},{price:1300}] },
        { sku:"b", category:"Iron Sets",
          reads:[{price:1000},{price:1400}] }
      ]).length === 1],
    ["flagged ordinary capped percent order passes",
      flaggedOrdinaryOrder(flaggedDrops).map(p => p.skuId).join(",") ===
        "capped,cobra,pct-low,luxury" &&
      flaggedLuxuryFirstFaults(
        flaggedOrdinaryOrder(flaggedDrops).slice(0, 3),
        flaggedDrops).length === 0],
    ["flagged luxury first faults",
      flaggedLuxuryFirstFaults(
        [flaggedDrops[0], flaggedDrops[1]], flaggedDrops).length === 2],
    ["flagged uncapped saving order faults",
      flaggedLuxuryFirstFaults(
        [flaggedDrops[2], flaggedDrops[0]], flaggedDrops).length === 1],
    ["home flagged two column compact card passes",
      homeCardHeightCssFaults(GOOD_HOME_CARD_CSS).length === 0],
    ["home flagged one column tall card faults",
      homeCardHeightCssFaults(
        ".tile-photo{height:196px}.panel{min-height:96px}")
        .length === 7],
    ["home flagged photo over compact height faults",
      homeCardHeightCssFaults(GOOD_HOME_CARD_CSS.replace(
        "height:104px", "height:196px")).length === 1],
    /* Photo health gate (Dec 14, 2026): legacy dead warns, new or
       featured dead faults, the Drops list must equal the dead
       set, a candidate photo off the record faults, refused hosts
       warn unproven and stale checks warn or fault on featured. */
    ["photo legacy dead warns list exact passes",
      (() => { const f = photoHealthFindings(
        [{ skuId:"old", photo:{ retailer:"Store",
            imageUrl:"https://x/old.jpg", photoDate:"2026-12-10" } }],
        { max_age_days:7, baseline_dead:["old"], products:{ old:{
            retailer:"Store", image_url:"https://x/old.jpg",
            photo_date:"2026-12-10", verdict:"dead_404_410",
            checked_date:"2026-12-14" } } },
        ["old"], [], "2026-12-14");
        return f.length === 1 && f[0].severity === "warn" &&
          f[0].cls === "photo url confirmed dead"; })()],
    ["photo new dead faults",
      (() => { const f = photoHealthFindings(
        [{ skuId:"new", photo:{ retailer:"Store",
            imageUrl:"https://x/new.jpg", photoDate:"2026-12-10" } }],
        { max_age_days:7, baseline_dead:[], products:{ new:{
            retailer:"Store", image_url:"https://x/new.jpg",
            photo_date:"2026-12-10", verdict:"dead_404_410",
            checked_date:"2026-12-14" } } },
        ["new"], [], "2026-12-14");
        return f.length === 1 && f[0].severity === "fault"; })()],
    ["photo featured legacy dead faults",
      (() => { const f = photoHealthFindings(
        [{ skuId:"old", photo:{ retailer:"Store",
            imageUrl:"https://x/old.jpg", photoDate:"2026-12-10" } }],
        { max_age_days:7, baseline_dead:["old"], products:{ old:{
            retailer:"Store", image_url:"https://x/old.jpg",
            photo_date:"2026-12-10", verdict:"dead_404_410",
            checked_date:"2026-12-14" } } },
        ["old"], ["old"], "2026-12-14");
        return f.length === 1 && f[0].severity === "fault"; })()],
    ["photo dead list stale both ways faults",
      (() => { const f = photoHealthFindings(
        [{ skuId:"alive", photo:{ retailer:"Store",
            imageUrl:"https://x/a.jpg", photoDate:"2026-12-10" } },
         { skuId:"dead", photo:{ retailer:"Store",
            imageUrl:"https://x/d.jpg", photoDate:"2026-12-10" } }],
        { max_age_days:7, baseline_dead:["dead"], products:{
            alive:{ retailer:"Store", image_url:"https://x/a.jpg",
              photo_date:"2026-12-10", verdict:"alive",
              checked_date:"2026-12-14" },
            dead:{ retailer:"Store", image_url:"https://x/d.jpg",
              photo_date:"2026-12-10", verdict:"dead_404_410",
              checked_date:"2026-12-14" } } },
        ["alive"], [], "2026-12-14");
        return f.filter(x => x.cls === "photo dead list stale" &&
          x.severity === "fault").length === 2; })()],
    ["photo record differs faults",
      (() => { const f = photoHealthFindings(
        [{ skuId:"a", photo:{ retailer:"Store",
            imageUrl:"https://x/other.jpg", photoDate:"2026-12-10" } }],
        { max_age_days:7, baseline_dead:[], products:{ a:{
            retailer:"Store", image_url:"https://x/a.jpg",
            photo_date:"2026-12-10", verdict:"alive",
            checked_date:"2026-12-14" } } },
        [], [], "2026-12-14");
        return f.length === 1 &&
          f[0].cls === "photo record differs" &&
          f[0].severity === "fault"; })()],
    ["photo refused warns unproven not dead",
      (() => { const f = photoHealthFindings(
        [{ skuId:"a", photo:{ retailer:"Store",
            imageUrl:"https://x/a.jpg", photoDate:"2026-12-10" } }],
        { max_age_days:7, baseline_dead:[], products:{ a:{
            retailer:"Store", image_url:"https://x/a.jpg",
            photo_date:"2026-12-10", verdict:"unproven_refused",
            checked_date:"2026-12-14" } } },
        [], [], "2026-12-14");
        return f.length === 1 && f[0].cls === "photo url stale" &&
          f[0].severity === "warn"; })()],
    ["photo stale check featured faults plain warns",
      (() => { const mk = feat => photoHealthFindings(
        [{ skuId:"a", photo:{ retailer:"Store",
            imageUrl:"https://x/a.jpg", photoDate:"2026-12-01" } }],
        { max_age_days:7, baseline_dead:[], products:{ a:{
            retailer:"Store", image_url:"https://x/a.jpg",
            photo_date:"2026-12-01", verdict:"alive",
            checked_date:"2026-12-01" } } },
        [], feat, "2026-12-14");
        return mk([])[0].severity === "warn" &&
          mk(["a"])[0].severity === "fault"; })()],
    ["cart price headline faults",
      cartPriceFindings({ headlineListedPriceCad:359.90,
        savingCad:0, highPriceCad:499.97, reads:[
          { retailer:"Golf Town", priceCad:449.87,
            cartPriceCad:359.90, readDate:"2026-12-14" },
          { retailer:"Niagara", priceCad:398.99,
            readDate:"2026-12-14" }] },
        "$359.90 in cart").some(x =>
          x.cls === "cart price headlines")],
    ["cart secondary listed primary passes",
      cartPriceFindings({ headlineListedPriceCad:398.99,
        savingCad:0, highPriceCad:499.97, reads:[
          { retailer:"Golf Town", priceCad:449.87,
            cartPriceCad:359.90, readDate:"2026-12-14" },
          { retailer:"Niagara", priceCad:398.99,
            readDate:"2026-12-14" }] },
        "$359.90 in cart $359.90 in cart").length === 0],
    ["cart secondary missing faults",
      cartPriceFindings({ headlineListedPriceCad:398.99,
        reads:[{ retailer:"Golf Town", priceCad:449.87,
          cartPriceCad:359.90, readDate:"2026-12-14" }] },
        "").some(x => x.cls === "cart secondary missing")],
    ["sold out headline faults",
      soldOutFindings({ headlineRetailer:"Par Tee Golf",
        headlinePriceCad:699.99, flagRetailer:"Par Tee Golf",
        flagToCad:699.99, isDrop:false, reads:[
          { retailer:"GreenTee Golf Shop", priceCad:999.99,
            readDate:"2026-12-03" },
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-15", availability:"sold_out" }] },
        { inDrops:true, buyRetailers:["Par Tee Golf"],
          scorecardRetailers:["Par Tee Golf","GreenTee Golf Shop"],
          rows:[{ name:"Par Tee Golf", oos:false }],
          text:"", tilePrice:699.99,
          answerText:"The lowest listed Canadian price is $699.99 at Par Tee Golf.",
          relatedTargets:[{ skuId:"x", headlineOutOfStock:true }] })
        .map(x => x.cls).join(",") ===
        "sold out price headlines,sold out tile headlines," +
        "sold out drop listed,sold out drop listed," +
        "sold out buy rendered,sold out scorecard ranked," +
        "sold out state unshown," +
        "sold out answer claim,sold out related tile"],
    ["sold out stated plainly passes",
      soldOutFindings({ headlineRetailer:"GreenTee Golf Shop",
        headlinePriceCad:999.99, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"GreenTee Golf Shop", priceCad:999.99,
            readDate:"2026-12-03" },
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-15", availability:"sold_out" }] },
        { inDrops:false, buyRetailers:["GreenTee Golf Shop"],
          scorecardRetailers:["GreenTee Golf Shop"],
          rows:[{ name:"Par Tee Golf", oos:true },
                { name:"GreenTee Golf Shop", oos:false }],
          text:"Cheaper at Par Tee Golf, $699.99, recorded out of stock.",
          tilePrice:999.99,
          answerText:"The lowest listed Canadian price is $999.99 at GreenTee Golf Shop. A lower price of $699.99 at Par Tee Golf is recorded out of stock.",
          relatedTargets:[] }).length === 0],
    ["sold out out_of_stock token stated plainly passes",
      soldOutFindings({ headlineRetailer:"GreenTee Golf Shop",
        headlinePriceCad:999.99, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"GreenTee Golf Shop", priceCad:999.99,
            readDate:"2026-12-03" },
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-15", availability:"out_of_stock" }] },
        { inDrops:false, buyRetailers:["GreenTee Golf Shop"],
          scorecardRetailers:["GreenTee Golf Shop"],
          rows:[{ name:"Par Tee Golf", oos:true },
                { name:"GreenTee Golf Shop", oos:false }],
          text:"Cheaper at Par Tee Golf, $699.99, recorded out of stock.",
          tilePrice:999.99,
          answerText:"The lowest listed Canadian price is $999.99 at GreenTee Golf Shop. A lower price of $699.99 at Par Tee Golf is recorded out of stock.",
          relatedTargets:[] }).length === 0 &&
      soldOutRecordOos({}, "Par Tee Golf",
        { availability:"out_of_stock", source:"Live browser read" }) === true],
    ["sold out everywhere faults",
      soldOutFindings({ headlineRetailer:"Par Tee Golf",
        headlinePriceCad:699.99, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"GreenTee Golf Shop", priceCad:999.99,
            readDate:"2026-12-15", availability:"sold_out" },
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-15", availability:"sold_out" }] },
        { text:"LOWEST LISTED $699.99",
          verdictText:"LOWEST LISTED $699.99 Par Tee Golf",
          stickyText:"$699.99 Buy at Par Tee Golf",
          tileText:"$699.99 Par Tee Golf",
          answerText:"The lowest listed price is $699.99 at Par Tee Golf.",
          rows:[{ name:"Par Tee Golf", oos:true, lowest:true,
                  text:"Lowest listed" },
                { name:"GreenTee Golf Shop", oos:true, text:"" }] })
        .filter(x => x.cls.startsWith("sold out everywhere"))
        .length >= 5],
    ["sold out everywhere stated passes",
      soldOutFindings({ headlineRetailer:"Par Tee Golf",
        headlinePriceCad:699.99, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"GreenTee Golf Shop", priceCad:999.99,
            readDate:"2026-12-15", availability:"sold_out" },
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-15", availability:"sold_out" }] },
        { text:"SOLD OUT Sold out at every store we read.",
          verdictText:"SOLD OUT Sold out at every store we read.",
          stickyText:"", tileText:"Sold out at every store we read.",
          answerText:"The Honma Beres Black is recorded out of stock at every store we read.",
          rows:[{ name:"Par Tee Golf", oos:true, text:"Out of stock" },
                { name:"GreenTee Golf Shop", oos:true,
                  text:"Out of stock" }] }).length === 0],
    ["sold out only store read passes",
      soldOutFindings({ headlineRetailer:"Golf Town",
        headlinePriceCad:99.87, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"Golf Town", priceCad:99.87,
            readDate:"2026-12-16", availability:"sold_out" }] },
        { text:"SOLD OUT Sold out at every store we read.",
          verdictText:"SOLD OUT Sold out at every store we read.",
          stickyText:"", tileText:"Sold out at every store we read.",
          answerText:"The bag is recorded out of stock at every store we read.",
          rows:[{ name:"Golf Town", oos:true,
                  text:"Only store read Out of stock" }] }).length === 0],
    ["left hand only unshown faults",
      soldOutFindings({ headlineRetailer:"Golf Vault",
        headlinePriceCad:449.95, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"Golf Vault", priceCad:449.95,
            readDate:"2026-12-15", availability:"left_hand_only" },
          { retailer:"Canadian Pro Shop Online", priceCad:539.99,
            readDate:"2026-12-15" }] },
        { text:"$449.95 Golf Vault", tileText:"$449.95 Golf Vault",
          stickyText:"$449.95 Golf Vault",
          answerText:"The lowest listed price is $449.95 at Golf Vault.",
          rows:[{ name:"Golf Vault", oos:false, text:"Buy" }] })
        .filter(x => x.cls === "left hand only state unshown")
        .length === 5],
    ["left hand only stated passes",
      soldOutFindings({ headlineRetailer:"Golf Vault",
        headlinePriceCad:449.95, flagRetailer:null, isDrop:false,
        reads:[
          { retailer:"Golf Vault", priceCad:449.95,
            readDate:"2026-12-15", availability:"left_hand_only" },
          { retailer:"Canadian Pro Shop Online", priceCad:539.99,
            readDate:"2026-12-15" }] },
        { text:"Left hand only. Right hand recorded out of stock.",
          tileText:"Left hand only.",
          stickyText:"Left hand only \u00b7 Golf Vault",
          answerText:"That price is left hand only at Golf Vault.",
          rows:[{ name:"Golf Vault", oos:false, leftHand:true,
                  text:"Left hand only Buy" }] }).length === 0],
    ["photo state missing faults",
      photoHealthFindings([], null, [], [], "2026-12-14")
        .length === 1],
    ["crown lowest claim false faults",
      crownLowestFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2029.95,
            readDate:"2026-12-14" },
          { retailer:"Par Tee Golf", priceCad:1623.99,
            readDate:"2026-12-18", availability:"sold_out" }] },
        { crownTexts:["Lowest listed",
            "Read Dec 14, 2026. Fresher reads below."],
          answerText:"The lowest listed Canadian price we have read for the Apex MB is $2,029.95 at Golf Vault, read Dec 14, 2026." })
        .filter(x => x.cls === "crown lowest claim false").length === 2],
    ["crown lowest in stock passes",
      crownLowestFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2029.95,
            readDate:"2026-12-14" },
          { retailer:"Par Tee Golf", priceCad:1623.99,
            readDate:"2026-12-18", availability:"sold_out" }] },
        { crownTexts:["Lowest in stock"],
          answerText:"The lowest in stock Canadian price we have read for the Apex MB is $2,029.95 at Golf Vault, read Dec 14, 2026." })
        .length === 0],
    ["crown lowest listed true passes",
      crownLowestFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2029.95,
            readDate:"2026-12-14" },
          { retailer:"Par Tee Golf", priceCad:2199.99,
            readDate:"2026-12-18", availability:"sold_out" }] },
        { crownTexts:["Lowest listed"],
          answerText:"The lowest listed Canadian price we have read." })
        .length === 0],
    ["graph low label overlap faults",
      graphLabelFindings({ lowPct:84, stacked:false })
        .filter(x => x.cls === "graph low label overlap").length === 1 &&
      graphLabelFindings({ lowPct:16, stacked:false })
        .filter(x => x.cls === "graph low label overlap").length === 1],
    ["graph low label stacked passes",
      graphLabelFindings({ lowPct:84, stacked:true }).length === 0 &&
      graphLabelFindings({ lowPct:50, stacked:false }).length === 0 &&
      graphLabelFindings({ lowPct:null, stacked:false }).length === 0],
    ["sold out store link missing faults",
      soldOutStoreLinkFindings({ oos:true,
        productUrl:"https://parteegolf.ca/products/callaway-2024-apex-mb-irons",
        nameHref:null }).length === 1 &&
      soldOutStoreLinkFindings({ oos:true,
        productUrl:"https://parteegolf.ca/products/callaway-2024-apex-mb-irons",
        nameHref:"https://example.ca/other" }).length === 1],
    ["sold out store link present passes",
      soldOutStoreLinkFindings({ oos:true,
        productUrl:"https://parteegolf.ca/products/callaway-2024-apex-mb-irons",
        nameHref:"https://parteegolf.ca/products/callaway-2024-apex-mb-irons" })
        .length === 0 &&
      soldOutStoreLinkFindings({ oos:true, productUrl:null,
        nameHref:null }).length === 0 &&
      soldOutStoreLinkFindings({ oos:false,
        productUrl:"https://example.ca/p", nameHref:null }).length === 0],
    ["stock state line wrong faults",
      stockStateFindings({ rows:[{ name:"Golf Vault",
        availability:"in_stock", stockIn:false, stockOut:false,
        hasBuy:true }] }).length === 1 &&
      stockStateFindings({ rows:[{ name:"Par Tee Golf",
        availability:"sold_out", stockIn:false, stockOut:false,
        hasBuy:false }] }).length === 1 &&
      stockStateFindings({ rows:[{ name:"Par Tee Golf",
        availability:"out_of_stock", stockIn:false,
        stockOut:true, hasBuy:true }] }).length === 1 &&
      stockStateFindings({ rows:[{ name:"Golf Town",
        availability:"", stockIn:true, stockOut:false,
        hasBuy:true }] }).length === 1 &&
      stockStateFindings({ rows:[], crown:{ store:"Golf Vault",
        availability:"in_stock", readDateText:"Dec 20, 2026",
        lineText:null } }).length === 1 &&
      stockStateFindings({ rows:[], crown:{ store:"Golf Vault",
        availability:"in_stock", readDateText:"Dec 20, 2026",
        lineText:"In stock at Golf Town, read Dec 20, 2026" } })
        .length === 1 &&
      stockStateFindings({ rows:[], crown:{ store:"Golf Vault",
        availability:"", readDateText:"Dec 20, 2026",
        lineText:"In stock at Golf Vault, read Dec 20, 2026" } })
        .length === 1 &&
      stockStateFindings({ rows:[], crown:{ store:null,
        availability:null, readDateText:null,
        lineText:"In stock at Golf Vault, read Dec 20, 2026" } })
        .length === 1],
    ["stock state line right passes",
      stockStateFindings({ rows:[
        { name:"Golf Vault", availability:"in_stock",
          stockIn:true, stockOut:false, hasBuy:true },
        { name:"Par Tee Golf", availability:"sold_out",
          stockIn:false, stockOut:true, hasBuy:false },
        { name:"Golf Town", availability:"",
          stockIn:false, stockOut:false, hasBuy:true },
        { name:"Bulzai Golf", availability:"left_hand_only",
          stockIn:false, stockOut:false, hasBuy:true }],
        crown:{ store:"Golf Vault", availability:"in_stock",
          readDateText:"Dec 20, 2026",
          lineText:"In stock at Golf Vault, read Dec 20, 2026" } })
        .length === 0 &&
      stockStateFindings({ rows:[], crown:{ store:"Golf Vault",
        availability:"sold_out", readDateText:"Dec 18, 2026",
        lineText:null } }).length === 0 &&
      stockStateFindings({ rows:[], crown:{ store:null,
        availability:null, readDateText:null, lineText:null } })
        .length === 0],
    ["single store crown missing faults",
      singleStoreCrownFindings({}, { storeCount:1, hasPrice:true,
        headlineOos:false, boxPresent:false,
        boxCarriesFigure:false }).length === 1 &&
      singleStoreCrownFindings({}, { storeCount:1, hasPrice:true,
        headlineOos:false, boxPresent:true,
        boxCarriesFigure:false }).length === 1],
    ["single store crown present passes",
      singleStoreCrownFindings({}, { storeCount:1, hasPrice:true,
        headlineOos:false, boxPresent:true,
        boxCarriesFigure:true }).length === 0 &&
      singleStoreCrownFindings({}, { storeCount:2, hasPrice:true,
        headlineOos:false, boxPresent:false,
        boxCarriesFigure:false }).length === 0 &&
      singleStoreCrownFindings({}, { storeCount:1, hasPrice:true,
        headlineOos:true, boxPresent:true,
        boxCarriesFigure:false }).length === 0 &&
      singleStoreCrownFindings({}, { storeCount:1, hasPrice:false,
        headlineOos:false, boxPresent:false,
        boxCarriesFigure:false }).length === 0],
    ["crown crowd unstacked faults",
      crownCrowdFindings({ hasSlimVerdict:true, rivalCount:2,
        rivalNames:["Niagara Golf Warehouse",
          "Canadian Pro Shop Online"], featuredStore:"Golf Town",
        boxCrowded:false }).length === 1 &&
      crownCrowdFindings({ hasSlimVerdict:true, rivalCount:1,
        rivalNames:["Niagara Golf Warehouse"],
        featuredStore:"Golf Town", boxCrowded:false }).length === 1 &&
      crownCrowdFindings({ hasSlimVerdict:true, rivalCount:1,
        rivalNames:["Golf Town"],
        featuredStore:"Canadian Pro Shop Online",
        boxCrowded:false }).length === 1],
    ["crown crowd stacked passes",
      crownCrowdFindings({ hasSlimVerdict:true, rivalCount:2,
        rivalNames:["Niagara Golf Warehouse",
          "Canadian Pro Shop Online"], featuredStore:"Golf Town",
        boxCrowded:true }).length === 0 &&
      crownCrowdFindings({ hasSlimVerdict:true, rivalCount:1,
        rivalNames:["Golf Town"], featuredStore:"Golf Town",
        boxCrowded:false }).length === 0 &&
      crownCrowdFindings({ hasSlimVerdict:false, rivalCount:2,
        rivalNames:["Niagara Golf Warehouse",
          "Canadian Pro Shop Online"], featuredStore:"Golf Town",
        boxCrowded:false }).length === 0],
    ["crown overlap measured faults",
      crownOverlapFindings({ form:"verdict", intersections:[
        { a:"store", b:"side:verdict-rival",
          aText:"GreenTee Golf Shop · before tax",
          bText:"Next $2,303.00 at Golf Town, read Dec 21, 2026",
          ox:18.3, oy:37.8 }], overflow:[], spill:[
        { label:"store", text:"GreenTee Golf Shop · before tax",
          dx:18.3 }] }).length === 2 &&
      crownOverlapFindings({ form:"verdict", intersections:[],
        overflow:[{ label:"store", text:"Golf Town · before tax",
          dx:3 }], spill:[] }).length === 1 &&
      crownOverlapFindings(null).length === 1 &&
      crownOverlapFindings({ form:"error", err:"boom" }).length === 1],
    ["crown overlap measured clean passes",
      crownOverlapFindings({ form:"verdict", intersections:[],
        overflow:[], spill:[] }).length === 0 &&
      crownOverlapFindings({ form:"single", intersections:[],
        overflow:[], spill:[] }).length === 0],
    ["carrier price far under set peers faults",
      (() => { const f = carrierPriceFarUnderFindings({
        category:"Iron Sets", reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14" },
          { retailer:"Par Tee Golf", priceCad:2799.99,
            readDate:"2026-12-18" },
          { retailer:"Niagara Golf Warehouse", priceCad:436.67,
            readDate:"2026-12-18", availability:"in_stock" }] });
        return f.length === 1 &&
          f[0].cls === "carrier price far under set peers" &&
          f[0].example.includes("Niagara Golf Warehouse") &&
          f[0].example.includes("$436.67") &&
          f[0].example.includes("$2,599.95"); })()],
    ["carrier price far under set peers sold out still faults",
      carrierPriceFarUnderFindings({ category:"Iron Sets", reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14" },
          { retailer:"Par Tee Golf", priceCad:2799.99,
            readDate:"2026-12-18" },
          { retailer:"Niagara Golf Warehouse", priceCad:436.67,
            readDate:"2026-12-18", availability:"sold_out" }] })
        .filter(x => x.cls === "carrier price far under set peers")
        .length === 1],
    ["carrier tight spread passes",
      carrierPriceFarUnderFindings({ category:"Iron Sets", reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14" },
          { retailer:"Canadian Pro Shop Online", priceCad:2599.95,
            readDate:"2026-12-18" },
          { retailer:"GlobalGolf Canada", priceCad:2599.99,
            readDate:"2026-12-18" },
          { retailer:"Par Tee Golf", priceCad:2799.99,
            readDate:"2026-12-18" }] }).length === 0 &&
      carrierPriceFarUnderFindings({ category:"Drivers", reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14" },
          { retailer:"Niagara Golf Warehouse", priceCad:436.67,
            readDate:"2026-12-18" }] }).length === 0 &&
      carrierPriceFarUnderFindings({ category:"Iron Sets", reads:[
          { retailer:"Niagara Golf Warehouse", priceCad:436.67,
            readDate:"2026-12-18" }] }).length === 0],
    ["globalgolf price far under peers faults",
      (() => { const f = globalgolfFarUnderFindings({
        category:"Drivers", reads:[
          { retailer:"Niagara Golf Warehouse", priceCad:1199.99,
            readDate:"2026-12-15" },
          { retailer:"GlobalGolf Canada", priceCad:532.49,
            readDate:"2026-12-17", availability:"in_stock" }] });
        return f.length === 1 &&
          f[0].cls === "globalgolf price far under peers" &&
          f[0].example.includes("$532.49") &&
          f[0].example.includes("$1,199.99"); })()],
    ["globalgolf price in line and exempt categories pass",
      globalgolfFarUnderFindings({ category:"Drivers", reads:[
          { retailer:"Golf Vault", priceCad:649.95,
            readDate:"2026-12-18" },
          { retailer:"GlobalGolf Canada", priceCad:649.99,
            readDate:"2026-12-18" }] }).length === 0 &&
      globalgolfFarUnderFindings({ category:"Balls", reads:[
          { retailer:"Golf Town", priceCad:74.99,
            readDate:"2026-12-18" },
          { retailer:"GlobalGolf Canada", priceCad:49.98,
            readDate:"2026-12-18" }] }).length === 0 &&
      globalgolfFarUnderFindings({ category:"Drivers", reads:[
          { retailer:"GlobalGolf Canada", priceCad:532.49,
            readDate:"2026-12-17" }] }).length === 0],
    ["featured row lacks live verification faults a feed only drop",
      featuredLiveFindings({
        flagRetailer:"Par Tee Golf", flagReadDate:"2026-12-18",
        flagToCad:699.99, reads:[
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-18",
            source:"Shopify feed read Dec 18 2026" }] },
        { inDrops:true, cutoff:"2026-12-04" })
        .filter(x => x.cls ===
          "featured row lacks live verification").length === 1],
    ["featured row lacks live verification passes a live verified drop",
      featuredLiveFindings({
        flagRetailer:"Par Tee Golf", flagReadDate:"2026-12-18",
        flagToCad:699.99, reads:[
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-12-18",
            source:"Live browser read Dec 18 2026" }] },
        { inDrops:true, cutoff:"2026-12-04" }).length === 0],
    ["featured row lacks live verification faults a stale live drop",
      featuredLiveFindings({
        flagRetailer:"Par Tee Golf", flagReadDate:"2026-11-20",
        flagToCad:699.99, reads:[
          { retailer:"Par Tee Golf", priceCad:699.99,
            readDate:"2026-11-20",
            source:"Live browser read Nov 20 2026" }] },
        { inDrops:true, cutoff:"2026-12-04" })
        .filter(x => x.cls ===
          "featured row lacks live verification").length === 1],
    ["featured row lacks live verification faults a carrier discovery scorecard end",
      featuredLiveFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14",
            source:"Live browser read Dec 14 2026" },
          { retailer:"Niagara Golf Warehouse", priceCad:436.67,
            readDate:"2026-12-17",
            source:"Carrier discovery live read Dec 17 2026" }] },
        { inScorecard:true, cutoff:"2026-12-04" })
        .filter(x => x.cls ===
          "featured row lacks live verification").length === 1],
    ["featured row lacks live verification faults a feed priced scorecard high end",
      featuredLiveFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14",
            source:"Live browser read Dec 14 2026" },
          { retailer:"Par Tee Golf", priceCad:2799.99,
            readDate:"2026-12-18",
            source:"Shopify feed read Dec 18 2026" }] },
        { inScorecard:true, cutoff:"2026-12-04" })
        .filter(x => x.cls ===
          "featured row lacks live verification").length === 1],
    ["featured row lacks live verification passes verified scorecard ends",
      featuredLiveFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14",
            source:"Live browser read Dec 14 2026" },
          { retailer:"Par Tee Golf", priceCad:2799.99,
            readDate:"2026-12-18",
            source:"Price audit correction, live read Dec 18 2026" },
          { retailer:"Golf Town", priceCad:2699.99,
            readDate:"2026-11-01",
            source:"Shopify feed read Nov 1 2026" }] },
        { inScorecard:true, cutoff:"2026-12-04" }).length === 0 &&
      featuredLiveFindings({ reads:[
          { retailer:"Golf Vault", priceCad:2599.95,
            readDate:"2026-12-14",
            source:"Live browser read Dec 14 2026" }] },
        { inScorecard:false, inDrops:false,
          cutoff:"2026-12-04" }).length === 0],
    ["recycled product in featured surface faults a recycled drop",
      recycledFeaturedFindings(
        { subcategory:"Used and Recycled" },
        { inDrops:true, inScorecard:false })
        .filter(x => x.cls ===
          "recycled product in featured surface").length === 1],
    ["recycled product in featured surface faults a recycled scorecard row",
      recycledFeaturedFindings(
        { subcategory:"Used and Recycled" },
        { inDrops:false, inScorecard:true })
        .filter(x => x.cls ===
          "recycled product in featured surface").length === 1],
    ["recycled product in featured surface passes new products and unfeatured recycled",
      recycledFeaturedFindings(
        { subcategory:"Dozen" },
        { inDrops:true, inScorecard:true }).length === 0 &&
      recycledFeaturedFindings(
        { subcategory:"Used and Recycled" },
        { inDrops:false, inScorecard:false }).length === 0],
    ["scorecard build mismatch faults a steel low leg against a graphite high leg",
      (() => { const f = scorecardBuildFindings({
        category:"Iron Sets",
        notes:"Included: right hand and left hand; set makeup " +
          "5-PW,GW in New condition; UST Mamiya Helium Nanocore " +
          "60 graphite shaft in Senior flex in right hand and " +
          "Regular flex in left hand, and Helium Nanocore IP 60 " +
          "graphite shaft in Stiff flex in left hand, at " +
          "GlobalGolf Canada. Not included: Regular and Stiff " +
          "flex in right hand in New condition; steel shafts " +
          "in New condition.",
        reads:[
          { retailer:"Golf Town", priceCad:879.98,
            readDate:"2026-12-27", availability:"in_stock",
            productUrl:"https://www.golftown.com/en-CA/clubs/" +
              "iron-sets/cleveland/zipcore-xl-5-pw-gw-iron-set-" +
              "with-steel-shafts-40143839.html" },
          { retailer:"GlobalGolf Canada", priceCad:1299.99,
            readDate:"2026-12-24", availability:"in_stock",
            productUrl:"https://www.globalgolf.ca/golf-clubs/" +
              "1072106-cleveland-zipcore-xl-iron-set/" }] },
        { inScorecard:true });
        return f.filter(x => !x.gap).length === 1 &&
          f.filter(x => x.gap).length === 0 &&
          f[0].cls === "scorecard build mismatch" &&
          f[0].example.includes("steel") &&
          f[0].example.includes("graphite"); })()],
    ["scorecard build mismatch passes legs in the same build",
      scorecardBuildFindings({
        category:"Iron Sets", notes:"",
        reads:[
          { retailer:"Golf Town", priceCad:879.98,
            readDate:"2026-12-27", availability:"in_stock",
            productUrl:"https://www.golftown.com/en-CA/x-with-steel-shafts-1.html" },
          { retailer:"Golf Vault", priceCad:1099.95,
            readDate:"2026-12-24", availability:"in_stock",
            productUrl:"https://www.golfvault.com/en-CA/x-with-steel-shafts-2.html" }] },
        { inScorecard:true }).length === 0],
    ["scorecard build mismatch lifts when the record shows both legs graphite",
      scorecardBuildFindings({
        category:"Iron Sets",
        notes:"Included: UST Mamiya Helium Nanocore 60 graphite " +
          "shaft in Senior flex, at GlobalGolf Canada.",
        reads:[
          { retailer:"Golf Town", priceCad:879.98,
            readDate:"2026-12-27", availability:"in_stock",
            productUrl:"https://www.golftown.com/en-CA/x-with-graphite-shafts-1.html" },
          { retailer:"GlobalGolf Canada", priceCad:1299.99,
            readDate:"2026-12-24", availability:"in_stock",
            productUrl:"https://www.globalgolf.ca/golf-clubs/1072106-x/" }] },
        { inScorecard:true }).length === 0],
    ["scorecard build mismatch names the gap on a club row with no stated build",
      (() => { const f = scorecardBuildFindings({
        category:"Drivers",
        notes:"Included: right hand; lofts 9 and 10.5; Regular " +
          "and Stiff. Not stated: shaft name, headcover, grip.",
        reads:[
          { retailer:"Golf Town", priceCad:359.90,
            readDate:"2026-12-30", availability:"in_stock",
            productUrl:"https://www.golftown.com/en-CA/clubs/drivers/cleveland/hibore-xl-driver-40151091.html" },
          { retailer:"Canadian Pro Shop Online", priceCad:549.99,
            readDate:"2026-12-30", availability:"in_stock",
            productUrl:"https://canadianproshoponline.com/products/cleveland-hibore-xl-driver" }] },
        { inScorecard:true });
        return f.filter(x => !x.gap).length === 0 &&
          f.filter(x => x.gap).length === 1 &&
          f[0].cls === "scorecard build mismatch"; })()],
    ["scorecard build mismatch stays out of non club rows and unfeatured products",
      scorecardBuildFindings({
        category:"Tech", notes:"",
        reads:[
          { retailer:"Canadian Pro Shop Online", priceCad:769.97,
            readDate:"2026-12-30", availability:"in_stock",
            productUrl:"https://canadianproshoponline.com/products/x" },
          { retailer:"Golf Town", priceCad:949.99,
            readDate:"2026-12-30", availability:"in_stock",
            productUrl:"https://www.golftown.com/en-CA/x.html" }] },
        { inScorecard:true }).length === 0 &&
      scorecardBuildFindings({
        category:"Iron Sets",
        notes:"Included: UST Mamiya Helium Nanocore 60 graphite " +
          "shaft in Senior flex, at GlobalGolf Canada.",
        reads:[
          { retailer:"Golf Town", priceCad:879.98,
            readDate:"2026-12-27", availability:"in_stock",
            productUrl:"https://www.golftown.com/en-CA/x-with-steel-shafts-1.html" },
          { retailer:"GlobalGolf Canada", priceCad:1299.99,
            readDate:"2026-12-24", availability:"in_stock",
            productUrl:"https://www.globalgolf.ca/golf-clubs/1072106-x/" }] },
        { inScorecard:false }).length === 0],
    ["womens facet count wrong faults a wrong chip count",
      womensFacetFindings({ expected:8, rowPresent:true, chipCount:7,
        filteredTotal:8, filteredSkus:["a"], markedBySku:{ a:"womens" } })
        .filter(x => x.cls === "womens facet count wrong").length === 1],
    ["womens facet count wrong faults a row with no marks",
      womensFacetFindings({ expected:0, rowPresent:true, chipCount:0,
        filteredTotal:null, filteredSkus:[], markedBySku:{} })
        .filter(x => x.cls === "womens facet count wrong").length === 1],
    ["womens facet count wrong faults a missing row",
      womensFacetFindings({ expected:8, rowPresent:false, chipCount:null,
        filteredTotal:null, filteredSkus:[], markedBySku:{} })
        .filter(x => x.cls === "womens facet count wrong").length === 1],
    ["womens facet count wrong faults an unmarked tile and a wrong grid total",
      womensFacetFindings({ expected:8, rowPresent:true, chipCount:8,
        filteredTotal:9, filteredSkus:["a", "b"],
        markedBySku:{ a:"womens", b:"" } })
        .filter(x => x.cls === "womens facet count wrong").length === 2],
    ["womens facet count wrong passes the clean states",
      womensFacetFindings({ expected:8, rowPresent:true, chipCount:8,
        filteredTotal:8, filteredSkus:["a"],
        markedBySku:{ a:"womens" } }).length === 0 &&
      womensFacetFindings({ expected:0, rowPresent:false, chipCount:null,
        filteredTotal:null, filteredSkus:[], markedBySku:{} }).length === 0],
    ["product photo off centre in frame faults uncentred css",
      photoCentreFindings(".product-photo img{display:block;" +
        "width:520px;max-width:100%;height:300px;" +
        "object-fit:contain;object-position:center;" +
        "padding:12px;background:#fff}")
        .filter(x => x.cls ===
          "product photo off centre in frame").length === 1 &&
      photoCentreFindings("")
        .filter(x => x.cls ===
          "product photo off centre in frame").length === 1 &&
      photoCentreFindings(".product-photo--tall img{" +
        "width:min(220px,62vw);height:230px;padding:6px}")
        .filter(x => x.cls ===
          "product photo off centre in frame").length === 1],
    ["signup tick missing faults a build without the tick",
      signupTickFindings(
        "function signupFormHtml(){ return '<form data-signup-form>'; }",
        ".signup-form{}")
        .filter(x => x.cls === "signup tick missing").length === 4],
    ["signup tick missing passes the shipped tick form",
      signupTickFindings(
        "h += '<span class=\"signup-tick\" data-signup-tick hidden>';" +
        "document.addEventListener(\"input\", function(e){ " +
        "tick.hidden = !SIGNUP_EMAIL_RE.test(v); });" +
        "btn.classList.add(\"signup-sent\");" +
        "form.setAttribute(\"data-signup-sent\", \"1\");",
        ".signup-tick{position:absolute;color:var(--green)}")
        .length === 0],
    ["shop sticky pin changes layout faults a collapsing bar",
      shopStickyPinFindings(
        ".shop-sticky{position:sticky;top:54px}" +
        ".shop-sticky.pinned{display:flex;flex-wrap:nowrap;" +
        "overflow-x:auto;overflow-y:hidden}")
        .filter(x => x.cls ===
          "shop sticky pin changes layout").length === 4 &&
      shopStickyPinFindings("")
        .filter(x => x.cls ===
          "shop sticky pin changes layout").length === 1],
    ["shop sticky pin changes layout passes a one form bar",
      shopStickyPinFindings(
        ".shop-sticky{position:sticky;top:54px;display:flex;" +
        "flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden}" +
        ".shop-sticky.pinned{display:flex;flex-wrap:nowrap;" +
        "overflow-x:auto;overflow-y:hidden}").length === 0 &&
      shopStickyPinFindings(
        ".shop-sticky{position:sticky;top:54px;display:flex;" +
        "flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden}")
        .length === 0],
    ["product photo off centre in frame passes centred css",
      photoCentreFindings(".product-photo img{display:block;" +
        "width:520px;margin-left:auto;margin-right:auto;" +
        "object-fit:contain}").length === 0 &&
      photoCentreFindings(".product-photo img{display:block;" +
        "margin:0 auto;object-fit:contain}").length === 0 &&
      photoCentreFindings(".product-photo img{display:block;" +
        "margin-inline:auto;object-fit:contain}").length === 0],
    ["not stated facts line wrong passes clean pages",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [{ text: "Not stated: grip, headcover",
          isLast: true, inFold: true, hasMoreFold: true }],
        expected: ["grip", "headcover"] }).length === 0 &&
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [{ text: "Not stated: grip",
          isLast: true, inFold: false, hasMoreFold: false }],
        expected: ["grip"] }).length === 0 &&
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [], expected: [] }).length === 0],
    ["not stated facts line wrong faults the fragment",
      notStatedFactsFindings({
        plains: ["grip not stated."], factsFoldInFacts: false,
        labelled: [], expected: ["grip"] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 2],
    ["not stated facts line wrong faults the count fold in facts",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: true,
        labelled: [], expected: ["grip"] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 2],
    ["not stated facts line wrong faults a missing line",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [], expected: ["grip"] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 1],
    ["not stated facts line wrong faults wrong fields",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [{ text: "Not stated: wrench",
          isLast: true, inFold: false, hasMoreFold: false }],
        expected: ["grip"] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 1],
    ["not stated facts line wrong faults a line outside the fold",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [{ text: "Not stated: grip",
          isLast: true, inFold: false, hasMoreFold: true }],
        expected: ["grip"] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 1],
    ["not stated facts line wrong faults a line not last",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [{ text: "Not stated: grip",
          isLast: false, inFold: false, hasMoreFold: false }],
        expected: ["grip"] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 1],
    ["not stated facts line wrong faults a line without record",
      notStatedFactsFindings({
        plains: [], factsFoldInFacts: false,
        labelled: [{ text: "Not stated: grip",
          isLast: true, inFold: false, hasMoreFold: false }],
        expected: [] })
        .filter(f => f.cls === "not stated facts line wrong")
        .length === 1],
    ["not stated open list faults the open list card anywhere",
      notStatedOpenListFindings({
        cards: ["grip; headcover; wrench"], lines: [] })
        .filter(f => f.cls === "not stated open list")
        .length === 1],
    ["not stated open list faults a visible line on a fold page",
      notStatedOpenListFindings({ cards: [], lines: [{
        text: "Not stated: grip, headcover", itemCount: 2,
        inClosedFold: false, pageHasFactsFold: true }] })
        .filter(f => f.cls === "not stated open list")
        .length === 1],
    ["not stated open list passes a visible line on a no fold page",
      notStatedOpenListFindings({ cards: [], lines: [{
        text: "Not stated: grip, headcover", itemCount: 2,
        inClosedFold: false, pageHasFactsFold: false }] })
        .length === 0],
    ["not stated open list passes a line inside a closed fold and a single item line",
      notStatedOpenListFindings({ cards: [], lines: [{
        text: "Not stated: grip, headcover", itemCount: 2,
        inClosedFold: true, pageHasFactsFold: true }, {
        text: "Not stated: grip", itemCount: 1,
        inClosedFold: false, pageHasFactsFold: true }] })
        .length === 0],
    ["notes fact lost faults five visible record facts",
      notesFactTopFourFindings({ visible: [
        "Loft: 10.5 degrees", "Shaft: graphite",
        "Flex: regular", "Grip: standard",
        "Length: 45.5 inches"] })
        .filter(f => f.cls === "notes fact lost")
        .length === 1],
    ["notes fact lost passes four record facts plus the labelled line",
      notesFactTopFourFindings({ visible: [
        "Loft: 10.5 degrees", "Shaft: graphite",
        "Flex: regular", "Grip: standard",
        "Not stated: headcover"] })
        .length === 0],
    ["raw product page self canonical with table and history passes",
      rawProductPageFindings("demo-driver",
        "<head><link rel=\"canonical\" href=\"" +
        "https://canadagolfpricewatch.ca/product/demo-driver/\">" +
        "</head><body><h2>Prices by store</h2><table></table>" +
        "<ul><li>Dec 29, 2026: $819.99</li></ul></body>", true)
        .length === 0],
    ["raw product page home canonical faults canonical class only",
      (() => { const f = rawProductPageFindings("demo-driver",
          "<head><link rel=\"canonical\" href=\"" +
          "https://canadagolfpricewatch.ca/\"></head><body>" +
          "<h2>Prices by store</h2><table></table>" +
          "<ul><li>Dec 29, 2026: $819.99</li></ul></body>", true);
        return f.length === 1 &&
          f[0].cls === "product page raw canonical not self"; })()],
    ["raw product page extensionless canonical faults canonical class only",
      (() => { const f = rawProductPageFindings("demo-driver",
          "<head><link rel=\"canonical\" href=\"" +
          "https://canadagolfpricewatch.ca/product/demo-driver\"></head><body>" +
          "<h2>Prices by store</h2><table></table>" +
          "<ul><li>Dec 29, 2026: $819.99</li></ul></body>", true);
        return f.length === 1 &&
          f[0].cls === "product page raw canonical not self"; })()],
    ["raw product page missing faults content class",
      (() => { const f = rawProductPageFindings("demo-driver",
          null, true);
        return f.length === 1 &&
          f[0].cls === "product page raw content missing"; })()],
    ["raw product page without table faults content class",
      (() => { const f = rawProductPageFindings("demo-driver",
          "<head><link rel=\"canonical\" href=\"" +
          "https://canadagolfpricewatch.ca/product/demo-driver/\">" +
          "</head><body><p>thin</p></body>", true);
        return f.length === 1 &&
          f[0].cls === "product page raw content missing"; })()],
    ["raw product page without history faults when record holds reads",
      (() => { const f = rawProductPageFindings("demo-driver",
          "<head><link rel=\"canonical\" href=\"" +
          "https://canadagolfpricewatch.ca/product/demo-driver/\">" +
          "</head><body><h2>Prices by store</h2><table></table>" +
          "</body>", true);
        return f.length === 1 &&
          f[0].cls === "product page raw content missing"; })()],
    ["raw product page without history passes when record holds none",
      rawProductPageFindings("demo-driver",
        "<head><link rel=\"canonical\" href=\"" +
        "https://canadagolfpricewatch.ca/product/demo-driver/\">" +
        "</head><body><h2>Prices by store</h2><table></table>" +
        "</body>", false)
        .length === 0]
  ];
  let failed = 0;
  cases.forEach(([name, ok]) => {
    console.log((ok ? "PASS " : "FAIL ") + name);
    if (!ok) failed++;
  });
  console.log(failed
    ? "rendered lint self-test: BLOCKED, " + failed + " of " +
      cases.length + " synthetic proofs failed"
    : "rendered lint self-test: clean, " + cases.length +
      " synthetic proofs passed");
  process.exit(failed ? 1 : 0);
}
if (args.includes("--self-test")) selfTest();

async function main() {
  const stat = fs.statSync(candArg);
  const htmlPath = path.resolve(stat.isDirectory() ? path.join(candArg, "index.html") : candArg);
  const baseDir = path.dirname(htmlPath);
  const html = fs.readFileSync(htmlPath, "utf8");
  const detailDir = path.join(baseDir, "assets", "detail");
  const detail = {};
  if (fs.existsSync(detailDir)) {
    for (const f of fs.readdirSync(detailDir)) {
      if (f.endsWith(".json")) detail[f.slice(0, -5)] =
        JSON.parse(fs.readFileSync(path.join(detailDir, f), "utf8"));
    }
  }
  const vc = new VirtualConsole();
  vc.on("jsdomError", () => {}); vc.on("error", () => {});
  const CT = { ".js":"application/javascript", ".css":"text/css", ".json":"application/json",
    ".svg":"image/svg+xml", ".png":"image/png" };
  const localOnly = requestInterceptor(req => {
    try {
      const u = new URL(req.url);
      if (u.hostname === "canadagolfpricewatch.ca") {
        const f = path.join(baseDir, decodeURIComponent(u.pathname).replace(/^\/+/, ""));
        if (f.startsWith(baseDir) && fs.existsSync(f) && fs.statSync(f).isFile())
          return new Response(fs.readFileSync(f),
            { headers: { "Content-Type": CT[path.extname(f).toLowerCase()] || "text/plain" } });
      }
    } catch (e) {}
    return new Response("", { headers: { "Content-Type": "text/plain" } });
  });
  const dom = new JSDOM(html, {
    url: "https://canadagolfpricewatch.ca/", runScripts: "dangerously",
    pretendToBeVisual: true, virtualConsole: vc,
    resources: { interceptors: [localOnly] },
    beforeParse(w) {
      w.fetch = input => {
        const raw = typeof input === "string" ? input : (input && input.url) || "";
        let rel = raw;
        try { rel = new URL(raw, "https://canadagolfpricewatch.ca/").pathname; } catch (e) {}
        rel = decodeURIComponent(rel).replace(/^\/+/, "");
        const f = path.join(baseDir, rel);
        const ok = f.startsWith(baseDir) && fs.existsSync(f) && fs.statSync(f).isFile();
        const body = ok ? fs.readFileSync(f, "utf8") : "";
        return Promise.resolve({ ok, status: ok ? 200 : 404,
          text: () => Promise.resolve(body),
          json: () => Promise.resolve(ok ? JSON.parse(body) : null) });
      };
    }
  });
  const w = dom.window, doc = w.document;
  for (let i = 0; i < 100 && !(w.PRODUCTS && w.PRODUCTS.length); i++)
    await new Promise(r => setTimeout(r, 50));
  if (!w.PRODUCTS || !w.PRODUCTS.length) {
    console.log("rendered lint: FAILED, candidate record did not load");
    process.exit(1);
  }
  const products = w.PRODUCTS;
  const bySku = {}; products.forEach(p => { bySku[p.skuId] = p; });
  const TODAY = todayArg || w.eval("TODAY_TORONTO");
  globalThis.__LINT_TODAY = TODAY;
  const todayN = dayNum(TODAY);
  /* Featured proof gate (Dec 18, 2026): the live verification
     window is the last 14 days, the same window the site's own
     gate applies, counted back from the candidate's today. */
  const FEATURED_LIVE_CUTOFF = (() => {
    const t = new Date(TODAY + "T00:00:00Z");
    t.setUTCDate(t.getUTCDate() - 14);
    return t.toISOString().slice(0, 10);
  })();
  /* Settle every product: full detail reads in, load state complete,
     so productHTML renders the settled page a shopper sees. */
  w.__LINT_DETAIL = detail;
  w.eval(`PRODUCTS.forEach(function(p){
    var d = window.__LINT_DETAIL[p.skuId];
    if(d && d.reads) p.reads = d.reads;
    DETAIL_LOAD_STATE[p.skuId] = "loaded";
  });`);
  const retailerNames = w.eval("RETAILERS.map(function(r){return r.name;})");
  const audienceMap = w.eval(
    "Object.fromEntries(PRODUCTS.map(function(p){return [p.skuId, relatedAudience(p)];}))");
  /* Terms checked dates explicit per retailer (Dec 12, 2026):
     a retailer with a terms record but no checked date of its
     own prints the Nov 30, 2026 terms pass date, marked
     "Terms refresh queued." in shopper visible copy, with no
     fresher date invented. That honest flag is a warning, not
     a publish blocking fault: one warning per retailer so the
     recheck queue, its count and examples read straight off
     the lint, and the class stays in CHECKED_CLASSES. The
     separate 45 day terms checked stale fault below remains
     the hard backstop if the refresh never lands. Only a
     failure to read the retailer terms record at all faults
     under this class. */
  try {
    const termsByRetailer = JSON.parse(w.eval(
      "JSON.stringify(RETAILERS.map(function(r){" +
      "var t = (typeof RETAILER_TERMS !== 'undefined') ? RETAILER_TERMS[r.retailerId] : null;" +
      "return {name:r.name, status:r.status, hasTerms:!!t," +
      "checked:t ? (t.checked || null) : null};}))"));
  globalThis.__GENERATION_MAP = w.eval(
    "Object.fromEntries(PRODUCTS.map(function(p){return [p.skuId, relatedGeneration(p)];}))");
    termsByRetailer.forEach(r => {
      if (r.hasTerms && !r.checked && r.status !== "Not tracked")
        warn("terms checked date defaulted", "retailer " + r.name,
          "terms record carries no checked date of its own, page prints " +
          "the Nov 30, 2026 terms pass date marked Terms refresh queued");
    });
  } catch (e) {
    fault("terms checked date defaulted", "retailers", e.message.slice(0, 120));
  }
  const appJs = fs.existsSync(path.join(baseDir, "assets", "app.js"))
    ? fs.readFileSync(path.join(baseDir, "assets", "app.js"), "utf8") : "";
  /* Photo health gate (Dec 14, 2026): state written by
     tools/photo-health.py before this lint, shipped beside this
     file in the publish zip. Featured is would-be Drops (the
     Drops rules with the dead photo exclusion removed, so a dead
     photo cannot hide its own featured fault) plus Scorecard. */
  {
    let photoState = null;
    for (const cand of [
        path.join(baseDir, "tools", "render-gate",
                  "photo-health-state.json"),
        path.join(__dirname, "photo-health-state.json")]) {
      try { photoState = JSON.parse(fs.readFileSync(cand, "utf8")); break; }
      catch (e) {}
    }
    const dropsDead = [...appJs.matchAll(
      /var DROPS_DEAD_PHOTO_SKUS = \{([\s\S]*?)\};/g)]
      .flatMap(m => [...m[1].matchAll(/"([^"]+)":1/g)].map(x => x[1]));
    globalThis.__DROPS_DEAD_SKUS = new Set(dropsDead);
    let featured = [];
    try {
      featured = JSON.parse(w.eval(`JSON.stringify(
        PRODUCTS.filter(function(p){
          return p.flagRetailer && isRealDate(p.flagReadDate) &&
            p.flagReadDate >= DROPS_FRESH_FROM &&
            p.savingCad > 0 && p.isDrop;
        }).map(function(p){ return p.skuId; })
        .concat(scorecardEntries().map(function(e){
          return e.product.skuId; })))`));
    } catch (e) {
      fault("photo url confirmed dead", "site",
        "featured surfaces unreadable: " + e.message.slice(0, 120));
    }
    photoHealthFindings(products, photoState, dropsDead, featured, TODAY)
      .forEach(f => (f.severity === "fault" ? fault : warn)(
        f.cls, f.sku, f.example));
  }
  /* Crown overlap gate (Dec 21, 2026): state written by
     tools/crown-overlap-probe.js before this lint, shipped
     beside this file in the publish zip, the photo health
     pattern. The probe measures crown boxes on the exact
     candidate in headless Chromium at 430px; this lint only
     judges the state. A missing state faults once here and
     the per page leg below stays silent; a state measured
     on a different app.js or app.css than the candidate
     carries faults the same way and is then distrusted, so
     its per page verdicts never stand. */
  {
    let crownState = null;
    for (const cand of [
        path.join(baseDir, "tools", "render-gate",
                  "crown-overlap-state.json"),
        path.join(__dirname, "crown-overlap-state.json")]) {
      try { crownState = JSON.parse(fs.readFileSync(cand, "utf8")); break; }
      catch (e) {}
    }
    if (!crownState || !crownState.pages) {
      fault("crown overlap at phone width", "site",
        "crown-overlap-state.json missing or unreadable, run " +
        "tools/crown-overlap-probe.js on the candidate before " +
        "the lint");
      crownState = null;
    } else {
      const crypto = require("crypto");
      const hashOf = f => {
        try { return crypto.createHash("sha256")
          .update(fs.readFileSync(f)).digest("hex"); }
        catch (e) { return ""; }
      };
      if (crownState.appJsSha256 !==
            hashOf(path.join(baseDir, "assets", "app.js")) ||
          crownState.appCssSha256 !==
            hashOf(path.join(baseDir, "assets", "app.css"))) {
        fault("crown overlap at phone width", "site",
          "crown overlap state was measured on a different " +
          "app.js or app.css than the candidate carries; " +
          "rerun tools/crown-overlap-probe.js on the candidate");
        crownState = null;
      }
    }
    globalThis.__CROWN_STATE = crownState;
  }
  /* Prerendered product pages (Dec 29, 2026): the raw static
     page for every product in the record must stand in the
     candidate at product/<sku>/index.html with a self canonical
     and its price content in raw HTML. The checks read the raw
     files only; the rendered DOM above never sees them. */
  {
    products.forEach(p => {
      const f = path.join(baseDir, "product", p.skuId, "index.html");
      let raw = null;
      try { raw = fs.readFileSync(f, "utf8"); } catch (e) {}
      const hasHistory = !!(detail[p.skuId] && detail[p.skuId].reads &&
        detail[p.skuId].reads.length);
      rawProductPageFindings(p.skuId, raw, hasHistory)
        .forEach(x => fault(x.cls, "product/" + p.skuId, x.example));
    });
  }
  /* Disclosure vs record: an affiliate claim needs a tracked link. */
  const trackedLink = /partnerize|awin1|impact\.com|rakuten|cj\.com|avantlink|flexoffers|skimresources|viglink/i
    .test(html + appJs);
  if (/affiliate links/i.test(html) && !trackedLink)
    fault("disclosure claim without tracked link", "site footer",
      "footer claims affiliate links, no tracked link in candidate");
  if (!/href="\/assets\/app\.css\?v=[0-9a-f]{10}"/.test(html) ||
      !/src="\/assets\/app\.js\?v=[0-9a-f]{10}"/.test(html))
    fault("asset cache version missing", "site",
      "app.js or app.css reference carries no content hash version");
  if (/never sell the ranking/i.test(html) === false)
    fault("positioning line missing", "site", "never sell the ranking absent");
  if (!/featured-row \.buy-pill/.test(appJs))
    fault("whole page sticky anchor dead", "site",
      "bindStickyBuy anchors no crown row Buy");
  if (!/href="\/shop\/"/.test(html) || !/mailto:hancventures@gmail.com/.test(html))
    fault("whole page footer nav missing", "site", "footer nav or contact absent");
  {
    let routeAudit = { rows: [], invalid: null, retailer: null, badRetailer: null };
    try { routeAudit = JSON.parse(w.eval(`JSON.stringify((function(){
      var rows = CATEGORY_ORDER.map(function(c){
        var href = pathForCategory(c);
        var parsed = routeFromHref(href);
        var query = routeFromHref("/shop?category=" + encodeURIComponent(c));
        return { category:c, href:href,
          parsed:parsed && parsed.category,
          query:query && query.category,
          count:PRODUCTS.filter(function(p){ return p.category === c; }).length };
      });
      return { rows:rows,
        invalid:routeFromHref("/shop/not-a-category"),
        retailer:routeFromHref("/shop?retailer=Golf%20Town"),
        badRetailer:routeFromHref("/shop?retailer=Nope") };
    })())`)); } catch (e) {
      fault("category deep link route wrong", "shop", e.message.slice(0, 120));
    }
    routeAudit.rows.forEach(r => {
      const want = "/shop/" + r.category.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + "/";
      if (r.href !== want || r.parsed !== r.category ||
          r.query !== r.category || !r.count)
        fault("category deep link route wrong", r.category,
          JSON.stringify(r) + " want " + want);
    });
    if (!routeAudit.invalid || routeAudit.invalid.category ||
        !routeAudit.retailer || routeAudit.retailer.retailer !== "Golf Town" ||
        !routeAudit.badRetailer || routeAudit.badRetailer.retailer)
      fault("category deep link route wrong", "shop",
        JSON.stringify(routeAudit));
    const syncTokens = ["syncShopUrl()", "pathForCategory(p.category)",
      "shopContextPath()", "pathForShop(null, r.name)"];
    const missingSync = syncTokens.filter(tok => !appJs.includes(tok));
    if (missingSync.length)
      fault("category address sync missing", "site js",
        "missing " + missingSync.join(", "));
    const smPath = path.join(baseDir, "sitemap.xml");
    if (fs.existsSync(smPath)) {
      const sm = fs.readFileSync(smPath, "utf8");
      routeAudit.rows.forEach(r => {
        if (!sm.includes("https://canadagolfpricewatch.ca" + r.href + "<"))
          fault("category deep link route wrong", "sitemap.xml",
            "missing " + r.href);
      });
    }
  }
  if (!fs.existsSync(path.join(baseDir, "og-image.png")) ||
      !fs.existsSync(path.join(baseDir, "robots.txt")))
    fault("whole page share image missing", "site",
      "og-image.png or robots.txt absent from candidate");
  /* Photo and price share the first phone screen (Dec 11, 2026):
     measurable form is the phone product photo height in the
     candidate CSS. A base or phone media height over 180px pushes
     the price box out of common phone viewports. */
  {
    const cssPath = path.join(baseDir, "assets", "app.css");
    const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
    const heights = [...css.matchAll(/\.product-photo\s+img\s*\{[^}]*?height\s*:\s*(\d+)px/g)]
      .map(m => Number(m[1]));
    const phoneHeights = heights.filter(h => h <= 180);
    if (!heights.length || !phoneHeights.length)
      fault("photo price first screen", "site css",
        "product photo heights " + (heights.join(",") || "none") +
        ", no phone height at or under 180px");
  }
  /* Single store price size and crown stack forms (Dec 18,
     2026): measurable CSS forms. The phone store table must
     not shrink its price cells under the base cell size: any
     store-ruled price cell rule declaring a font-size under
     15px faults. And the crown-crowded stack must exist: a
     crown-crowded rule setting the verdict grid to one
     column, or the crowded crown has no stacked form to
     render. */
  {
    const cssPath = path.join(baseDir, "assets", "app.css");
    const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
    const shrunk = [];
    for (const m of css.matchAll(/([^{}]*\.store-ruled[^{}]*)\{([^}]*)\}/g)) {
      if (!/\.cell-(low|price|saves)\b/.test(m[1])) continue;
      const fs2 = /font-size:\s*([0-9.]+)px/.exec(m[2]);
      if (fs2 && Number(fs2[1]) < 15)
        shrunk.push(m[1].trim().slice(0, 60) + " at " + fs2[1] + "px");
    }
    if (shrunk.length)
      fault("single store price undersized", "site css",
        "phone store table price cells under the 15px base size: " +
        shrunk.join("; "));
    let stacked = false;
    for (const m of css.matchAll(/([^{}]*\.crown-crowded[^{}]*)\{([^}]*)\}/g)) {
      if (/grid-template-columns:\s*minmax\(0,\s*1fr\)/.test(m[2]))
        stacked = true;
    }
    if (!stacked)
      fault("crown crowd unstacked", "site css",
        "no crown-crowded rule stacks the verdict grid to one column");
  }
  /* Product photo centred in its frame (Dec 18, 2026, photo
     centre pass): measurable CSS form, held by the pure
     photoCentreFindings so the self test pins it both ways. */
  {
    const cssPath = path.join(baseDir, "assets", "app.css");
    const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
    photoCentreFindings(css).forEach(f =>
      fault(f.cls, "site css", f.example));
  }
  /* Signup tick (Dec 18, 2026): measurable shipped code form,
     held by the pure signupTickFindings so the self test pins
     it both ways. */
  {
    const jsPath = path.join(baseDir, "assets", "app.js");
    const cssPath2 = path.join(baseDir, "assets", "app.css");
    const js = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, "utf8") : "";
    const css2 = fs.existsSync(cssPath2) ? fs.readFileSync(cssPath2, "utf8") : "";
    signupTickFindings(js, css2).forEach(f =>
      fault(f.cls, "site code", f.example));
  }
  /* Shop sticky pin (Dec 18, 2026, scroll pop pass):
     measurable CSS form, held by the pure
     shopStickyPinFindings so the self test pins it both
     ways. */
  {
    const cssPath = path.join(baseDir, "assets", "app.css");
    const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
    shopStickyPinFindings(css).forEach(f =>
      fault(f.cls, "site css", f.example));
  }

  /* Builder CSS forms verified once at site level and reused
     on every product page below. */
  let relatedCssSpansOdd = false;
  let storeLabelsHiddenForm = false;
  /* Buy button never clipped, no horizontal overflow (Dec 11,
     2026): measurable CSS form. The buy pill wraps inside its
     cell, the buy cell spans the phone row, and the ruled table
     clips overflow with min-width 0 rows. */
  {
    const cssPath = path.join(baseDir, "assets", "app.css");
    const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
    if (!/\.buy-pill\{[^}]*max-width:\s*100%/.test(css) ||
        !/\.buy-pill\{[^}]*white-space:\s*nowrap/.test(css) ||
        !/\.r-cell\.buy-cell\{[^}]*grid-column:\s*1\/-1/.test(css))
      fault("buy button clipped", "site css",
        "buy pill must be one line at max-width 100% in a full width phone cell");
    /* Buy pill never word stacked (Quantum, Dec 11, 2026): no
       overflow-wrap anywhere, one line label, full width narrow cell. */
    if (/\.buy-pill\{[^}]*overflow-wrap:\s*anywhere/.test(css) ||
        !/\.buy-pill\{[^}]*white-space:\s*nowrap/.test(css))
      fault("buy button word stacked", "site css",
        "buy pill must be one line nowrap with no anywhere wrap");
    /* Photo fills frame (Quantum, cover form Dec 12, 2026):
       the approved crop fill, object-fit cover in a tight frame,
       passes; contain in a tight frame passes; only large
       padding around the image or no cover or contain sizing
       faults. See photoFrameFaultReason. */
    if (!/\.product-photo:not\(\.product-photo--tall\) img\{[^}]*width:\s*100%[^}]*height:\s*196px/.test(css) ||
        !appJs.includes("isProductPhotoFrame") ||
        !appJs.includes("cornerIdx"))
      fault("product photo fill", "site css",
        "phone product photo must fill panel at 196px with measured subject zoom");
    if (!/\.price-box \.big\.headline-figure\{[^}]*font-size:\s*38px/.test(css) ||
        !/\.tile \.price-pair \.headline-figure/.test(css))
      fault("headline listed delivered clarity", "site css",
        "listed and delivered figures need one equal size form");
    const photoFrameReason = photoFrameFaultReason(css);
    if (photoFrameReason)
      fault("photo frame mostly empty", "site css", photoFrameReason);
    /* Photo edge clip (Dec 12, 2026): cover on any product
       photo surface clips the edges; contain plus padding is
       the only passing form. See photoEdgeClipFaults. */
    photoEdgeClipFaults(css).forEach(reason =>
      fault("photo edge clip", "site css", reason));
    if (!/\.ruled\{[^}]*overflow:\s*hidden/.test(css) ||
        !/\.r-row\{[^}]*min-width:\s*0/.test(css) ||
        /width:\s*1[0-9]{2}vw/.test(css))
      fault("horizontal overflow", "site css",
        "ruled table must clip overflow, rows min-width 0, no over 100vw widths");
    /* Visual additions site form (Dec 12, 2026): sticky bar
       phone only with safe area and page bottom padding, chip
       and sparkline rules present, and the bar behaviour wired
       to hide at the footer and signup forms on phone widths
       only, with route teardown removing its body class. */
    stickyBarCssFaults(css).forEach(reason =>
      fault("sticky bar overlap safe area", "site css", reason));
    savingsChipCssFaults(css).forEach(reason =>
      fault("savings percent chip arithmetic", "site css", reason));
    sparklineCssFaults(css).forEach(reason =>
      fault("sparkline data exact", "site css", reason));
    relatedCssSpansOdd = relatedOrphanCssSpansOdd(css);
    if (relatedCssSpansOdd)
      fault("related orphan full width", "site css",
        "odd related tile spans full phone width");
    navPhoneCssFaults(css).forEach(reason =>
      fault("nav wraps phone", "site css", reason));
    backTopCssFaults(css).forEach(reason =>
      fault("back top sticky overlap", "site css", reason));
    const storeLabelFaults = storeLabelCssFaults(css);
    storeLabelsHiddenForm = storeLabelFaults.length === 0;
    storeLabelFaults.forEach(reason =>
      fault("store row labels repeated", "site css", reason));
    navAffordanceFaults(css, appJs, html).forEach(reason =>
      fault("nav clipped no affordance", "site", reason));
    scorecardDateCircleCssFaults(css).forEach(reason =>
      fault("scorecard date circle overlap", "site css", reason));
    scorecardRowHeightCssFaults(css).forEach(reason =>
      fault("scorecard row height budget", "site css", reason));
    scorecardTapCueCssFaults(css).forEach(reason =>
      fault("scorecard tap cue missing", "site css", reason));
    homeCardHeightCssFaults(css).forEach(reason =>
      fault("home card height", "site css", reason));
    dropsPremiumCssFaults(css).forEach(reason =>
      fault("drops premium density cheap tells", "site css", reason));
    joinActionCssFaults(css).forEach(reason =>
      fault("join action missing or broken", "site css", reason));
    scorecardPinkCssFaults(css).forEach(reason =>
      fault("scorecard pink hue", "site css", reason));
    /* Deferred chrome site form Dec 14, 2026. */
    if (!/--brass-text:#8A6D2F/.test(css) ||
        /color:var\(--brass\)/.test(css) ||
        contrastRatio("#8A6D2F", "#FAF7EE") < 4.5)
      fault("brass small text contrast", "site css",
        "small brass text must use #8A6D2F at 4.5 to 1 or better");
    if (!/<body>\s*<a class="skip-link" href="#app">/.test(html))
      fault("skip link missing", "site",
        "skip link is not first in body");
    if (!/nav\.main a\{[^}]*min-height:48px/.test(css) ||
        !/\.slim nav a\{[^}]*min-height:48px/.test(css) ||
        /nav\.main a\{[^}]*min-height:36px/.test(css) ||
        !/\.fold>summary\{[^}]*min-height:48px/.test(css))
      fault("nav tap target under 44", "site css",
        "nav and fold targets must stand 48px");
    const stickyJsTokens = ["data-sticky-buy", "sticky-buy-visible",
      "footer.site", "form[data-signup-form]",
      'matchMedia("(max-width: 767px)")', "teardownStickyBuy"];
    const missingStickyJs = stickyJsTokens.filter(t => !appJs.includes(t));
    if (missingStickyJs.length)
      fault("sticky bar overlap safe area", "site js",
        "sticky bar behaviour missing " + missingStickyJs.join(", "));
    /* Unguarded matchMedia (Dec 12, 2026 visual gate): see
       stickyMatchMediaUnguarded. The early return guard the
       builder landed clears this; a bare call still faults. */
    if (stickyMatchMediaUnguarded(appJs))
      fault("sticky bar overlap safe area", "site js",
        "bindStickyBuy calls window.matchMedia unguarded, " +
        "route throws where matchMedia is absent and the " +
        "detail load is marked failed");
  }
  const titleSeen = {};
  products.forEach(p => {
    const t = (p.category + "|" + (p.subcategory||"") + "|" + p.brand + " " + p.model).toLowerCase();
    if (titleSeen[t]) fault("duplicate product title", p.skuId, "same as " + titleSeen[t]);
    else titleSeen[t] = p.skuId;
  });
  const urlSeen = {};
  products.forEach(p => (p.reads || []).forEach(r => {
    if (!r.productUrl || !/^https?:/.test(r.productUrl)) return;
    if (urlSeen[r.productUrl] && urlSeen[r.productUrl] !== p.skuId)
      warn("product url shared across products", p.skuId,
        "shared with " + urlSeen[r.productUrl]);
    else urlSeen[r.productUrl] = p.skuId;
  }));
  const sitemapPath = path.join(baseDir, "sitemap.xml");
  if (fs.existsSync(sitemapPath)) {
    const sm = fs.readFileSync(sitemapPath, "utf8");
    const urls = (sm.match(/<url>/g) || []).length;
    const productUrls = (sm.match(/\/product\//g) || []).length;
    if (productUrls !== products.length)
      fault("sitemap count disagree", "sitemap.xml",
        productUrls + " product urls vs " + products.length + " products, " + urls + " total");
    const future = [...sm.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)]
      .filter(m => dayNum(m[1]) > todayN);
    if (future.length)
      fault("sitemap future lastmod", "sitemap.xml", future.length + " entries");
  }
  const holder = doc.createElement("div");
  function render(htmlStr) { holder.innerHTML = htmlStr; return holder; }
  const textOf = el => {
    if (!el) return "";
    const parts = [];
    const walk = n => { if (n.nodeType === 3) parts.push(n.textContent);
      else Array.from(n.childNodes || []).forEach(walk); };
    walk(el);
    return norm(parts.join(" "));
  };
  /* Shopper visible form: closed fold bodies removed with
     summaries kept, hidden elements removed, the same form
     the ZXi5 visible copy checks below use. */
  function visibleClone(root) {
    const clone = root.cloneNode(true);
    clone.querySelectorAll("details:not([open])").forEach(d => {
      Array.from(d.children).forEach(ch => {
        if (ch.tagName !== "SUMMARY") ch.remove();
      });
    });
    clone.querySelectorAll("[hidden], script, style")
      .forEach(e => e.remove());
    return clone;
  }
  /* Process wording shopper visible (Dec 12, 2026): queue
     language in visible text or in an accessible label, alt
     or title a shopper or screen reader meets. One fault per
     visible occurrence. Folded detail is not shopper visible
     and does not fault here; the summary line does. */
  function checkProcessWording(page, root) {
    const vis = visibleClone(root);
    const walk = n => {
      if (n.nodeType === 3) {
        const host = n.parentElement &&
          n.parentElement.closest("p, li, td, summary, h2, h3");
        const context = norm(host ? host.textContent : n.textContent);
        processWordingMatches(n.textContent).forEach(m =>
          fault("process wording shopper visible", page,
            m + " in: " + context.slice(0, 110)));
      } else Array.from(n.childNodes || []).forEach(walk);
    };
    walk(vis);
    vis.querySelectorAll("[aria-label], [alt], [title]").forEach(el => {
      ["aria-label", "alt", "title"].forEach(attr => {
        const v = el.getAttribute(attr);
        if (v) processWordingMatches(v).forEach(m =>
          fault("process wording shopper visible", page,
            m + " in " + attr + ": " + norm(v).slice(0, 90)));
      });
    });
  }

  /* ---------- section pages ---------- */
  const sections = [
    ["home", "homeHTML()"], ["shop", "shopHTML()"], ["drops", "dropsHTML()"],
    ["just-landed", "justLandedHTML()"], ["gifts", "giftsHTML()"],
    ["prior", "priorHTML()"], ["retailers", "retailersHTML()"],
    ["alerts", "alertsHTML()"], ["golf-show", "golfShowHTML()"]
  ];
  let sectionPages = 0;
  const dropsCount = w.eval("DROPS.length");
  for (const [name, expr] of sections) {
    let h;
    try { h = w.eval(expr); } catch (e) {
      fault("section render error", name, e.message.slice(0, 120)); continue;
    }
    sectionPages++;
    const root = render(h);
    const text = textOf(root);
    checkCopy(name, root);
    checkProcessWording(name, root);
    if (root.querySelector(".sticky-buy, [data-sticky-buy]"))
      fault("sticky bar overlap safe area", name,
        "sticky Buy bar rendered on a section page");
    if (root.querySelector(".saves-pct"))
      fault("savings percent chip arithmetic", name,
        "percent chip rendered on a section page");
    if (root.querySelector(".ph-spark"))
      fault("sparkline data exact", name,
        "sparkline rendered on a section page");
    /* zero count chips */
    root.querySelectorAll("button, .chip, a").forEach(el => {
      if (/·\s*0\b/.test(el.textContent) && el.textContent.trim().length < 60)
        fault("zero count chip", name, norm(el.textContent).slice(0, 60));
    });
    /* counts that disagree */
    let m;
    if ((m = /([\d,]+) products tracked/.exec(text)) &&
        Number(m[1].replace(/,/g, "")) !== products.length)
      fault("count disagree", name, m[0] + " vs record " + products.length);
    if ((m = /Showing \d+ to \d+ of ([\d,]+)/.exec(text)) && name === "shop" &&
        Number(m[1].replace(/,/g, "")) !== products.length)
      fault("count disagree", name, m[0] + " vs record " + products.length);
    if ((m = /SEE ALL ([\d,]+) DROPS/i.exec(text)) &&
        Number(m[1].replace(/,/g, "")) !== dropsCount)
      fault("count disagree", name, m[0] + " vs drops " + dropsCount);
    if (name === "drops" && (m = /([\d,]+) drops/i.exec(text)) &&
        Number(m[1].replace(/,/g, "")) !== dropsCount)
      fault("count disagree", name, m[0] + " vs drops " + dropsCount);
    if (name === "home") {
      /* Coverage counts exact (Dec 12, 2026): drops flagged,
         products at tracked Canadian storefronts, every price
         dated, recomputed from the record. */
      const tracked = w.eval(
        "RETAILERS.filter(function(r){" +
        "return r.status.indexOf('Tracked') === 0;}).length");
      const coverage = dropsCount + " drops flagged. " +
        products.length.toLocaleString("en-CA") + " products at " +
        tracked + " Canadian storefronts, every price dated.";
      if (!text.includes(coverage))
        fault("count disagree", name,
          "coverage line is not " + JSON.stringify(coverage));
      /* Scorecard verdict first ledger: basis stated once,
         store reads lowest first, verdict in the row head, tied
         reads labelled, View record cue, spread and delta
         arithmetic recomputed from the record. */
      const scSection = root.querySelector("#scorecard");
      const sectionLine = norm((root.querySelector(
        "#scorecard .sc-sub") || {}).textContent);
      const headLabels = Array.from(root.querySelectorAll(
        ".scorecard .r-head span")).map(e => e.textContent);
      const basisLabels = Array.from(root.querySelectorAll(
        ".scorecard .sc-verdict-basis")).map(e => e.textContent);
      savesBasisLabelFaults(sectionLine, basisLabels, headLabels)
        .forEach(reason =>
          fault("saves basis unlabelled", name, reason));
      const scRows = Array.from(root.querySelectorAll(
        ".scorecard .r-row"));
      if (!scRows.length)
        fault("saves basis unlabelled", name,
          "Scorecard renders no rows");
      const scData = scRows.map(row => {
        const href = row.getAttribute("href") || "";
        const sku = decodeURIComponent(
          (href.match(/\/product\/([^/?#]+)/) || [])[1] || "");
        const p = bySku[sku];
        let lowStore = "", lowPrice = null;
        if (p) {
          const byRetailer = {};
          (p.reads || []).forEach(r => {
            if (r.priceCad == null) return;
            const cur = byRetailer[r.retailer];
            if (!cur || r.readDate >= cur.readDate)
              byRetailer[r.retailer] = r;
          });
          const sorted = Object.keys(byRetailer)
            .filter(n => !soldOutRecordOos(p, n, byRetailer[n]))
            .map(n => ({ name:n, read:byRetailer[n] }))
            .sort((a, b) => a.read.priceCad - b.read.priceCad ||
              a.name.localeCompare(b.name));
          if (sorted.length) {
            lowStore = sorted[0].name;
            lowPrice = sorted[0].read.priceCad;
          }
        }
        let readEls = Array.from(row.querySelectorAll(".sc-read"));
        if (!readEls.length)
          readEls = Array.from(row.querySelectorAll(
            ".r-cell:not(.sc-saves)"))
            .filter(el => el.querySelector(".cell-low, .cell-price"));
        const reads = readEls.map(el => {
          const priceEl = el.querySelector(".cell-low, .cell-price");
          return {
            price: figures(priceEl ? priceEl.textContent : "")[0],
            tag: norm((el.querySelector(".sc-tag") || {}).textContent),
            deltaText: norm((el.querySelector(".sc-delta") ||
              {}).textContent),
            circled: !!el.querySelector(".pencil-wrap")
          };
        });
        const savesText = norm((row.querySelector(
          ".sc-verdict .cell-saves") || {}).textContent);
        return {
          sku, category: p ? p.category : "",
          title: norm((row.querySelector(".pname") ||
            {}).textContent),
          ariaLabel: row.getAttribute("aria-label") || "",
          viewText: norm((row.querySelector(".sc-view") ||
            {}).textContent),
          verdictText: norm((row.querySelector(
            ".sc-verdict-main") || {}).textContent),
          basisText: norm((row.querySelector(
            ".sc-verdict-basis") || {}).textContent),
          savesText, lowStore,
          lowPriceText: lowPrice == null ? "" : moneyLint(lowPrice),
          lowDateText: norm((row.querySelector(".sc-read-date") ||
            {}).textContent),
          reads
        };
      });
      scorecardLowestFirstFaults(scData).forEach(reason =>
        fault("scorecard lowest not first", name, reason));
      scorecardVerdictFaults(
        scSection ? scSection.textContent : "", scData)
        .forEach(reason => fault(
          "scorecard verdict missing or basis repeated",
          name, reason));
      scorecardTiedFaults(scData).forEach(reason =>
        fault("scorecard essentially tied unlabelled", name, reason));
      scorecardTapCueFaults(scData).forEach(reason =>
        fault("scorecard tap cue missing", name, reason));
      scorecardLuxuryFirstFaults(scData).forEach(reason =>
        fault("scorecard luxury first", name, reason));
      scRows.forEach((row, idx) => {
        if (!row.querySelector(".sc-thumb img"))
          fault("scorecard date circle overlap", name,
            "Scorecard row " + (idx + 1) + " carries no thumb");
        row.querySelectorAll(".sc-price-wrap").forEach(wrapEl => {
          const date = wrapEl.querySelector(".sc-read-date");
          if (!date || !/^read [A-Z][a-z]{2} \d{1,2}$/
                .test(norm(date.textContent)))
            fault("scorecard date circle overlap", name,
              "Scorecard row " + (idx + 1) + " price cell carries " +
              "no read date beside its price");
          else if (date.closest(".pencil-wrap"))
            fault("scorecard date circle overlap", name,
              "Scorecard row " + (idx + 1) + " read date stands " +
              "inside the pencil circle");
        });
        const href = row.getAttribute("href") || "";
        const sku = decodeURIComponent(
          (href.match(/\/product\/([^/?#]+)/) || [])[1] || "");
        const p = bySku[sku];
        if (p) {
          const byRetailer = {};
          (p.reads || []).forEach(r => {
            if (r.priceCad == null) return;
            const cur = byRetailer[r.retailer];
            if (!cur || r.readDate >= cur.readDate)
              byRetailer[r.retailer] = r;
          });
          const sorted = Object.keys(byRetailer)
            .filter(n => !soldOutRecordOos(p, n, byRetailer[n]))
            .map(n => ({ name:n, read:byRetailer[n] }))
            .sort((a, b) => a.read.priceCad - b.read.priceCad ||
              a.name.localeCompare(b.name));
          const prices = sorted.map(x => x.read.priceCad);
          const spread = Math.round(
            (Math.max(...prices) - Math.min(...prices)) * 100) / 100;
          const savesText = norm((row.querySelector(
            ".sc-verdict .cell-saves") || {}).textContent);
          if (savesText !== moneyLint(Math.round(spread))
                .replace(/\.00$/, ""))
            fault("scorecard spread arithmetic", name,
              sku + " saves " + savesText + " is not highest " +
              "minus lowest " + spread);
          const rendered = scData[idx] ? scData[idx].reads : [];
          sorted.forEach((x, k) => {
            const got = rendered[k] || {};
            if (got.price == null ||
                cents(got.price) !== cents(x.read.priceCad))
              fault("scorecard spread arithmetic", name,
                sku + " read " + (k + 1) + " rendered price " +
                got.price + " is not the record read " +
                x.read.priceCad + " at " + x.name);
            if (k > 0) {
              const delta = Math.round(
                (x.read.priceCad - prices[0]) * 100) / 100;
              if (got.deltaText !== "+" + moneyLint(delta))
                fault("scorecard spread arithmetic", name,
                  sku + " read " + (k + 1) + " delta " +
                  JSON.stringify(got.deltaText) + " is not exact " +
                  "+" + moneyLint(delta) + " from the lowest read");
            }
          });
        }
      });
      /* Home Flagged ordinary ranking and compact grid form. */
      let dropsRecord = [];
      try {
        dropsRecord = JSON.parse(w.eval(
          "JSON.stringify(DROPS.map(function(p){return {" +
          "skuId:p.skuId,brand:p.brand,model:p.model," +
          "headlinePriceCad:p.headlinePriceCad," +
          "savingCad:p.savingCad,highPriceCad:p.highPriceCad};}))"));
      } catch (e) { dropsRecord = []; }
      const flagTiles = Array.from(root.querySelectorAll(
        "#flagged-results article.tile[data-tile-sku]"));
      const renderedFlagged = flagTiles.map(t =>
        dropsRecord.find(p =>
          p.skuId === t.getAttribute("data-tile-sku")) ||
        { skuId: t.getAttribute("data-tile-sku") });
      flaggedLuxuryFirstFaults(renderedFlagged, dropsRecord)
        .forEach(reason =>
          fault("flagged luxury first", name, reason));
      const flagGrid = root.querySelector("#flagged-results > div");
      if (!flagGrid || !flagGrid.classList.contains("flagged-grid"))
        fault("home card height", name,
          "home Flagged grid carries no flagged-grid compact form");
      const wantTiles = Math.min(6, dropsRecord.length);
      if (flagTiles.length !== wantTiles)
        fault("home card height", name,
          "home Flagged renders " + flagTiles.length +
          " cards, expected " + wantTiles);
    }
    if (name === "home") {
      /* Local rules v3 rendered checks. */
      const lr = root.querySelector(".local-rules");
      if (!lr) {
        fault("join action missing or broken", name,
          "Local rules section missing");
      } else {
        const visText = textOf(visibleClone(lr));
        const countOf = re => (visText.match(re) || []).length;
        if (countOf(/never sell the ranking/gi) !== 1)
          fault("trust copy repeat", name,
            "never sell the ranking said " +
            countOf(/never sell the ranking/gi) +
            " times in Local rules, expected once");
        if (countOf(/Friday/g) > 2)
          fault("trust copy repeat", name,
            "Friday said " + countOf(/Friday/g) +
            " times in Local rules and panel, expected at most twice");
        if (countOf(/join by email/gi) !== 1)
          fault("trust copy repeat", name,
            "Join by email said " + countOf(/join by email/gi) +
            " times visibly, expected once");
        if (/biggest saving first/i.test(visText) ||
            /binding on the house|commission blind/i.test(visText))
          fault("trust copy repeat", name,
            "retired trust wording stands in Local rules");
        const summary = lr.querySelector(".lr-action .fold>summary");
        const form = lr.querySelector(
          ".lr-action form[data-signup-form]");
        if (!summary || !/join by email/i.test(summary.textContent))
          fault("join action missing or broken", name,
            "Join by email action missing");
        if (!form ||
            form.getAttribute("data-subject") !== "Friday Price Report signup" ||
            !form.querySelector('input[type="email"]') ||
            !form.querySelector('button[type="submit"]'))
          fault("join action missing or broken", name,
            "Join by email does not open the real Friday signup form");
        const fold = lr.querySelector(".lr-action details.fold");
        if (!fold || fold.hasAttribute("open"))
          fault("join action missing or broken", name,
            "signup fold is not closed behind Join by email");
      }
    }
    /* tiles on section pages: price vs page headline */
    root.querySelectorAll("article.tile[data-tile-sku]").forEach(t => {
      const sku = t.getAttribute("data-tile-sku");
      const p = bySku[sku];
      if (!p) { fault("tile unknown product", name, sku); return; }
      checkTile(name + " tile " + sku, t, p);
    });
    if (name === "drops") {
      /* Drops v7 rendered checks (Dec 13, 2026). Counts are
         recomputed here from the DROPS record, never read back
         from the page's own facet code. */
      let dropsRec = [];
      try {
        dropsRec = JSON.parse(w.eval(
          "JSON.stringify(DROPS.map(function(p){return {" +
          "skuId:p.skuId,brand:p.brand,brandFacet:brandFacetName(p.brand)," +
          "model:p.model,category:p.category," +
          "headlinePriceCad:p.headlinePriceCad," +
          "headlineListedPriceCad:p.headlineListedPriceCad," +
          "savingCad:p.savingCad,highPriceCad:p.highPriceCad,isDrop:p.isDrop};}))"));
      } catch (e) { dropsRec = []; }
      const savingBand = p => {
        const pct = p.savingCad > 0 && p.highPriceCad > 0
          ? p.savingCad / p.highPriceCad : 0;
        if (pct < 0.10) return "under-10";
        if (pct < 0.20) return "10-19";
        if (pct < 0.30) return "20-29";
        if (pct < 0.40) return "30-39";
        return "40-plus";
      };
      const priceBand = p => {
        if (p.headlineListedPriceCad == null) return null;
        const c = Math.round(p.headlineListedPriceCad * 100);
        if (c < 10000) return "under-100";
        if (c < 25000) return "100-249";
        if (c < 50000) return "250-499";
        if (c < 100000) return "500-999";
        return "1000-plus";
      };
      const facetVal = (p, f) => f === "category" ? p.category
        : f === "brand" ? p.brandFacet
        : f === "price" ? priceBand(p) : savingBand(p);
      const checkDropsRender = (label, rootEl, sel) => {
        const tiles = Array.from(rootEl.querySelectorAll(
          "#drops-results article.tile[data-tile-sku]"));
        tiles.forEach(t => {
          const rec = dropsRec.find(p =>
            p.skuId === t.getAttribute("data-tile-sku"));
          const saves = t.querySelector(".saves");
          if (!rec || !(rec.savingCad > 0) || !rec.isDrop ||
              !saves || !/Saves \$/.test(saves.textContent))
            fault("drops listed without saving", label,
              t.getAttribute("data-tile-sku") +
              " lists with no displayed saving");
        });
        const expectedCounts = {};
        ["category", "saving", "price", "brand"].forEach(f => {
          expectedCounts[f] = {};
          dropsRec.forEach(p => {
            const inside = ["category", "saving", "price", "brand"]
              .every(g => g === f || sel[g] === "All" ||
                facetVal(p, g) === sel[g]);
            if (!inside) return;
            const v = facetVal(p, f);
            if (v != null)
              expectedCounts[f][v] = (expectedCounts[f][v] || 0) + 1;
          });
        });
        rootEl.querySelectorAll("[data-drops-facet]").forEach(btn => {
          const f = btn.getAttribute("data-drops-facet");
          const v = btn.getAttribute("data-drops-value");
          const countEl = btn.querySelector(".drops-count");
          const shown = countEl ? Number(countEl.textContent) : null;
          const want = expectedCounts[f][v] || 0;
          if (shown !== want ||
              (want === 0 && btn.getAttribute("aria-pressed") !== "true"))
            fault("drops facet count disagree", label,
              f + " " + v + " shows " + shown +
              ", record inside other choices holds " + want);
        });
        rootEl.querySelectorAll(".drops-val-zero").forEach(el => {
          if (!/none right now/.test(el.textContent))
            fault("drops facet count disagree", label,
              "zero facet row does not read none right now: " +
              norm(el.textContent).slice(0, 60));
        });
        return tiles;
      };
      const noSel = { category:"All", saving:"All", price:"All", brand:"All" };
      const filterBtn = root.querySelector("[data-drops-filters]");
      if (!filterBtn)
        fault("drops filters missing", name,
          "Drops renders no Filters button");
      if (root.querySelector(".drops-rail,.drops-sheet"))
        fault("drops sheet form", name, "filters inline or open by default");
      let sheetRoot = root;
      try { w.eval("dropsState.filtersOpen=true;dropsState.openGroup=null;"); sheetRoot = render(w.eval("dropsHTML()")); w.eval("dropsState.filtersOpen=false;"); }
      catch(e){ fault("drops sheet form", name, e.message.slice(0,100)); }
      if (!sheetRoot.querySelector(".drops-sheet") || !sheetRoot.querySelector("[data-drops-backdrop]") || sheetRoot.querySelector(".drops-rail"))
        fault("drops sheet form", name, "open filters are not a sheet over the list");
      ["category", "saving", "price", "brand"].forEach(f => {
        if (!sheetRoot.querySelector('[data-drops-facet-group="' + f + '"]'))
          fault("drops filters missing", name,
            "Drops facet group missing: " + f);
      });
      /* Exact facet set, order and headings (Dec 13, 2026): the
         approved Drops v7 facets are Category, Saving, Price,
         Brand and nothing else. Presence alone let a live build
         showing Category, Retailer, Discount read as a match in
         cold verify, so any extra, renamed or reordered group
         faults here. */
      const facetGroups = Array.from(
        sheetRoot.querySelectorAll("[data-drops-facet-group]"))
        .map(g => g.getAttribute("data-drops-facet-group"));
      if (JSON.stringify(facetGroups) !==
          JSON.stringify(["category", "saving", "price", "brand"]))
        fault("drops filters missing", name,
          "Drops facet groups are " + facetGroups.join(", ") +
          ", not exactly category, saving, price, brand");
      const facetHeadings = Array.from(
        sheetRoot.querySelectorAll("[data-drops-group] > span:first-child"))
        .map(h => norm(h.textContent));
      if (JSON.stringify(facetHeadings) !== JSON.stringify([
          "Category", "Saving vs was or recorded high",
          "Price listed, before tax", "Brand"]))
        fault("drops filters missing", name,
          "Drops facet headings are " + facetHeadings.join(" | ") +
          ", not Category, Saving, Price, Brand");
      const sortLabels = Array.from(root.querySelectorAll("[data-drops-sort]"))
        .map(b => norm(b.textContent));
      if (JSON.stringify(sortLabels) !==
          JSON.stringify(["Biggest saving", "Low price", "High price"]))
        fault("drops filters missing", name,
          "Drops sort labels are " + sortLabels.join(", ") +
          ", not Biggest saving, Low price, High price");
      if (!/biggest savings first/i.test(text) || /Ordinary prices lead/i.test(text))
        fault("drops intro sort wording", name, "sort wording wrong");
      const intro = norm((root.querySelector(".section-head p") || {}).textContent || "");
      if (intro.split(/\s+/).filter(Boolean).length > 10 || !root.querySelector(".drops-how-fold"))
        fault("drops intro sort wording", name, "intro long or definition unfolded: " + intro);
      const brandNames = [...new Set(dropsRec.map(p => p.brandFacet).filter(Boolean))];
      if (brandNames.includes("Assorted Brands") || brandNames.includes("Kirkland Signature") || brandNames.includes("Ecco"))
        fault("drops brand names single", name, brandNames.join(", "));
      root.querySelectorAll(".drops-off").forEach(el => {
        if (!/off (was price|recorded high)$/.test(norm(el.textContent)))
          fault("drops chip basis", name, norm(el.textContent));
      });
      try {
        /* Probe with a category today's Drops actually holds
           (Dec 30, 2026: no Balls product stood in Drops, so the
           hard coded Balls probe read as a dropped category and
           faulted a correct address). The first facet value is
           today's own, so the check follows the record. */
        const probeCat = w.eval("dropsFacetValues('category').length ? dropsFacetValues('category')[0].value : ''");
        if (!probeCat) fault("drops address state", name, "no category in today's Drops to probe");
        else {
          const addr = w.eval("applyDropsQuery({category:" + JSON.stringify(probeCat) + ",sort:'lowest',page:'2'});dropsUrl()");
          const want = "/drops/?category=" + encodeURIComponent(probeCat) + "&sort=lowest&page=2";
          if (addr !== want)
            fault("drops address state", name, addr);
        }
        w.eval("applyDropsQuery({});");
      } catch(e){ fault("drops address state", name, e.message.slice(0,100)); }
      const defaultTiles = checkDropsRender(name, root, noSel);
      const renderedFirst = defaultTiles.slice(0, 8).map(t =>
        dropsRec.find(p => p.skuId === t.getAttribute("data-tile-sku")) ||
        { skuId: t.getAttribute("data-tile-sku") });
      flaggedLuxuryFirstFaults(renderedFirst, dropsRec)
        .forEach(reason =>
          fault("drops first tile luxury outlier", name, reason));
      const expectedFirst = flaggedOrdinaryOrder(dropsRec)
        .slice(0, renderedFirst.length).map(p => p.skuId).join(",");
      if (renderedFirst.map(p => p.skuId).join(",") !== expectedFirst)
        fault("drops first tile luxury outlier", name,
          "first tiles are not the ordinary ranking order");
      /* Open panel and a worked filter, rendered through the
         page's own state, then restored. */
      try {
        const cats = {};
        dropsRec.forEach(p => {
          if (savingBand(p) === "40-plus")
            cats[p.category] = (cats[p.category] || 0) + 1;
        });
        const topCat = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0];
        w.eval("dropsState.category=" + JSON.stringify(topCat) +
          ";dropsState.saving='40-plus';dropsState.filtersOpen=true;dropsState.openGroup='brand';dropsState.brandQuery='';dropsState.brandShowAll=false;dropsState.page=1;");
        const openRoot = render(w.eval("dropsHTML()"));
        const sel = { category:topCat, saving:"40-plus", price:"All", brand:"All" };
        checkDropsRender(name + " filtered", openRoot, sel);
        if (!openRoot.querySelector(".drops-sheet"))
          fault("drops sheet form", name + " filtered", "open Filters is not a sheet");
        const brandBtns = Array.from(openRoot.querySelectorAll('[data-drops-facet="brand"]'));
        if (brandBtns.length > 8 || !openRoot.querySelector("[data-drops-brand-search]") || !openRoot.querySelector("[data-drops-brand-show-all]"))
          fault("drops brand cap", name + " filtered", "brand shows " + brandBtns.length);
        brandBtns.forEach(btn => {
          const c = Number((btn.querySelector(".drops-count") || {}).textContent || 0);
          if (c < 3 && btn.getAttribute("aria-pressed") !== "true")
            fault("drops brand cap", name + " filtered", btn.getAttribute("data-drops-value") + " count " + c);
        });
        if (!openRoot.querySelector("[data-drops-see]"))
          fault("drops filters missing", name + " filtered",
            "open Filters panel carries no See drops bar");
        const activeChips = openRoot.querySelectorAll("[data-drops-clear]");
        if (activeChips.length !== 2 ||
            !openRoot.querySelector("[data-drops-clear-all]"))
          fault("drops filters missing", name + " filtered",
            "active filter chips outside the panel: " +
            activeChips.length + ", expected 2 with Clear all");
        const btn = openRoot.querySelector("[data-drops-filters]");
        if (!btn || !/Filters\s*·\s*2/.test(btn.textContent))
          fault("drops filters missing", name + " filtered",
            "Filters button carries no active count of 2");
        const wantFiltered = dropsRec.filter(p =>
          p.category === topCat && savingBand(p) === "40-plus").length;
        const gotTiles = openRoot.querySelectorAll(
          "#drops-results article.tile").length;
        if (gotTiles !== Math.min(24, wantFiltered))
          fault("drops facet count disagree", name + " filtered",
            "filtered tiles " + gotTiles + ", record holds " + wantFiltered);
      } catch (e) {
        fault("drops filters missing", name,
          "filtered Drops render failed: " + e.message.slice(0, 100));
      } finally {
        try {
          w.eval("dropsState.category='All';dropsState.saving='All';" +
            "dropsState.price='All';dropsState.brand='All';" +
            "dropsState.filtersOpen=false;dropsState.page=1;");
        } catch (e) {}
      }
    }
    root.querySelectorAll('a[href*="/product/"]').forEach(a => {
      const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
      if (m && !bySku[decodeURIComponent(m[1])])
        fault("dead product link on section", name, m[1]);
    });
    if (name === "just-landed") {
      const cs = text.indexOf("Coming Soon");
      const landed = text.search(/Just Landed|landed/i);
      const firstTile = root.querySelector("article.tile");
      const csHead = Array.from(root.querySelectorAll("h2,h3"))
        .find(e => /Coming Soon/.test(e.textContent));
      if (csHead && firstTile &&
          (csHead.compareDocumentPosition(firstTile) & 4) === 0 &&
          csHead !== firstTile)
        fault("coming soon before landed", name, "Coming Soon head before first landed tile");
    }
    if (name === "retailers") {
      const n = w.eval("RETAILERS.filter(function(r){return r.tracked;}).length");
      const cards = root.querySelectorAll(".retailer-card, .r-card, article").length;
      if (cards && cards < n)
        fault("retailer count disagree", name, cards + " cards vs " + n + " tracked");
    }
    /* signup forms folded behind one visible line (Dec 11, 2026) */
    root.querySelectorAll("form[data-signup-form]").forEach(f => {
      const fold = f.closest("details.fold");
      if (!fold || fold.hasAttribute("open"))
        fault("signup form unfolded", name,
          f.getAttribute("data-subject") || "signup form");
      else if (!fold.querySelector("summary") ||
          !norm(fold.querySelector("summary").textContent))
        fault("fold summary missing", name, "signup fold");
    });
    /* empty sections */
    root.querySelectorAll("section, .block").forEach(s => {
      const t = textOf(s);
      if (t && t.length < 30 && !s.querySelector("a,button,input,img"))
        fault("empty section", name, t.slice(0, 60));
    });
  }

  /* ---------- shop facets (Dec 12, 2026 facet sprawl pass) ----------
     Render the Shop view in Iron Sets, Drivers, Tech and Balls with
     every filter at its default and the Filters panel untouched,
     and hold the facet form: the panel closed by default with the
     category chips and sort chips outside it (the structural form
     of the first product fold budget, measured 928px at 390px
     wide), no facet value chip rendered outside the panel, each
     facet showing at most 8 default value buttons (All and the
     Show all toggle excluded), no default value chip with a count
     under 3, and no Shaft or Set makeup facet group in Iron Sets. */

  /* Correction pass facet checks, shared by the shop loop and the
     extra category renders below. */
  /* Women's facet: the For row's Women's chip count against the
     record's audienceRec marks in this scope, the row's presence
     exactly where marks exist, and the filtered grid (stated
     total and every tile shown) against the same marks. */
  function checkWomensFacet(page, root, cat) {
    const data = JSON.parse(w.eval(`JSON.stringify((function(){
      var marked = {}, counts = {};
      PRODUCTS.forEach(function(p){
        marked[p.skuId] = p.audienceRec || "";
        if (p.audienceRec === "womens")
          counts[p.category] = (counts[p.category] || 0) + 1;
      });
      return { marked: marked, counts: counts };
    })())`));
    const expected = cat === "All"
      ? Object.values(data.counts).reduce((a, b) => a + b, 0)
      : (data.counts[cat] || 0);
    const rows = Array.from(root.querySelectorAll(".facet-row, .build-chips"));
    const forRow = rows.find(r => {
      const el = r.querySelector(".build-label");
      return el && el.textContent.trim() === "For";
    });
    let chipCount = null;
    if (forRow) {
      const b = Array.from(forRow.querySelectorAll("button"))
        .find(x => /^Women's/.test(x.textContent.trim()));
      if (b) {
        const m = /·\s*([\d,]+)/.exec(b.textContent);
        chipCount = m ? Number(m[1].replace(/,/g, "")) : null;
      }
    }
    let filteredTotal = null, filteredSkus = [];
    if (expected > 0 && forRow) {
      try {
        const h = w.eval(`(function(){
          shopState.forAudience = "womens"; shopState.page = 1;
          var out = shopHTML();
          shopState.forAudience = "All"; shopState.page = 1;
          return out;
        })()`);
        const froot = render(h);
        const showM = /Showing \d+ to \d+ of ([\d,]+)/.exec(textOf(froot));
        filteredTotal = showM ? Number(showM[1].replace(/,/g, "")) : null;
        filteredSkus = Array.from(froot.querySelectorAll("article.tile"))
          .map(t => {
            const a = t.querySelector("a[href*='/product/']");
            const m = a ? /\/product\/([^/?#]+)/.exec(
              a.getAttribute("href") || "") : null;
            return m ? m[1] : null;
          }).filter(Boolean);
      } catch (e) {
        fault("section render error", page, e.message.slice(0, 120));
      }
    }
    womensFacetFindings({ expected, rowPresent: !!forRow, chipCount,
      filteredTotal, filteredSkus, markedBySku: data.marked })
      .forEach(f => fault(f.cls, page, f.example));
  }
  function checkCorrectionFacets(page, root, cat) {
    const rows = Array.from(root.querySelectorAll(".facet-row, .build-chips"));
    for (const row of rows) {
      const labelEl = row.querySelector(".build-label");
      const label = labelEl ? labelEl.textContent.trim() : "";
      const chips = Array.from(row.querySelectorAll("button"))
        .filter(b => !b.classList.contains("facet-toggle"))
        .map(b => norm(b.textContent).replace(/\s*·\s*[\d,]+$/, "").trim())
        .filter(t => t && !/^All(\s|·|$)/.test(t) && !/^Show all/i.test(t));
      if (label === "Brand") {
        const seen = {};
        for (const name of chips) {
          const k = name.toLowerCase();
          if (seen[k] && seen[k] !== name)
            fault("brand facet casing split", page,
              "Brand facet shows both " + seen[k] + " and " + name);
          seen[k] = name;
        }
      }
      if (label === "Loft") {
        const ranges = chips.map(t => {
          const m = /(\d+(?:\.\d+)?)\s*°?\s*[-\u2013]\s*(\d+(?:\.\d+)?)\s*°?/.exec(t);
          return m ? { lo: Number(m[1]), hi: Number(m[2]), t } : null;
        }).filter(Boolean).sort((a, b) => a.lo - b.lo);
        let ladder = 1;
        for (let i = 1; i < ranges.length; i++) {
          const span = ranges[i - 1].hi - ranges[i - 1].lo;
          if (span > 0 && ranges[i].lo === ranges[i - 1].hi &&
              ranges[i].hi - ranges[i].lo === span) ladder++;
          else ladder = 1;
          if (ladder >= 3)
            fault("facet range ladder inferred", page,
              "Loft facet range ladder " +
              ranges.slice(i - 2, i + 1).map(r => r.t).join(", "));
        }
      }
      if (label === "Gender" && cat !== "All") {
        let proven = null;
        try {
          proven = JSON.parse(w.eval(`JSON.stringify((function(){
            var c = {Men:0, Women:0, Junior:0, "Not stated":0};
            PRODUCTS.filter(function(p){ return p.category === ${JSON.stringify(cat)}; })
              .forEach(function(p){
                if (p.audience && c[p.audience] != null) c[p.audience]++;
                else c["Not stated"]++;
              });
            return c;
          })())`));
        } catch (e) { proven = null; }
        if (proven) for (const name of ["Men", "Women", "Junior", "Not stated"]) {
          if (proven[name] > 0 && !chips.some(t =>
              new RegExp("^" + name + "\\b", "i").test(t)))
            fault("gender proven value hidden", page,
              name + " proven " + proven[name] +
              " but no default Gender chip; chips [" + chips.join(", ") + "]");
        }
      }
    }
  }

  const initialCatSort = w.eval("shopState.catSort");
  if (initialCatSort !== "saving")
    fault("default sort not biggest saving", "shop initial",
      "initial catSort is " + JSON.stringify(initialCatSort) +
      ", expected saving");
  /* Category membership from the record the page carries. */
  try {
    const membership = JSON.parse(w.eval(`JSON.stringify(PRODUCTS.map(function(p){
      return {sku:p.skuId, category:p.category, subcategory:p.subcategory};
    }))`));
    for (const p of membership) {
      if (/Sets$/.test(p.category) &&
          /^(Single|Individual)\b/.test(p.subcategory || ""))
        fault("single club in set category", p.sku,
          p.subcategory + " inside " + p.category);
      if (p.category === "Iron Sets" && p.subcategory === "Iron")
        fault("single club in set category", p.sku,
          "single Iron subcategory inside Iron Sets");
    }
  } catch (e) {
    fault("single club in set category", "shop membership", e.message.slice(0, 120));
  }
  const shopCats = ["All", ...new Set(products.map(p => p.category))];
  for (const cat of shopCats) {
    const page = "shop " + cat;
    let h;
    try {
      h = w.eval(`(function(){
        shopState.search = ""; shopState.brandSearch = "";
        shopState.retailer = null; shopState.activeCategory = null;
        shopState.catSort = "saving"; shopState.page = 1;
        shopState.filtersOpen = false;
        shopState.facetOpen = {}; shopState.facetSearch = {};
        shopState.generation = "All"; shopState.audience = "All";
        shopState.hideUnpriced = false;
        shopState.techSub = "All"; shopState.ballsSub = "All";
        shopState.buildHand = "All"; shopState.buildLoft = "All";
        shopState.buildFlex = "All";
        shopState.ironBrand = "All"; shopState.ironGender = "All";
        shopState.ironPrice = "All"; shopState.ironFlex = "All";
        shopState.ironHand = "All";
        shopState.category = ${JSON.stringify(cat)};
        return shopHTML();
      })()`);
    } catch (e) {
      fault("section render error", page, e.message.slice(0, 120));
      continue;
    }
    const root = render(h);
    const panel = root.querySelector("#shop-filters-panel");
    const toggle = root.querySelector("#shop-filters-toggle");
    const catChips = Array.from(root.querySelectorAll("[data-jump]"));
    const sortChips = root.querySelector("#shop-sort-chips");
    const firstTile = root.querySelector("article.tile");
    /* First product fold budget, structural form: the panel starts
       closed, category and sort stand outside it, no facet chip
       renders outside it, and a first product renders. */
    if (!panel)
      fault("first product below fold budget", page, "no Filters panel rendered");
    else if (!panel.hasAttribute("hidden"))
      fault("first product below fold budget", page,
        "Filters panel open by default");
    if (!toggle || toggle.getAttribute("aria-expanded") !== "false")
      fault("first product below fold budget", page,
        "Filters toggle missing or not aria-expanded false by default");
    if (!catChips.length)
      fault("first product below fold budget", page, "no category chips rendered");
    else if (panel && catChips.some(b => panel.contains(b)))
      fault("first product below fold budget", page,
        "category chips inside the Filters panel");
    if (!sortChips)
      fault("first product below fold budget", page, "no sort chips rendered");
    else if (panel && panel.contains(sortChips))
      fault("first product below fold budget", page,
        "sort chips inside the Filters panel");
    const outsideChips = Array.from(root.querySelectorAll(
        "[data-filter-value], [data-iron-hand], [data-iron-flex], " +
        "[data-iron-shaft], [data-iron-makeup], [data-driver-hand], " +
        "[data-driver-loft], [data-driver-flex]"))
      .filter(b => !panel || !panel.contains(b));
    if (outsideChips.length)
      fault("first product below fold budget", page,
        outsideChips.length + " facet value chips outside the Filters panel");
    if (!firstTile)
      fault("first product below fold budget", page, "no first product rendered");
    /* Biggest saving ranking: no luxury outlier in first eight. */
    for (const tile of Array.from(root.querySelectorAll("article.tile")).slice(0, 8)) {
      const p = bySku[tile.getAttribute("data-tile-sku")];
      if (p && p.headlinePriceCad > 5000 && p.savingCad > 2000)
        fault("default first tile luxury outlier", page,
          p.skuId + " price " + p.headlinePriceCad +
          " saving " + p.savingCad + " in first eight default tiles");
    }
    const activeSort = root.querySelector("#shop-sort-chips button.active");
    if (!activeSort || !/Biggest saving/i.test(activeSort.textContent))
      fault("default sort not biggest saving", page,
        "active sort chip is " +
        (activeSort ? norm(activeSort.textContent) : "none"));
    if (!/Sorted by biggest saving first\./.test(textOf(root)))
      fault("default sort not biggest saving", page,
        "sort subline does not state biggest saving first");
    /* Per facet default bounds. Rows are scanned across the whole
       shop view, not only inside the panel, so a facet row that
       escapes the panel still faults on its own bounds. */
    const rows = Array.from(root.querySelectorAll(".facet-row, .build-chips"));
    if (!rows.length)
      fault("facet chips unbounded", page, "no facet rows rendered");
    for (const row of rows) {
      const labelEl = row.querySelector(".build-label");
      const label = labelEl ? labelEl.textContent.trim() : "(unlabelled)";
      const valueBtns = Array.from(row.querySelectorAll("button"))
        .filter(b => !b.classList.contains("facet-toggle") &&
          b.getAttribute("data-filter-value") !== "All" &&
          !Array.from(b.attributes).some(a =>
            /^data-(iron|driver)-/.test(a.name) && a.value === "All") &&
          !/^All(\s|·|$)/.test(b.textContent.trim()));
      if (valueBtns.length > 8)
        fault("facet chips unbounded", page,
          label + " facet shows " + valueBtns.length +
          " default values, cap is 8");
      /* Correction pass exemptions to the count 3 floor: proven
         Gender and Audience values always show by default, and a
         category of 12 or fewer products (Single Irons, 4) shows
         all facet values by default. Every other facet keeps the
         floor. The For row is the Audience facet under its
         Dec 18, 2026 label (the proven womens facet, checked by
         its own womens facet count class), so it takes the same
         exemption; the Dec 20, 2026 store drop took Putters to
         one proven womens product and the chip is the facet's
         truthful state, not a singleton default fault. */
      const catSize = cat === "All" ? Infinity :
        Number(w.eval("PRODUCTS.filter(function(p){ return p.category === " +
          JSON.stringify(cat) + "; }).length")) || Infinity;
      for (const b of valueBtns) {
        if (label === "Gender" || label === "Audience" ||
            label === "For" || catSize <= 12)
          continue;
        const m = /·\s*([\d,]+)/.exec(b.textContent);
        if (m && Number(m[1].replace(/,/g, "")) < 3)
          fault("singleton chip default", page,
            label + " facet default chip " +
            norm(b.textContent).slice(0, 60) + " under the count 3 floor");
      }
    }
    checkCorrectionFacets(page, root, cat);
    checkWomensFacet(page, root, cat);
    /* Iron Sets facet set: Brand, Gender, Price, Flex, Hand, and
       no Shaft or Set makeup facet group. The words shaft and set
       makeup in the search placeholder are search, not a facet,
       and do not fault. */
    if (cat === "Iron Sets") {
      const labels = Array.from(root.querySelectorAll(".build-label"))
        .map(el => el.textContent.trim());
      const ironLabels = labels.filter(l => l !== "Generation" && l !== "Current or prior model" && l !== "For");
      if (JSON.stringify(ironLabels) !==
          JSON.stringify(["Brand", "Gender", "Price", "Flex", "Hand"]))
        fault("exact shaft facet iron sets", page,
          "Iron Sets facet labels [" + labels.join(", ") +
          "], expected Brand, Gender, Price, Flex, Hand");
      for (const row of rows) {
        const labelEl = row.querySelector(".build-label");
        const label = labelEl ? labelEl.textContent.trim() : "";
        const aria = row.getAttribute("aria-label") || "";
        if (/^shaft$/i.test(label) || /filter[^.]*\bshaft\b/i.test(aria))
          fault("exact shaft facet iron sets", page,
            "Shaft facet group rendered: " + (label || aria));
        if (/^set makeup$/i.test(label) || /filter[^.]*set makeup/i.test(aria))
          fault("set makeup facet iron sets", page,
            "Set makeup facet group rendered: " + (label || aria));
      }
      if (root.querySelector('[data-filter-key="ironShaft"], [data-iron-shaft]'))
        fault("exact shaft facet iron sets", page, "shaft filter chips rendered");
      if (root.querySelector('[data-filter-key="ironMakeup"], [data-iron-makeup]'))
        fault("set makeup facet iron sets", page, "set makeup filter chips rendered");
      /* Gender counts proven only. */
      const genderRow = rows.find(r => {
        const el = r.querySelector(".build-label");
        return el && el.textContent.trim() === "Gender";
      });
      const proven = JSON.parse(w.eval(`JSON.stringify((function(){
        var c = {Men:0, Women:0, Junior:0, untagged:0};
        PRODUCTS.filter(function(p){ return p.category === "Iron Sets"; })
          .forEach(function(p){
            if (p.audience && c[p.audience] != null) c[p.audience]++;
            else c.untagged++;
          });
        return c;
      })())`));
      if (!genderRow)
        fault("gender untagged inflated", page, "no Gender facet row");
      else {
        const chipCount = name => {
          const b = Array.from(genderRow.querySelectorAll("button"))
            .find(x => new RegExp("^" + name + "\\b", "i").test(x.textContent.trim()));
          if (!b) return null;
          const m = /·\s*([\d,]+)/.exec(b.textContent);
          return m ? Number(m[1].replace(/,/g, "")) : null;
        };
        const men = chipCount("Men"), notStated = chipCount("Not stated");
        if (men != null && men > proven.Men)
          fault("gender untagged inflated", page,
            "Men chip " + men + " over proven Men " + proven.Men +
            " with " + proven.untagged + " untagged");
        if (proven.untagged > 0 && notStated !== proven.untagged)
          fault("gender untagged inflated", page,
            "Not stated chip " + notStated + " against untagged " +
            proven.untagged);
        if (/Men includes/i.test(textOf(genderRow)))
          fault("gender untagged inflated", page,
            "Gender note still folds untagged into Men");
      }
      const singleTiles = Array.from(root.querySelectorAll("article.tile"))
        .filter(t => /SINGLE IRON|IRON SETS · IRON\b/i.test(textOf(t)));
      if (singleTiles.length)
        fault("single club in set category", page,
          singleTiles.length + " single iron tiles in Iron Sets view");
    }
  }
  /* Correction checks also render the categories the faults were
     found in: Shoes brand casing, Wedges and Fairways loft ranges. */
  for (const cat of ["Shoes", "Wedges", "Fairways and Hybrids"]) {
    const page = "shop " + cat;
    try {
      const h = w.eval(`(function(){
        shopState.search = ""; shopState.brandSearch = "";
        shopState.retailer = null; shopState.activeCategory = null;
        shopState.catSort = "saving"; shopState.page = 1;
        shopState.filtersOpen = false;
        shopState.facetOpen = {}; shopState.facetSearch = {};
        shopState.generation = "All"; shopState.audience = "All";
        shopState.hideUnpriced = false;
        if (shopState.facetSel) shopState.facetSel = {};
        shopState.category = ${JSON.stringify(cat)};
        return shopHTML();
      })()`);
      checkCorrectionFacets(page, render(h), cat);
    } catch (e) {
      fault("section render error", page, e.message.slice(0, 120));
    }
  }
  /* Leave the shop state at its defaults for the product pages. */
  w.eval(`shopState.category = "All"; shopState.activeCategory = null;
    shopState.search = ""; shopState.brandSearch = "";
    shopState.retailer = null; shopState.page = 1;
    shopState.filtersOpen = false; shopState.facetOpen = {};
    shopState.facetSearch = {};`);

  function checkTile(page, tileEl, p) {
    const t = textOf(tileEl);
    const figs = figures(t);
    const tilePriceEl = tileEl.querySelector(".price");
    soldOutFindings(p, {
      tilePrice: tilePriceEl ? figures(tilePriceEl.textContent)[0] : null,
      tileText: t
    }).filter(f => ["sold out tile headlines",
      "sold out everywhere state unshown",
      "left hand only state unshown"].includes(f.cls))
      .forEach(f => fault(f.cls, page, f.example));
    if (p.headlinePriceCad != null && figs.length &&
        !figs.some(f => cents(f) === cents(p.headlinePriceCad)))
      fault("tile price vs page price", page,
        "tile figures " + figs.join(",") + " headline " + p.headlinePriceCad);
    const savesM = /Saves \$([\d,]+(?:\.\d{2})?)/.exec(t);
    if (savesM && !/Saves \$[\d,]+(?:\.\d{2})? (vs|against) /.test(t))
      fault("tile saves basis missing", page, t.slice(0, 90));
    if (savesM && p.savingCad != null &&
        (savesM[1].includes(".")
          ? cents(Number(savesM[1].replace(/,/g, ""))) !== cents(p.savingCad)
          : Number(savesM[1].replace(/,/g, "")) !== Math.round(p.savingCad)))
      fault("tile saves vs page saves", page,
        "tile Saves $" + savesM[1] + " record saving " + p.savingCad);
  }

  function checkCopy(page, root) {
    const blocks = root.querySelectorAll(
      "p, li, h2, h3, .notes-text, .feat-text, .answer-line, .snote, .detail, .saves, .offer-line, .term-checked, .verify-line, .sub");
    const seenBlocks = new Set();
    blocks.forEach(b => {
      const text = textOf(b);
      if (!text || seenBlocks.has(text)) return;
      seenBlocks.add(text);
      const m = /(?<![-\w])([A-Za-z]{2,}) \1\b/i.exec(text);
      if (m && !/^(ha|no|so|go)$/i.test(m[1]) &&
          !/^[A-Z][a-z]+[A-Z]/.test(m[1]))
        fault("doubled word", page, m[0] + " in: " + text.slice(0, 90));
      if (/Not included: not stated/i.test(text))
        fault("stitched fragment", page, "Not included: not stated");
      if (/\bas listed\b/i.test(text) && text !== "Prices as listed" &&
          text !== "Exactly as listed. Tax added at checkout, differs by province.")
        fault("process wording in copy", page, text.slice(0, 90));
      const fr = /\b(ensemble|b\u00e2ton|gaucher|droitier|livraison|magasin|prix r\u00e9gulier)\b/i.exec(text);
      if (fr) fault("French in display copy", page, fr[0]);
    });
    /* glued source text inside one text node */
    const walk = n => {
      if (n.nodeType === 3) {
        const g = /[a-z](Dec|Nov|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct) \d/.exec(n.textContent);
        if (g) fault("glued source text", page, n.textContent.slice(0, 90));
      } else Array.from(n.childNodes || []).forEach(walk);
    };
    walk(root);
  }

  /* Not stated facts line (Dec 18, 2026): the unstated
     items the record holds for each product's Product facts
     block, computed in the page context from the product's
     own note with the site's segment splitter, deduped
     against the Features card's stated source exactly as
     the site's merge (structuredNoteParts) does, so the
     rendered line can be held to the record. A collector
     failure faults the class rather than passing pages
     unchecked. */
  try {
    globalThis.__NS_EXPECTED = JSON.parse(w.eval(`(function(){
      function hasFeat(p){
        return !!(p.details && (
          (p.details.included || []).some(featureHasContent) ||
          featureHasContent(p.details.notIncluded) ||
          featureHasContent(p.details.notStated)));
      }
      var out = {};
      PRODUCTS.forEach(function(p){
        var segs = splitNoteSegments(p.notes || "");
        var segList = segs || [String(p.notes || "")];
        var feat = hasFeat(p);
        var statedNS = feat
          ? splitNotStatedItems(p.details.notStated, false) : [];
        var statedItems = [];
        if (feat) {
          statedItems = (p.details.included || [])
            .filter(featureHasContent);
          if (featureHasContent(p.details.notIncluded))
            statedItems = statedItems.concat(
              String(p.details.notIncluded).split(/;\\s*/)
                .map(function(x){ return x.trim(); })
                .filter(function(x){ return !!x; }));
        }
        var items = [];
        function pushItem(item, cover){
          item = String(item || "").trim()
            .replace(/\\.+$/, "").trim();
          if (!featureHasContent(item)) return;
          if (noteFactCovered(item, statedNS)) return;
          if (cover && noteFactCovered(item, statedItems)) return;
          var key = noteFactTokens(item).join(" ");
          if (items.some(function(k){
            return noteFactTokens(k).join(" ") === key; })) return;
          items.push(item);
        }
        segList.forEach(function(seg){
          var label = seg.indexOf("Included:") === 0 ? "Included:"
            : seg.indexOf("Not included:") === 0 ? "Not included:"
            : seg.indexOf("Not stated:") === 0 ? "Not stated:" : null;
          var body = label ? seg.slice(label.length).trim() : seg;
          if (label === "Not stated:") {
            splitNotStatedItems(body, true)
              .forEach(function(it){ pushItem(it, false); });
            return;
          }
          body.replace(/\\.+$/, "")
            .split(/;\\s*|\\.\\s+(?=[A-Z0-9])/)
            .forEach(function(it){
              it = it.trim();
              if (/^Not stated:/i.test(it))
                pushItem(it.replace(/^Not stated:\\s*/i, ""), feat);
            });
        });
        if (items.length) out[p.skuId] = items;
      });
      return JSON.stringify(out);
    })()`));
  } catch (e) {
    fault("not stated facts line wrong", "products",
      "expectation collector failed: " + e.message.slice(0, 120));
  }

  /* ---------- product pages ---------- */
  const visualCounts = { sticky: 0, chip: 0, sparkline: 0 };
  const visualExpected = { sticky: 0, chip: 0, sparkline: 0 };
  for (const p of products) {
    const sku = p.skuId;
    let h;
    try { h = w.eval("productHTML(" + JSON.stringify(sku) + ")"); }
    catch (e) { fault("product render error", sku, e.message.slice(0, 120)); continue; }
    const root = render(h);
    const text = textOf(root);
    checkCopy(sku, root);
    checkProcessWording(sku, root);
    cartPriceFindings(p, text).forEach(f =>
      fault(f.cls, sku, f.example));
    notStatedFactsFindings({
      plains: Array.from(root.querySelectorAll(".not-stated-plain"))
        .map(e => textOf(e)),
      factsFoldInFacts: !!root.querySelector(
        "section.product-facts details.not-stated-fold"),
      labelled: (() => {
        const sec = root.querySelector("section.product-facts");
        if (!sec) return [];
        const moreFold = sec.querySelector("details.facts-more-fold");
        return Array.from(sec.querySelectorAll(
          "ul.product-facts-list li"))
          .filter(li => /^Not stated:/.test(textOf(li)))
          .map(li => ({
            text: textOf(li),
            isLast: !!(li.parentElement &&
              li.parentElement.lastElementChild === li),
            inFold: !!(moreFold && moreFold.contains(li)),
            hasMoreFold: !!moreFold }));
      })(),
      expected: (globalThis.__NS_EXPECTED || {})[sku] || []
    }).forEach(f => fault(f.cls, sku, f.example));
    carrierPriceFarUnderFindings(p).forEach(f =>
      fault(f.cls, sku, f.example));
    globalgolfFarUnderFindings(p).forEach(f =>
      fault(f.cls, sku, f.example));
    const box = root.querySelector(".price-box");
    const big = root.querySelector(".price-box .big");
    const bigFig = big ? figures(big.textContent)[0]
      : p.headlinePriceCad;
    const answer = root.querySelector(".answer-line");
    const answerText = textOf(answer);
    {
      let inDrops = false, scorecardRetailers = [];
      try {
        inDrops = !!w.eval("DROPS.some(function(x){return x.skuId===" +
          JSON.stringify(sku) + ";})");
        scorecardRetailers = JSON.parse(w.eval(
          "JSON.stringify((function(){var e=scorecardEntries()" +
          ".find(function(x){return x.product.skuId===" +
          JSON.stringify(sku) + ";});return e?Object.keys(e.byRetailer):[];})())"));
      } catch (e) {}
      const buyRetailers = Array.from(root.querySelectorAll(
        "a.buy-pill, a.buy-btn, a.sticky-buy-btn")).map(a =>
        ((a.getAttribute("aria-label") || a.textContent || "")
          .replace(/^Buy at /, "").trim()));
      soldOutFindings(p, {
        text, answerText, inDrops, scorecardRetailers, buyRetailers,
        verdictText: textOf(root.querySelector(".price-box")),
        stickyText: textOf(root.querySelector(".sticky-buy")),
        rows: Array.from(root.querySelectorAll(".r-row")).map(row => ({
          name: textOf(row.querySelector(".sname")),
          oos: !!row.querySelector(".oos-line"),
          leftHand: !!row.querySelector(".left-hand-line"),
          lowest: !!row.querySelector(".cell-low"),
          text: textOf(row)
        })),
        relatedTargets: Array.from(root.querySelectorAll(
          ".related-tile[data-related-target]")).map(a => {
          const t = bySku[a.getAttribute("data-related-target")];
          return { skuId: a.getAttribute("data-related-target"),
            headlineOutOfStock: !!(t && t.headlineOutOfStock) };
        })
      }).forEach(f => fault(f.cls, sku, f.example));
      /* Featured proof gate (Dec 18, 2026): the rows this
         candidate features, read off its own DROPS and
         Scorecard computations above, must rest on live
         verified reads, recomputed from the record here so a
         build that loses the site gate faults at publish. */
      featuredLiveFindings(p, {
        inDrops,
        inScorecard: scorecardRetailers.length > 0,
        cutoff: FEATURED_LIVE_CUTOFF
      }).forEach(f => fault(f.cls, sku, f.example));
      /* Grade guard pass (Dec 18, 2026): the same featured
         membership evidence bars the whole Used and Recycled
         section from Drops and the Scorecard. */
      recycledFeaturedFindings(p, {
        inDrops,
        inScorecard: scorecardRetailers.length > 0
      }).forEach(f => fault(f.cls, sku, f.example));
      /* Scorecard build pass (Dec 30, 2026): a standing
         Scorecard row whose legs carry different builds as
         stated in the record faults; a club row with a leg
         whose build the record does not state is named as a
         WARN under the same class, the check's own gap, never
         a silent pass. */
      scorecardBuildFindings(p, {
        inScorecard: scorecardRetailers.length > 0
      }).forEach(f => {
        if (f.gap) warn(f.cls, sku, f.example);
        else fault(f.cls, sku, f.example);
      });
    }
    {
      /* Apex MB page pass (Dec 18, 2026): crown claim truth and
         graph Low label overlap, from the rendered page plus the
         record, through the pure findings above. */
      crownLowestFindings(p, {
        crownTexts: Array.from(root.querySelectorAll(".crown-note"))
          .map(e => textOf(e)),
        answerText
      }).forEach(f => fault(f.cls, sku, f.example));
      const lowEl = root.querySelector(".ph-spark-low");
      if (lowEl) {
        const m = /left:\s*([0-9.]+)%/.exec(lowEl.getAttribute("style") || "");
        const spark = lowEl.closest(".ph-spark");
        graphLabelFindings({
          lowPct: m ? Number(m[1]) : null,
          stacked: !!(spark && spark.classList.contains("ph-spark-stacked"))
        }).forEach(f => fault(f.cls, sku, f.example));
      }
    }
    {
      /* Single store crown and crown crowd (Dec 18, 2026):
         from the rendered page plus the record, through the
         pure findings above. The crowded state's rivals are
         the buyable stores standing at the next price above
         the lowest buyable latest read, the same rivals the
         crown's gap line names. */
      const latestByStore = soldOutLatest(p);
      const storeNames = Object.keys(latestByStore);
      const buyableNames = storeNames.filter(n =>
        !soldOutRecordOos(p, n, latestByStore[n]));
      let rivalNames = [];
      if (buyableNames.length >= 2) {
        const prices = buyableNames.map(n =>
          latestByStore[n].priceCad);
        const lowest = Math.min.apply(null, prices);
        const above = prices.filter(x => x > lowest);
        if (above.length) {
          const next = Math.min.apply(null, above);
          rivalNames = buyableNames.filter(n =>
            latestByStore[n].priceCad === next);
        }
      }
      const boxEl = root.querySelector(".price-box");
      singleStoreCrownFindings(p, {
        storeCount: storeNames.length,
        hasPrice: p.headlinePriceCad != null ||
          p.lowestPriceCad != null,
        headlineOos: !!p.headlineOutOfStock,
        boxPresent: !!boxEl,
        boxCarriesFigure: !!(boxEl && bigFig != null &&
          textOf(boxEl).includes(moneyLint(bigFig)))
      }).forEach(f => fault(f.cls, sku, f.example));
      crownCrowdFindings({
        hasSlimVerdict: !!root.querySelector(".dt-verdict-slim"),
        rivalCount: rivalNames.length,
        rivalNames,
        featuredStore: p.headlineRetailer || "",
        boxCrowded: !!(boxEl &&
          boxEl.classList.contains("crown-crowded"))
      }).forEach(f => fault(f.cls, sku, f.example));
      /* Crown overlap at phone width (Dec 21, 2026): the
         measured boxes for this page from the probe state,
         judged by the pure findings. Runs only when a state
         loaded and matched this candidate's assets; the
         state level faults above cover the rest. A crowned
         page with no entry in a valid state faults closed
         inside the findings. */
      if (boxEl && globalThis.__CROWN_STATE &&
          globalThis.__CROWN_STATE.pages) {
        crownOverlapFindings(
          globalThis.__CROWN_STATE.pages[sku] || null)
          .forEach(f => fault(f.cls, sku, f.example));
      }
    }
    {
      const titleEl = root.querySelector(".product-title");
      const photoEl = root.querySelector(".product-photo-wrap");
      const foldEl = root.querySelector("details.answer-fold");
      const storeEl = root.querySelector(
        'section[aria-label="Prices by store"]');
      const before = (a,b) => !!(a && b &&
        (a.compareDocumentPosition(b) & 4));
      if (!titleEl || !foldEl || !storeEl ||
          !before(titleEl, photoEl || box || storeEl) ||
          (photoEl && box && !before(photoEl, box)) ||
          (box && !before(box, storeEl)) ||
          (photoEl && !before(photoEl, storeEl)) ||
          !before(storeEl, foldEl))
        fault("product top order", sku,
          "order must be title, photo, verdict if material, Prices by store, answer fold");
      {
        const topClone = root.cloneNode(true);
        topClone.querySelectorAll(
          "details:not([open]), .sticky-buy, .related-block")
          .forEach(e => e.remove());
        const topBox = topClone.querySelector(".price-box");
        const topStore = topClone.querySelector(
          'section[aria-label="Prices by store"]');
        const topText = norm((topBox ? topBox.textContent : "") +
          " " + (topStore ? topStore.textContent : ""));
        const repeats = productRepeatFaults(topText, {
          verdictDeliveredLine: !!(box &&
            box.querySelector(".delivered-line")),
          rowTags: !!root.querySelector(
            ".lowest-tag, .tied-tag, .only-store-tag"),
          wasAboveFold: Array.from(root.querySelectorAll(
            ".dt-was-line")).some(e => !e.closest("details")),
          photoFlag: !!root.querySelector(
            ".product-photo-wrap .drop-flag"),
          foldBeforePrices: !!(foldEl && storeEl &&
            before(foldEl, storeEl))
        });
        repeats.forEach(msg => {
          const cls = /listed label/.test(msg)
            ? "product repeat listed label"
            : /shipping caveat/.test(msg)
            ? "product repeat shipping caveat"
            : /row rank/.test(msg) ? "product repeat row tag"
            : /was line/.test(msg) ? "product was above fold"
            : /photo flag/.test(msg)
            ? "product unlabelled photo flag"
            : "product answer fold position";
          fault(cls, sku, msg);
        });
      }
      const answers = root.querySelectorAll(".answer-line");
      if (answers.length > 1 || (answer &&
          (!foldEl || !foldEl.contains(answer) ||
           foldEl.hasAttribute("open"))))
        fault("product top answer visible", sku,
          answers.length + " answers, folded closed " +
          !!(foldEl && answer && foldEl.contains(answer) &&
            !foldEl.hasAttribute("open")));
      if (storeEl) {
        const clutter = Array.from(root.querySelectorAll(
          ".terms, .saves, .watch-box")).filter(el =>
          before(el, storeEl) && !el.closest("details"));
        if (clutter.length)
          fault("product top clutter", sku,
            clutter.map(el => el.getAttribute("class")).join(", ") +
            " above Prices by store");
      }
      if (p.headlinePriceCad != null && box && !p.headlineOutOfStock) {
        const verdict = norm(textOf(box));
        const pair = Array.from(box.querySelectorAll(
          ".headline-figure")).map(el => norm(el.textContent));
        if (!pair.some(t => t.includes(moneyLint(p.headlinePriceCad))) ||
            /LOWEST DELIVERED/.test(verdict))
          fault("headline listed delivered clarity", sku,
            "verdict " + verdict.slice(0, 180));
      }
    }

    /* photo */
    if (!p.photo) warn("photo missing", sku, p.brand + " " + p.model);
    else {
      const img = root.querySelector(".product-photo img");
      if (!img) fault("photo not rendered", sku, p.photo.imageUrl);
      const u = p.photo.imageUrl || "";
      if ((/fit=crop/.test(u) || (/crop=/.test(u) && !/pecrop=0(%2C|,)0(%2C|,)0(%2C|,)0/.test(u))) && /golftown/i.test(u) === false)
        fault("photo crop parameters", sku, u.slice(0, 110));
      if (!root.querySelector(".photo-credit"))
        fault("photo caption missing", sku, "");
    }

    /* Folded long sections (Dec 11, 2026): Features, Price history
       detail, Delivery terms, and long Notes sit behind a closed
       fold with a visible summary, content still in the DOM so
       search sees the words. Short Notes may stay visible. */
    {
      const foldCheck = (label, required) => {
        const sec = root.querySelector(
          'section[aria-label="' + label + '"]');
        if (!sec) return;
        const fold = sec.querySelector("details.fold:not(.not-stated-fold)");
        if (required && (!fold || fold.hasAttribute("open"))) {
          fault("folded section missing", sku, label);
          return;
        }
        if (fold) {
          const sum = fold.querySelector("summary");
          if (!sum || !norm(sum.textContent))
            fault("fold summary missing", sku, label);
          const body = textOf(fold).replace(norm(sum ? sum.textContent : ""), "").trim();
          if (body.length < 20)
            fault("fold content missing from dom", sku, label);
        }
      };
      foldCheck("Features", true);
      foldCheck("Price history", true);
      foldCheck("Delivery terms", true);
      /* Product facts top four visible is the approved form. */
      /* signup form folded on the product page */
      root.querySelectorAll("form[data-signup-form]").forEach(f => {
        const fold = f.closest("details.fold");
        if (!fold || fold.hasAttribute("open"))
          fault("signup form unfolded", sku,
            f.getAttribute("data-subject") || "watch form");
        else if (!fold.querySelector("summary") ||
            !norm(fold.querySelector("summary").textContent))
          fault("fold summary missing", sku, "watch signup fold");
      });
    }

    /* answer vs box */
    if (p.headlinePriceCad != null) {
      if (!answer) fault("answer sentence missing", sku, "priced product, no sentence");
      else {
        if (bigFig != null && !figures(answerText).some(f => cents(f) === cents(bigFig)))
          fault("answer figure vs box", sku,
            "box $" + bigFig + " answer: " + answerText.slice(0, 140));
        if (p.headlineRetailer && !answerText.includes(p.headlineRetailer))
          fault("answer store vs box", sku, "headline " + p.headlineRetailer);
        if (/only Canadian price/i.test(answerText) && p.storeCount > 1)
          fault("only price claim false", sku, p.storeCount + " stores");
      }
      if (bigFig != null && cents(bigFig) !== cents(p.headlinePriceCad))
        fault("box figure vs headline record", sku,
          "box " + bigFig + " headline " + p.headlinePriceCad);
    }
    /* duplicated fact: box detail repeats answer store and date */
    if (answer && box && box.querySelector(".detail") &&
        /^At .+, read /.test(textOf(box.querySelector(".detail"))))
      fault("duplicated fact sentence and box", sku, textOf(box.querySelector(".detail")));

    /* store rows recomputed from reads */
    const rows = Array.from(root.querySelectorAll(".r-row"));
    const rowInfo = rows.map(row => {
      const name = textOf(row.querySelector(".sname"));
      const cells = Array.from(row.querySelectorAll(".r-cell")).map(textOf);
      const priceEl = row.querySelector(".cell-low, .cell-price");
      return { row, name, cells,
        price: priceEl ? figures(priceEl.textContent)[0] : null,
        lowest: !!row.querySelector(".cell-low"),
        oos: !!row.querySelector(".oos-line"),
        stale: !!row.querySelector(".stale-line"),
        readText: textOf(row.querySelector(".cell-read")) };
    });
    /* current read per retailer from record */
    const current = {};
    (p.reads || []).forEach(r => {
      if (r.priceCad == null) return;
      const c = current[r.retailer];
      if (!c || r.readDate >= c.readDate) current[r.retailer] = r;
    });
    const delivered = {};
    Object.keys(current).forEach(name => {
      const d = w.eval("deliveredFor(BY_SKU[" + JSON.stringify(sku) + "], " +
        JSON.stringify(name) + ", " + current[name].priceCad + ")");
      delivered[name] = d ? d.amount : null;
    });
    const anyInStock = Object.keys(current).some(name =>
      !soldOutRecordOos(p, name, current[name]));
    const eligible = Object.keys(current).filter(name => !anyInStock ||
      !soldOutRecordOos(p, name, current[name]));
    const proven = eligible.filter(n => delivered[n] != null);
    Object.keys(current).forEach(name => {
      const cur = current[name];
      if (cur.saleEndDate && dayNum(cur.saleEndDate) < todayN)
        warn("sale end in past on latest read", sku,
          name + " ended " + cur.saleEndDate + " read " + cur.readDate);
      if (cur.productUrl && !/^https?:\/\//.test(cur.productUrl))
        warn("product url not a url", sku, name + " " + cur.productUrl);
    });
    const latestRead = Object.values(current).map(r => r.readDate).sort().pop();
    if (latestRead && todayN - dayNum(latestRead) > 14)
      warn("product read stale over 14 days", sku, "latest " + latestRead);
    /* headline eligibility */
    if (eligible.length) {
      const best = Math.min(...eligible.map(n =>
        cents(current[n].priceCad)));
      if (p.headlinePriceCad != null && cents(p.headlinePriceCad) !== best)
        fault("headline not lowest proven delivered", sku,
          "headline listed " + p.headlinePriceCad +
          " best listed " + best / 100);
    }
    const lowestRow = rowInfo.find(r => r.lowest);
    if (p.headlineRetailer && rows.length && !lowestRow && anyInStock)
      fault("lowest mark missing", sku, "");
    if (lowestRow && p.headlineRetailer &&
        lowestRow.name.toLowerCase() !== p.headlineRetailer.toLowerCase())
      fault("lowest mark store vs headline", sku,
        lowestRow.name + " vs " + p.headlineRetailer);

    /* hidden ties + cheaper hidden stores */
    if (answer && p.headlinePriceCad != null) {
      const basis = eligible.map(n =>
        ({ n, amt: current[n].priceCad }));
      const head = cents(p.headlinePriceCad);
      basis.filter(x => cents(x.amt) === head).forEach(x => {
        if (!answerText.includes(x.n))
          fault("hidden headline tie", sku, x.n + " tied at " + x.amt);
      });
      const nextAmts = basis.map(x => cents(x.amt)).filter(a => a > head);
      if (nextAmts.length) {
        const next = Math.min(...nextAmts);
        basis.filter(x => cents(x.amt) === next).forEach(x => {
          if (!answerText.includes(x.n))
            fault("hidden next tie", sku, x.n + " next at " + x.amt);
        });
        const gapM = /\$([\d,]+\.\d{2}) more/.exec(answerText);
        if (gapM && cents(Number(gapM[1].replace(/,/g, ""))) !== next - head)
          fault("answer gap arithmetic", sku,
            "stated " + gapM[1] + " computed " + (next - head) / 100);
      }
    }

    /* per row checks */
    let prevKey = null;
    /* Visible store rows cap (Dec 11, 2026): top rows visible,
       remaining stores behind a count fold. */
    {
      const visRows = rowInfo.filter(r => {
        const f = r.row.closest("details.fold");
        return !f || f.hasAttribute("open");
      });
      if (visRows.length > 3)
        fault("store rows visible cap", sku, visRows.length + " visible of " + rowInfo.length);
      if (rowInfo.length > 3) {
        const summaries = Array.from(root.querySelectorAll("details.fold > summary"))
          .map(x => norm(x.textContent));
        if (!summaries.some(t => new RegExp("^See " + (rowInfo.length - 3) + " more stores?").test(t)))
          fault("store rows visible cap", sku,
            "no count fold for " + (rowInfo.length - 3) + " remaining stores");
      }
      /* One short terms line per visible row; detail folded. */
      visRows.forEach(r => {
        const notes = Array.from(r.row.querySelectorAll(".snote"))
          .filter(sn => { const f = sn.closest("details.fold"); return !f || f.hasAttribute("open"); })
          .filter(sn => !/^Sale ends/.test(norm(sn.textContent)));
        if (notes.length > 1)
          fault("store terms repeated", sku, r.name + " " + notes.length + " visible terms lines");
      });
    }
    rowInfo.forEach(r => {
      const rec = Object.keys(current).find(n =>
        n.toLowerCase() === r.name.toLowerCase());
      if (!rec) { fault("store row not in record", sku, r.name); return; }
      const cur = current[rec];
      const expectedRowPrice = cur.priceCad;
      if (r.price != null && cents(r.price) !== cents(expectedRowPrice))
        fault("store row price vs record", sku, rec + " row " + r.price + " record " + expectedRowPrice);
      /* Order: proven delivered ascending first, then unproven
         listed ascending (Dec 11, 2026). */
      if (r.price != null) {
        const key = [soldOutRecordOos(p, rec, cur) ? 1 : 0,
          cents(r.price)];
        if (prevKey && (key[0] < prevKey[0] ||
            (key[0] === prevKey[0] && key[1] < prevKey[1])))
          fault("store rows out of price order", sku, rec);
        prevKey = key;
      }
      /* was at or below price */
      const wasCell = r.cells.find(c => /^WAS/.test(c));
      const wasFig = wasCell ? figures(wasCell)[0] : null;
      if (wasFig != null && r.price != null && cents(wasFig) <= cents(r.price))
        fault("was at or below price", sku, rec + " was " + wasFig + " price " + r.price);
      if (cur.wasPriceCad != null && cents(cur.wasPriceCad) <= cents(cur.priceCad) &&
          wasFig != null)
        fault("stated was at or below price rendered", sku, rec);
      /* stale unmarked */
      const age = todayN - dayNum(cur.readDate);
      if (age > 7 && !r.stale)
        fault("stale read unmarked", sku, rec + " read " + cur.readDate);
      if (age <= 7 && r.stale)
        fault("fresh read marked stale", sku, rec + " read " + cur.readDate);
      /* expired sale end on card */
      r.row.querySelectorAll(".snote").forEach(sn => {
        if (/Sale ends/.test(sn.textContent)) {
          const d = parseDateText(sn.textContent);
          if (d != null && d < todayN)
            fault("expired sale end rendered", sku, rec + " " + norm(sn.textContent));
          if (cur.saleEndDate && dayNum(cur.saleEndDate) < todayN)
            fault("expired sale end rendered", sku, rec + " record " + cur.saleEndDate);
        }
      });
      /* delivered equal on card */
      r.row.querySelectorAll(".delivered-line").forEach(dl => {
        const f = figures(dl.textContent)[0];
        if (f != null && r.price != null && cents(f) === cents(r.price))
          fault("delivered equal line card", sku, rec + " " + norm(dl.textContent));
      });
      /* stock agreement */
      const recOos = soldOutRecordOos(p, rec, cur);
      if (!!recOos !== r.oos)
        fault("stock claim disagrees row", sku, rec);
      /* buy link: a sold out row carries no Buy */
      const buy = r.row.querySelector("a.buy-pill");
      if (cur.productUrl && !buy && !recOos)
        fault("buy link missing", sku, rec);
      if (buy && recOos)
        fault("sold out buy rendered", sku, rec);
      if (buy && !(buy.getAttribute("aria-label") || "").includes(rec) &&
          !buy.textContent.includes(rec))
        fault("buy link retailer mismatch", sku, norm(buy.textContent));
      /* sold out row link: the store name links to the recorded
         product page where the record holds one (Dec 18, 2026) */
      const nameLink = r.row.querySelector(".sname a");
      soldOutStoreLinkFindings({ oos: recOos,
        productUrl: cur.productUrl || null,
        nameHref: nameLink ? nameLink.getAttribute("href") : null })
        .forEach(f => fault(f.cls, sku, rec + " " + f.example));
    });
    {
      /* Stock state line (Dec 20, 2026): rendered rows and the
         crown against each row's latest read token, through the
         pure findings above. The crowned store is the one the
         rendered verdict store line names. Row and crown store
         names match the record case insensitively, the same
         matching the store row loop above uses, because the
         rendered names carry display case. The expected crown
         line is built from the record's own retailer name. */
      const recName = rendered => rendered == null ? null :
        Object.keys(current).find(n =>
          n.toLowerCase() === rendered.toLowerCase()) || null;
      const vsEl = root.querySelector(".verdict-store");
      const crownedStore = vsEl ? recName(textOf(vsEl)
        .replace(/\s*·\s*before tax$/, "")) : null;
      const crownRead = crownedStore ? current[crownedStore] : null;
      const crownLineEl = root.querySelector(".crown-stock-line");
      stockStateFindings({
        rows: rowInfo.map(r => {
          const rec = recName(r.name);
          const cur = rec ? current[rec] : null;
          return { name: rec || r.name,
            availability: cur ? (cur.availability || "") : "",
            stockIn: !!r.row.querySelector(".stock-line.stock-in"),
            stockOut: !!r.row.querySelector(".stock-line.stock-out"),
            hasBuy: !!r.row.querySelector("a.buy-pill") };
        }),
        crown: { store: crownedStore,
          availability: crownRead
            ? (crownRead.availability || "") : null,
          readDateText: crownRead
            ? fmtDateLint(crownRead.readDate) : null,
          lineText: crownLineEl ? textOf(crownLineEl) : null }
      }).forEach(f => fault(f.cls, sku, f.example));
    }

    /* box lines */
    if (box) {
      box.querySelectorAll(".delivered-line").forEach(dl => {
        const f = figures(dl.textContent)[0];
        if (f != null && bigFig != null && cents(f) === cents(bigFig) &&
            /^Delivered/.test(norm(dl.textContent)))
          fault("delivered equal line box", sku, norm(dl.textContent));
      });
      const saleLine = box.querySelector(".sale-end-line");
      if (saleLine) {
        const d = parseDateText(saleLine.textContent);
        if (d != null && d < todayN)
          fault("expired sale end rendered", sku, "box " + norm(saleLine.textContent));
      }
      /* price match forms */
      const boxText = textOf(box);
      if (/one-time price adjustment within 30 days if/i.test(boxText))
        fault("price match paragraph form", sku, boxText.slice(0, 120));
      /* Price match box line length (Dec 12, 2026): one short
         line, exclusions in the terms fold only, never a
         dangling exclusions below or exclusions apply tail. */
      box.querySelectorAll(".term-line").forEach(e => {
        const t = norm(e.textContent);
        if (/^Price match:/i.test(t) &&
            (t.length > 110 || /exclusions (below|apply)/i.test(t)))
          fault("price match line long", sku, t.slice(0, 140));
      });
      const feat = p.headlineRetailer ? current[p.headlineRetailer] : null;
      if (feat && p.headlineRetailer === "Golf Town") {
        const ending = Math.round((feat.priceCad % 1) * 100);
        if ((ending === 87 || ending === 92) && /Price match:/.test(boxText))
          fault("price match on final sale price", sku, feat.priceCad);
        if ((ending === 87 || ending === 92) && !/final sale/i.test(text))
          fault("final sale line missing", sku, feat.priceCad);
      }
      /* terms unnamed */
      box.querySelectorAll(".term-checked").forEach(tc => {
        const t = textOf(tc);
        if (!retailerNames.some(n => t.startsWith(n)))
          fault("terms line unnamed store", sku, t);
        const d = parseDateText(t);
        if (d != null && todayN - d > 45)
          fault("terms checked stale", sku, t);
      });
      /* savings bases: box vs featured card vs tile */
      const boxSaves = root.querySelector(".answer-fold .saves");
      const boxSaveFig = boxSaves ? (/Saves \$([\d,]+)/.exec(boxSaves.textContent) || [])[1] : null;
      if (boxSaves && /recorded high/i.test(boxSaves.textContent))
        fault("box saves recorded high basis", sku, norm(boxSaves.textContent));
      if (boxSaveFig && lowestRow) {
        const cardSaves = lowestRow.row.querySelector(".cell-saves");
        const cardFig = cardSaves ? figures(cardSaves.textContent)[0] : null;
        if (cardFig != null && Number(boxSaveFig.replace(/,/g, "")) !== Math.round(cardFig))
          fault("two savings bases box and card", sku,
            "box $" + boxSaveFig + " card $" + cardFig);
      }
      /* stock in box vs row */
      if (/Cheaper at .+, .*recorded out of stock/.test(boxText) && p.cheaperOosRetailer) {
        const r = rowInfo.find(x => x.name.toLowerCase() === p.cheaperOosRetailer.toLowerCase());
        if (r && !r.oos) fault("stock claim disagrees box and row", sku, p.cheaperOosRetailer);
      }
    }
    /* orphaned lines outside box and rows */
    root.querySelectorAll(".sale-end-line").forEach(el => {
      if (!el.closest(".price-box"))
        fault("orphaned sale end line", sku, norm(el.textContent));
    });
    root.querySelectorAll(".saves").forEach(el => {
      if (!el.closest(".answer-fold"))
        fault("orphaned saves line", sku, norm(el.textContent).slice(0, 80));
    });


    /* Visual additions (Dec 12, 2026): sticky Buy bar, savings
       percent chip and recorded low sparkline, each recomputed
       from the record. The featured store is recomputed here on
       the headline rule, lowest proven delivered among eligible
       current reads, ties to the most recent read then store
       name, otherwise lowest listed on the same tie rule. */
    {
      let featuredName = null, featuredDelivered = null;
      const featuredTie = name => {
        const cur = current[name], feat = current[featuredName];
        return cur.readDate > feat.readDate ||
          (cur.readDate === feat.readDate &&
            name.localeCompare(featuredName) < 0);
      };
      eligible.forEach(name => {
        if (!featuredName ||
            cents(current[name].priceCad) <
              cents(current[featuredName].priceCad) ||
            (cents(current[name].priceCad) ===
              cents(current[featuredName].priceCad) &&
              featuredTie(name))) {
          featuredName = name;
          featuredDelivered = delivered[name];
        }
      });
      const featuredCur = featuredName ? current[featuredName] : null;
      let featuredUrl = "";
      if (featuredName) {
        const storeReads = (p.reads || [])
          .map((r, idx) => ({ r, idx }))
          .filter(x => x.r.retailer === featuredName)
          .sort((a, b) => a.r.readDate === b.r.readDate
            ? b.idx - a.idx
            : (a.r.readDate < b.r.readDate ? 1 : -1));
        const withUrl = storeReads.find(x => x.r.productUrl);
        featuredUrl = (featuredCur && featuredCur.productUrl) ||
          (withUrl ? withUrl.r.productUrl : "");
      }
      /* Delivered tie layout figures (Dec 14, 2026). */
      {
        const panelDelivered = !!(featuredName &&
          featuredDelivered != null);
        const nextListed = eligible.filter(name =>
            name !== featuredName &&
            cents(current[name].priceCad) >= cents(bigFig))
            .map(name => current[name].priceCad)
            .sort((a, b) => cents(a) - cents(b))[0];
        const rivals = nextListed == null ? [] : eligible.filter(
          name => name !== featuredName &&
            cents(current[name].priceCad) === cents(nextListed));
        const gapCents = nextListed == null ? null
          : cents(nextListed) - cents(bigFig);
        const cheaperUnproven = [];
        const qualifies = !!(rivals.length && gapCents < 100);
        const orderedNames = rowInfo.map(r =>
          Object.keys(current).find(n =>
            n.toLowerCase() === r.name.toLowerCase()) || r.name);
        const wasGroups = [], wasByCents = {};
        orderedNames.forEach(name => {
          const cur = current[name];
          if (!cur || cur.wasPriceCad == null ||
              cents(cur.wasPriceCad) <= cents(cur.priceCad)) return;
          const key = String(cents(cur.wasPriceCad));
          if (!wasByCents[key]) {
            wasByCents[key] = { was: cur.wasPriceCad, names: [] };
            wasGroups.push(wasByCents[key]);
          }
          wasByCents[key].names.push(name);
        });
        const expected = {
          qualifies, headline: bigFig, featured: featuredName,
          rivals, gapCents,
          cheaperOos: crownCheaperOos(p),
          cheaperUnprovenCount: cheaperUnproven.length,
          rows: orderedNames.map(name => ({
            retailer: name,
            listed: current[name] ? current[name].priceCad : null,
            delivered: delivered[name]
          })),
          wasGroups
        };
        const dtRows = Array.from(root.querySelectorAll(".dt-row"));
        const storeSection = root.querySelector(
          'section[aria-label="Prices by store"]');
        const sectionHtml = storeSection ? storeSection.innerHTML : "";
        const dividerAt = sectionHtml.indexOf("dt-divider");
        const firstUnprovenAt = sectionHtml.indexOf("dt-unproven");
        const rendered = {
          hasBox: !!root.querySelector(".price-box.delivered-tie-box"),
          verdictText: textOf(root.querySelector(".dt-verdict")),
          dividerBeforeFirstUnproven: dividerAt >= 0 &&
            (firstUnprovenAt < 0 || dividerAt < firstUnprovenAt),
          mainBuyCount: root.querySelectorAll(
            ".price-box.delivered-tie-box .buy-btn").length,
          rows: dtRows.map(row => {
            const priceEl = row.querySelector(".cell-low, .cell-price");
            const action = row.querySelector("a.buy-pill");
            return {
              retailer: textOf(row.querySelector(".sname")),
              text: textOf(row),
              price: priceEl ? figures(priceEl.textContent)[0] : null,
              actionText: action ? norm(action.textContent) : "",
              lowest: !!row.querySelector(".cell-low"),
              tie: !!row.querySelector(".tied-tag"),
              unprovenClass: row.classList.contains("dt-online-unproven")
            };
          }),
          wasText: textOf(root.querySelector(".dt-was-line"))
        };
        const dtFaults = deliveredTieFaults(expected, rendered);
        dtFaults.layout.forEach(msg =>
          fault("delivered tie layout missing", sku, msg));
        dtFaults.verdict.forEach(msg =>
          fault("delivered tie verdict arithmetic", sku, msg));
        dtFaults.unproven.forEach(msg =>
          fault("delivered tie unproven ranked", sku, msg));
        dtFaults.rows.forEach(msg =>
          fault("delivered tie row figures", sku, msg));
        const histSec = root.querySelector(
          'section[aria-label="Price history"]');
        const cvFaults = conditionalVerdictFaults({
          soldOutEverywhere: !anyInStock,
          rivals, gapCents, nextAmount: nextListed,
          headline: bigFig, featured: featuredName,
          featuredDelivered,
          singleCrown: Object.keys(soldOutLatest(p)).length === 1 &&
            anyInStock && bigFig != null
        }, {
          hasVerdict: !!root.querySelector(".price-box .dt-verdict"),
          hasSingleCrown: !!root.querySelector(
            ".price-box.single-crown"),
          verdictText: textOf(root.querySelector(".dt-verdict")),
          foldLabel: norm(textOf(root.querySelector(
            "details.answer-fold > summary"))),
          emailLabel: norm(textOf(root.querySelector(
            ".product-watch summary"))),
          notesText: textOf(root.querySelector(
            'section[aria-label="Product facts"]')),
          historySummary: textOf(root.querySelector(
            ".ph-summary-dates")),
          historyHeading: histSec
            ? norm(textOf(histSec.querySelector("h2"))) : ""
        });
        cvFaults.presence.forEach(msg =>
          fault("conditional verdict presence", sku, msg));
        cvFaults.delivered.forEach(msg =>
          fault("conditional verdict delivered repeat", sku, msg));
        cvFaults.trivial.forEach(msg =>
          fault("conditional verdict trivial gap", sku, msg));
        cvFaults.fold.forEach(msg =>
          fault("product top fold label", sku, msg));
        cvFaults.notes.forEach(msg =>
          fault("notes fold label repeat", sku, msg));
        cvFaults.history.forEach(msg =>
          fault("history summary repeat", sku, msg));
      }
      /* Sticky bar: exactly once where priced with a featured
         Buy link, never elsewhere, hidden by default, price,
         retailer and href matching the price box exactly. */
      const stickyEligible = !!(p.headlinePriceCad != null &&
        featuredName && featuredUrl &&
        !soldOutRecordOos(p, featuredName, current[featuredName]));
      const bars = Array.from(new Set([
        ...root.querySelectorAll(".sticky-buy"),
        ...root.querySelectorAll("[data-sticky-buy]")]));
      visualCounts.sticky += bars.length;
      if (stickyEligible) visualExpected.sticky++;
      if (bars.length !== (stickyEligible ? 1 : 0))
        fault("sticky bar overlap safe area", sku,
          bars.length + " sticky bars, eligible " + stickyEligible +
          " featured " + (featuredName || "none"));
      else if (bars.length === 1) {
        const bar = bars[0];
        if (!bar.hasAttribute("hidden") ||
            bar.classList.contains("show"))
          fault("sticky bar overlap safe area", sku,
            "sticky bar not hidden by default");
        const barBtn = bar.querySelector(".sticky-buy-btn");
        const boxBtn = root.querySelector(".featured-row .buy-pill") ||
          root.querySelector(".price-box .buy-btn");
        if (!barBtn || !boxBtn ||
            barBtn.getAttribute("href") !== boxBtn.getAttribute("href"))
          fault("sticky bar overlap safe area", sku,
            "sticky Buy href " +
            (barBtn ? barBtn.getAttribute("href") : "none") +
            " vs price box " +
            (boxBtn ? boxBtn.getAttribute("href") : "none"));
        if (barBtn && norm(barBtn.textContent) !==
            "Buy at " + featuredName)
          fault("sticky bar overlap safe area", sku,
            "sticky Buy label " + norm(barBtn.textContent) +
            " vs featured " + featuredName);
        const barStore = textOf(bar.querySelector(".sticky-buy-store"));
        if (!barStore.endsWith(featuredName))
          fault("sticky bar overlap safe area", sku,
            "sticky store " + barStore + " vs featured " + featuredName);
        const barFig = figures(
          textOf(bar.querySelector(".sticky-buy-price")))[0];
        if (barFig == null || bigFig == null ||
            cents(barFig) !== cents(bigFig))
          fault("sticky bar overlap safe area", sku,
            "sticky price " + barFig + " vs price box " + bigFig);
        if (!norm(bar.getAttribute("aria-label")))
          fault("sticky bar overlap safe area", sku,
            "sticky bar carries no aria label");
      }
      /* Percent chip: only beside the saves line, one per page,
         percent round saving over stated was times 100, stated
         was basis only. The featured saving mirrors the store
         card basis, stated was above price else recorded high,
         and the chip expectation refuses the recorded basis. */
      let featuredSaving = 0;
      const statedWas = featuredCur ? featuredCur.wasPriceCad : null;
      if (featuredCur) {
        let basis = (statedWas != null &&
          cents(statedWas) > cents(featuredCur.priceCad))
          ? statedWas : null;
        if (basis == null) (p.reads || []).forEach(r => {
          if (r.retailer === featuredName && r !== featuredCur &&
              r.priceCad != null && (basis == null || r.priceCad > basis))
            basis = r.priceCad;
        });
        featuredSaving = (basis != null &&
          basis > featuredCur.priceCad)
          ? Math.round((basis - featuredCur.priceCad) * 100) / 100 : 0;
      }
      const expectedPct = savingsChipExpected({
        isDrop: p.isDrop, featuredSaving, statedWas,
        featuredPrice: featuredCur ? featuredCur.priceCad : null });
      const chips = Array.from(root.querySelectorAll(".saves-pct"));
      visualCounts.chip += chips.length;
      if (expectedPct != null) visualExpected.chip++;
      if (chips.length !== (expectedPct != null ? 1 : 0))
        fault("savings percent chip arithmetic", sku,
          chips.length + " percent chips, expected " +
          (expectedPct == null ? "none" : expectedPct + "% off") +
          " saving " + featuredSaving + " stated was " + statedWas +
          " isDrop " + !!p.isDrop);
      else if (chips.length === 1) {
        const chip = chips[0];
        if (norm(chip.textContent) !== expectedPct + "% off")
          fault("savings percent chip arithmetic", sku,
            "chip " + norm(chip.textContent) + " expected " +
            expectedPct + "% off from saving " + featuredSaving +
            " over stated was " + statedWas);
        const savesLine = chip.closest(".saves");
        if (!savesLine || !chip.closest(".answer-fold") ||
            !/^Saves \$[\d,]+ against the was price\./
              .test(norm(savesLine.textContent)))
          fault("savings percent chip arithmetic", sku,
            "chip not beside the folded saves line: " +
            norm(savesLine ? savesLine.textContent : "no saves line"));
      }
      const pctOffCount = (norm(root.textContent)
        .match(/\d+% off/g) || []).length;
      if (pctOffCount !== chips.length)
        fault("savings percent chip arithmetic", sku,
          pctOffCount + " percent off claims vs " + chips.length +
          " chips");
      /* History graph: renders exactly where the lowest listed
         range moved across at least two dates, visible without
         a tap, points, path, markers, labels and aria exact
         against the record, endpoint now at latest priced read
         equal to headline lowest listed. */
      const sparkExp = sparklineExpected(p.reads || []);
      const sparks = Array.from(root.querySelectorAll(".ph-spark"));
      visualCounts.sparkline += sparks.length;
      if (sparkExp.eligible) visualExpected.sparkline++;
      if (sparks.length !== (sparkExp.eligible ? 1 : 0))
        fault("sparkline data exact", sku,
          sparks.length + " history graphs, lowest listed range " +
          (sparkExp.eligible ? "moved" : "flat") +
          " across " + sparkExp.series.length + " dates");
      else if (sparks.length === 1) {
        const spark = sparks[0];
        if (spark.closest("details"))
          fault("sparkline data exact", sku,
            "history graph sits inside a fold, not visible");
        const summary = norm(textOf(
          root.querySelector(".ph-summary-dates")));
        if (summary)
          fault("sparkline summary repeat", sku,
            "summary sentence stands: " + summary);
        if (spark.querySelector(".ph-spark-label"))
          fault("sparkline summary repeat", sku,
            "history graph prose label repeats the summary");
        const endEls = Array.from(
          spark.querySelectorAll(".ph-spark-ends span"));
        const ends = endEls.map(el => norm(textOf(el)));
        if (JSON.stringify(ends) !== JSON.stringify(sparkExp.ends))
          fault("sparkline data exact", sku,
            "labels " + ends.join(" | ") +
            " expected " + sparkExp.ends.join(" | "));
        const lowEl = spark.querySelector(".ph-spark-low");
        if (sparkExp.lowShown) {
          const left = lowEl
            ? (lowEl.getAttribute("style") || "") : "";
          if (!lowEl || left.indexOf(
              "left:" + sparkExp.lowPct + "%") === -1)
            fault("sparkline data exact", sku,
              "low label position " + left +
              " expected left:" + sparkExp.lowPct + "%");
        } else if (lowEl)
          fault("sparkline data exact", sku,
            "low label stands where low is start or now");
        const label = ends.join(" to ");
        if (/price drop/i.test(label))
          fault("sparkline data exact", sku,
            "history graph label claims a price drop: " + label);
        const svg = spark.querySelector("svg.ph-spark-svg");
        if (!svg)
          fault("sparkline data exact", sku, "no history graph svg");
        else {
          if (Number(svg.getAttribute("data-points")) !==
              sparkExp.series.length)
            fault("sparkline data exact", sku,
              "data-points " + svg.getAttribute("data-points") +
              " expected " + sparkExp.series.length);
          const aria = norm(svg.getAttribute("aria-label"));
          const expectedAria = sparkExp.label +
            " Step line of the lowest listed price by read date," +
            " each store carried to its next read.";
          if (aria !== expectedAria)
            fault("sparkline data exact", sku,
              "aria label " + aria + " expected " + expectedAria);
          const pathEl = svg.querySelector("path");
          if (!pathEl || pathEl.getAttribute("d") !== sparkExp.path)
            fault("sparkline data exact", sku,
              "path " + (pathEl ? pathEl.getAttribute("d") : "none") +
              " expected " + sparkExp.path);
          const markerXs = Array.from(
            svg.querySelectorAll('line[stroke="#C8102E"]'))
            .map(l => Number(l.getAttribute("x1")).toFixed(1));
          if (JSON.stringify(markerXs) !==
              JSON.stringify(sparkExp.markers))
            fault("sparkline data exact", sku,
              "low markers " + markerXs.join(",") + " expected " +
              sparkExp.markers.join(","));
          const nowXs = Array.from(
            svg.querySelectorAll('line[stroke="#0B382B"][stroke-width="3"]'))
            .map(l => Number(l.getAttribute("x1")).toFixed(1));
          if (JSON.stringify(nowXs) !==
              JSON.stringify([sparkExp.nowMarker]))
            fault("history graph current endpoint", sku,
              "now marker " + nowXs.join(",") + " expected " +
              sparkExp.nowMarker);
          const histSec = root.querySelector(
            'section[aria-label="Price history"]');
          historyEndpointFaults(sparkExp, p.headlinePriceCad, {
            sparkCount: sparks.length, ends, aria,
            heading: histSec
              ? norm(textOf(histSec.querySelector("h2"))) : ""
          }).forEach(msg =>
            fault("history graph current endpoint", sku, msg));
        }
      } else {
        historyEndpointFaults(sparkExp, p.headlinePriceCad,
          { sparkCount: sparks.length }).forEach(msg =>
          fault("history graph current endpoint", sku, msg));
      }
      /* History detail winner A: changes table only, one graph,
         rows, zero line, tracked line and all checks exact. */
      {
        const histSec = root.querySelector(
          'section[aria-label="Price history"]');
        const scope = histSec || root;
        const changeLis = Array.from(
          scope.querySelectorAll(".ph-changes li"));
        const foldLabels = Array.from(
          scope.querySelectorAll("details.fold > summary"))
          .map(x => norm(textOf(x)));
        historyDetailFaults(
          historyDetailExpected(p.reads || []), {
            detailPresent: !!histSec,
            chartCount: scope.querySelectorAll(".ph-chart").length,
            legendCount: scope.querySelectorAll(".ph-legend").length,
            recordedHead: Array.from(
              scope.querySelectorAll("h3.history-head"))
              .some(h => norm(textOf(h)) === "Recorded prices"),
            graphCount: scope.querySelectorAll("svg").length,
            rows: changeLis.map(li => norm(textOf(li))),
            dirs: changeLis.map(li => {
              const v = li.querySelector(".ph-v");
              return v && v.classList.contains("ph-down")
                ? "ph-down"
                : v && v.classList.contains("ph-up")
                  ? "ph-up" : "none";
            }),
            arias: changeLis.map(li =>
              norm(li.getAttribute("aria-label"))),
            zeroLine: norm(textOf(scope.querySelector(".ph-none"))),
            tracked: norm(textOf(
              scope.querySelector(".ph-tracked"))),
            checksCount:
              scope.querySelectorAll(".ph-checks li").length,
            foldLabel: foldLabels.find(t =>
              /price history detail/i.test(t)) || ""
          }).forEach(msg =>
            fault("history detail duplicate chart", sku, msg));
      }
    }


    /* Whole product page audit checks (Dec 14, 2026). */
    {
      const h1s = root.querySelectorAll("h1.product-title");
      if (h1s.length !== 1)
        fault("whole page h1 missing", sku, h1s.length + " h1 titles");
      const crownEl = root.querySelector(".featured-row");
      const crownText = crownEl ? norm(textOf(crownEl)) : "";
      const storeCount = root.querySelectorAll(
        ".r-row:not(.r-head)").length;
      /* The only store label may stand in the featured row or,
         since the Dec 18, 2026 single crown, in the crown box
         kicker, which is where the in stock one store form
         carries it after the row dedupe. */
      if (storeCount === 1 && crownEl &&
          !/Only store read/.test(crownText)) {
        const priceBoxEl = root.querySelector(".price-box");
        if (!priceBoxEl ||
            !/only store read/i.test(textOf(priceBoxEl)))
          fault("whole page only store unlabelled", sku, crownText.slice(0, 100));
      }
      /* A verdict must carry the Buy when the featured store
         has one to carry; a featured row with no product
         address has no Buy anywhere, so its crown has none
         either (Wilson Profile SGI form). */
      const verdictEl = root.querySelector(".price-box .dt-verdict");
      if (verdictEl && !verdictEl.querySelector("a.buy-btn, a.verdict-buy") &&
          crownEl && crownEl.querySelector("a.buy-pill"))
        fault("whole page verdict buy missing", sku, norm(textOf(verdictEl)).slice(0, 100));
      const watchText = norm(textOf(root.querySelector(".product-watch")));
      if (watchText && !/recorded low of \$/.test(watchText))
        fault("whole page watch trigger undefined", sku, watchText.slice(0, 100));
      const verifyEl = root.querySelector(".verify-line");
      const relatedEl = root.querySelector(".related-block");
      if (verifyEl && relatedEl &&
          (verifyEl.compareDocumentPosition(relatedEl) &
            2))
        fault("whole page verify after related", sku, "");
      root.querySelectorAll(".related-more a").forEach(a => {
        const want = "/shop/" + p.category.toLowerCase()
          .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + "/";
        if ((a.getAttribute("href") || "") !== want ||
            !new RegExp("^See all " + p.category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
              " in Shop$").test(norm(a.textContent)))
          fault("see all category link wrong", sku,
            norm(a.textContent) + " href " + a.getAttribute("href") +
            " want " + want);
      });
      const deadSet = globalThis.__DROPS_DEAD_SKUS || new Set();
      root.querySelectorAll("a.related-tile").forEach(a => {
        const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
        if (!m) return;
        const tSku = decodeURIComponent(m[1]);
        if (deadSet.has(tSku))
          fault("whole page related dead photo", sku, tSku);
        const t = bySku[tSku];
        if (t && audienceMap[tSku] &&
            audienceMap[tSku] !== (audienceMap[sku] || null))
          fault("whole page related audience unproven", sku,
            tSku + " " + audienceMap[tSku] + " vs host " +
            (audienceMap[sku] || "unstated"));
        if (t && !relatedExtraEligible(p, t))
          fault("whole page related hand mismatch", sku, tSku);
        const meta = norm(textOf(a.querySelector(".related-meta")));
        const savesEl = a.querySelector(".related-saves");
        if (savesEl && t && t.headlineReadDate &&
            dayNum(TODAY) - dayNum(t.headlineReadDate) > 7)
          fault("whole page stale saves tile", sku, tSku);
      });
      const sparkEnds = Array.from(root.querySelectorAll(
        ".ph-spark-ends span")).map(el => norm(textOf(el)));
      sparkEnds.forEach(t => {
        if (!/ at .+ \u00b7 /.test(t) && !/ at .+ · /.test(t))
          fault("whole page spark store unnamed", sku, t);
      });
      const toggle = root.querySelector("[data-checks-toggle]");
      if (toggle && !/\(\d+\)/.test(norm(toggle.textContent)))
        fault("whole page checks count missing", sku,
          norm(toggle.textContent));
      root.querySelectorAll(".dt-row").forEach(row => {
        if (!/Read [A-Z][a-z]{2} \d/.test(norm(textOf(row))))
          fault("whole page row date missing", sku,
            norm(textOf(row)).slice(0, 100));
      });
      if (root.querySelector(".answer-fold .photo-credit"))
        fault("whole page photo credit buried", sku, "");
      const buildInFold = root.querySelector(
        ".answer-fold .build-line, .answer-fold [class*=build]");
      if (buildInFold)
        fault("whole page build line buried", sku, "");
    }
    /* Deferred sample winner A per product Dec 14, 2026. */
    {
      if (root.querySelector('section[aria-label="Notes"]') ||
          Array.from(root.querySelectorAll(".notes-text")).some(n =>
            n.tagName !== "LI" && !n.classList.contains("not-stated-plain") &&
            norm(n.textContent).length > 160))
        fault("notes wall paragraph", sku, "Notes wall form stands");
      const factsSec = root.querySelector(
        'section[aria-label="Product facts"]');
      if (factsSec) {
        const visibleFacts = Array.from(factsSec.querySelectorAll(
          ".product-facts-list .product-fact"))
          .filter(li => !li.closest("details.fold"));
        const foldedFacts = Array.from(factsSec.querySelectorAll(
          ".facts-more-fold .product-fact"));
        notesFactTopFourFindings({
          visible: visibleFacts.map(li => norm(textOf(li))) })
          .forEach(f => fault(f.cls, sku, f.example));
        const moreSummary = norm(textOf(factsSec.querySelector(
          ".facts-more-fold > summary")));
        if (foldedFacts.length &&
            moreSummary !== "See " + foldedFacts.length + " more facts")
          fault("notes fact lost", sku,
            "more facts label " + moreSummary + " for " +
            foldedFacts.length + " folded");
        if (!foldedFacts.length && moreSummary)
          fault("notes fact lost", sku, "empty more facts fold");
        const recordText = norm((p.notes || "") + " " +
          ((p.details && p.details.included) || []).join(" ")).toLowerCase();
        factsSec.querySelectorAll(".product-fact").forEach(li => {
          const fact = norm(li.textContent)
            .replace(/^Not included:\s*/i, "").toLowerCase()
            .replace(/\$(\d),(\d)/g, "$$$1$2");
          const tokens = fact.match(/[a-z0-9]+/g) || [];
          const missing = tokens.filter(t => !recordText.includes(t));
          if (tokens.length && missing.length > Math.max(1, tokens.length / 4))
            fault("notes fact rewritten", sku,
              norm(li.textContent).slice(0, 90));
          if (/^(lace|boa) closure$/i.test(norm(li.textContent)) &&
              !recordText.includes(norm(li.textContent).toLowerCase()))
            fault("closure label unproven", sku, norm(li.textContent));
        });
      }
      const shipFold = root.querySelector(".shipping-returns-fold");
      const pricesSec = root.querySelector(
        'section[aria-label="Prices by store"]');
      if (shipFold && shipFold.closest(".answer-fold"))
        fault("terms nested fold", sku, "shipping fold inside answer");
      if (pricesSec && p.headlinePriceCad != null && !shipFold)
        fault("terms tap count", sku, "no shipping and returns fold");
      if (shipFold && norm(textOf(shipFold.querySelector("summary"))) !==
          "Shipping and returns")
        fault("terms tap count", sku,
          norm(textOf(shipFold.querySelector("summary"))));
      root.querySelectorAll(
        ".product-photo img, .related-photo img, .tile-photo img")
        .forEach(img => {
          if (!img.getAttribute("width") || !img.getAttribute("height"))
            fault("image dimensions missing", sku,
              img.getAttribute("src") || "");
          if (!img.getAttribute("srcset") || !img.getAttribute("sizes"))
            fault("image srcset missing", sku,
              img.getAttribute("src") || "");
        });
      root.querySelectorAll(".related-grid").forEach(grid => {
        let lastDist = -1;
        grid.querySelectorAll("a.related-tile").forEach(a => {
          const m = /\/product\/([^/?#]+)/.exec(
            a.getAttribute("href") || "");
          const t = m ? bySku[decodeURIComponent(m[1])] : null;
          const basis = norm(textOf(a.querySelector(".related-basis")));
          const delivered = norm(textOf(
            a.querySelector(".related-delivered")));
          if (!t || basis !== "Listed at " + t.headlineRetailer ||
              !delivered)
            fault("related tile basis missing", sku,
              (t ? t.skuId : "?") + " basis " + basis);
          if (t) {
            const wantDelivered = t.headlineDeliveredCad != null
              ? moneyLint(t.headlineDeliveredCad) + " delivered"
              : "Delivered not proven";
            if (delivered !== wantDelivered)
              fault("related tile delivered wrong", sku,
                t.skuId + " tile " + delivered + " want " + wantDelivered);
            if (p.headlinePriceCad != null &&
                t.headlinePriceCad != null) {
              const dist = Math.abs(
                t.headlinePriceCad - p.headlinePriceCad);
              if (dist + 0.001 < lastDist)
                fault("related order not nearest", sku,
                  t.skuId + " distance " + dist.toFixed(2) +
                  " after " + lastDist.toFixed(2));
              lastDist = Math.max(lastDist, dist);
            }
          }
        });
      });
    }

    /* Empty sections never render in any state (Dec 11, 2026):
       an empty or none wording card faults inside a fold too, and
       a visible one faults again as visible empty section. Notes
       segments carrying only none wording fault the same way. */
    const noneWording = t => /^(none|none stated|none noted|none recorded|nothing stated|nothing noted|not stated|not noted|not recorded|no exclusions stated|n\/a|na)\.?$/i.test(norm(t));
    const openListObs = { cards: [], lines: [] };
    const pageHasFactsFold = !!root.querySelector(
      "section.product-facts details.fold");
    root.querySelectorAll(".read-card").forEach(card => {
      const name = textOf(card.querySelector(".rname"));
      const body = textOf(card).replace(name, "").trim();
      if (!body || noneWording(body)) {
        fault("empty feature section", sku, name + ": " + body);
        const fold = card.closest("details.fold");
        if (!fold || fold.hasAttribute("open"))
          fault("visible empty section", sku, name + ": " + body);
      }
      if (/^NOT STATED$/i.test(name))
        openListObs.cards.push(body.slice(0, 90));
    });
    root.querySelectorAll(".notes-text").forEach(n => {
      const m = /^(Not included|Not stated):\s*(.+)$/i.exec(norm(n.textContent));
      if (m && noneWording(m[2])) {
        fault("empty feature section", sku, norm(n.textContent).slice(0, 90));
        const fold = n.closest("details.fold");
        if (!fold || fold.hasAttribute("open"))
          fault("visible empty section", sku, norm(n.textContent).slice(0, 90));
      }
      if (m && /^Not stated$/i.test(m[1])) {
        const fold = n.closest("details.fold");
        openListObs.lines.push({
          text: norm(n.textContent).slice(0, 90),
          itemCount: m[2].split(/[;,]/)
            .filter(x => x.trim()).length,
          inClosedFold: !!fold && !fold.hasAttribute("open"),
          pageHasFactsFold });
      }
    });
    /* Not stated open list (Dec 11, 2026, amended Dec 18, 2026
       under the parent ruling): the Dec 18 form lets the
       labelled line stand visible on a page with no facts fold;
       the pure findings hold the old forms at full strength. */
    notStatedOpenListFindings(openListObs)
      .forEach(f => fault(f.cls, sku, f.example));
    /* Not Stated display (Dec 11, 2026): real not stated details
       collapse to one folded line naming the count, list behind
       the tap. The fold summary carries the count. */
    if (p.details && p.details.notStated && !noneWording(p.details.notStated)) {
      const items = p.details.notStated.split(";").map(x => x.trim()).filter(Boolean);
      const summaries = Array.from(root.querySelectorAll("details.fold > summary"))
        .map(x => norm(x.textContent));
      const countLine = summaries.find(t =>
        new RegExp("^" + items.length + " details? not stated").test(t));
      if (!countLine)
        fault("not stated count line missing", sku,
          items.length + " items, summaries: " + summaries.join(" | ").slice(0, 120));
    }
    const featSrc = textOf(root.querySelector(".feat-src"));
    if (p.details && featSrc) {
      const lines = (p.details.included || []).join(" ") + " " +
        (p.details.notIncluded || "") + " " + (p.details.notStated || "");
      retailerNames.forEach(n => {
        if (n !== p.details.sourceRetailer &&
            lines.toLowerCase().includes(n.toLowerCase()) &&
            !featSrc.includes(n))
          fault("feature source disagreement", sku,
            "lines name " + n + ", source line: " + featSrc);
      });
      if (p.details.sourceRetailer && !featSrc.includes(p.details.sourceRetailer))
        fault("feature source unnamed", sku, featSrc);
    }
    /* Mixed feature source (Dec 12, 2026): a visible fact
       naming a retailer other than the stated facts source
       faults even when the folded source line discloses the
       second store, because the visible line attributes the
       fact to the stated source alone. The visible stated
       facts line, the folded source line lead and the record
       source must all name the same retailer; any disagreement
       among them is one facts block source mismatch fault. */
    if (p.details) {
      const statedSource = p.details.sourceRetailer || null;
      const seenMixed = new Set();
      root.querySelectorAll(".feat-visible li").forEach(li => {
        const fold = li.closest("details:not([open])");
        if (fold) return;
        const factText = textOf(li);
        retailerNamesInText(factText, retailerNames)
          .filter(n => n !== statedSource)
          .forEach(n => {
            const key = n + "|" + factText;
            if (seenMixed.has(key)) return;
            seenMixed.add(key);
            fault("mixed feature source", sku,
              "visible fact names " + n + ", stated facts source " +
              (statedSource || "none") + ": " + factText.slice(0, 90));
          });
      });
      const featSection = root.querySelector(
        'section[aria-label="Features"]');
      let visibleSource = null;
      if (featSection) {
        for (const el of featSection.querySelectorAll(".fold-note")) {
          const fold = el.closest("details:not([open])");
          if (fold) continue;
          visibleSource = statedFactsSourceOf(textOf(el));
          if (visibleSource) break;
        }
      }
      if (featSection) {
        const sourceLineEl = Array.from(
          featSection.querySelectorAll(".fold-note"))
          .find(el => !el.closest("details:not([open])") &&
            /^(Facts:|\d+ stated facts? from)/i.test(norm(textOf(el))));
        if (sourceLineEl) {
          const lineFault = sourceLineLengthFault(norm(textOf(sourceLineEl)));
          if (lineFault) fault("source line length", sku, lineFault);
        }
      }
      const leadSource = featSrc
        ? featureSourceLeadOf(featSrc, retailerNames) : null;
      const mismatch = [];
      if (visibleSource && statedSource &&
          visibleSource !== statedSource)
        mismatch.push("visible stated facts from " + visibleSource +
          ", record source " + statedSource);
      if (leadSource && statedSource && leadSource !== statedSource)
        mismatch.push("facts block source line leads " + leadSource +
          ", record source " + statedSource);
      if (visibleSource && leadSource && visibleSource !== leadSource)
        mismatch.push("visible stated facts from " + visibleSource +
          ", facts block source line leads " + leadSource);
      if (mismatch.length)
        fault("mixed feature source", sku, mismatch.join("; "));
    }
    /* notes process wording */
    root.querySelectorAll(".notes-text").forEach(n => {
      if (/\b(Added|anchor|as listed|verify)\b/.test(n.textContent))
        fault("process wording in notes", sku, norm(n.textContent).slice(0, 90));
    });

    {
      /* Visible labels only: with the builder CSS form verified
         at site level the per row labels are visually hidden on
         phone and display none on desktop, so the one header
         row is the only visible label set. Without that form
         the per row labels stand visible and repeat. An empty
         labelled cell faults either way, the cell itself is
         visible under the header. */
      root.querySelectorAll(".ruled:not(.scorecard)").forEach(table => {
        const storeRows = Array.from(table.querySelectorAll(".r-row"));
        if (!storeRows.length) return;
        const headers = Array.from(table.children)
          .filter(el => el.classList.contains("r-head"));
        if (headers.length !== 1)
          fault("store row labels repeated", sku,
            headers.length + " visible store header rows, expected one");
        const labelledRows = storeRows.filter(row =>
          row.querySelector(".rlabel"));
        if (!storeLabelsHiddenForm && labelledRows.length > 1)
          fault("store row labels repeated", sku,
            labelledRows.length + " store rows repeat column labels");
        storeRows.forEach(row => {
          row.querySelectorAll(".r-cell").forEach(cell => {
            const label = norm(textOf(cell.querySelector(".rlabel")));
            const body = norm(textOf(cell)).replace(label, "").trim();
            if (label && !body)
              fault("store row labels repeated", sku,
                "empty labelled store cell " + label);
          });
        });
      });
    }
    root.querySelectorAll(".related-grid").forEach(grid => {
      const tiles = Array.from(grid.querySelectorAll("a.related-tile"));
      const orphans = tiles.filter(a =>
        a.classList.contains("related-tile--orphan")).length;
      const orphanFault = relatedGridOrphanFault(
        tiles.length, orphans, relatedCssSpansOdd);
      if (orphanFault)
        fault("related grid orphan", sku, orphanFault);
      if (orphans && !tiles[tiles.length - 1]
          .classList.contains("related-tile--orphan"))
        fault("related grid orphan", sku,
          "orphan tile is not the last related tile");
    });
    /* Shopper effort: repeated visible terms text share. The
       same shipping or returns line printed row after row is
       effort with no information. Cap 5 percent of visible text. */
    {
      const clone = root.cloneNode(true);
      clone.querySelectorAll("details.fold:not([open]) .fold-body").forEach(e => e.remove());
      const visLen = norm(clone.textContent).length || 1;
      const lines = Array.from(root.querySelectorAll(".snote,.delivered-line"))
        .filter(e => { const f = e.closest("details.fold"); return !f || f.hasAttribute("open"); })
        .map(e => norm(e.textContent)).filter(Boolean);
      const seen = {}; let dupChars = 0;
      lines.forEach(l => { if (seen[l]) dupChars += l.length; else seen[l] = 1; });
      if (dupChars / visLen > 0.05)
        fault("repeated text share", sku,
          Math.round(dupChars / visLen * 1000) / 10 + "% repeated terms text");
    }
    if (/retailer own (page|store)/.test(norm(root.textContent)))
      fault("retailer own grammar", sku, "retailer own without possessive");
    /* Lowest note truth + empty WAS column + stale headline */
    {
      const note = textOf(root.querySelector(".lowest-note"));
      if (note && !proven.length &&
          /Lowest is the lowest delivered/.test(note))
        fault("lowest note false", sku, note.slice(0, 90));
      const wasCells = Array.from(root.querySelectorAll(".r-cell"))
        .filter(c => /^WAS/.test(textOf(c)));
      if (wasCells.length && wasCells.every(c => !figures(c.textContent).length))
        fault("empty was column", sku, wasCells.length + " blank WAS cells");
      if (p.headlineRetailer && current[p.headlineRetailer] &&
          todayN - dayNum(current[p.headlineRetailer].readDate) > 7) {
        if (!/Stale read/.test(root.textContent))
          fault("stale headline unmarked", sku,
            p.headlineRetailer + " read " + current[p.headlineRetailer].readDate);
      }
    }
    /* Quantum page pass: headline date prominence, buy label,
       terms line length. */
    {
      const head = p.headlineRetailer && current[p.headlineRetailer];
      if (head && todayN - dayNum(head.readDate) > 3) {
        const fresher = Object.values(current).some(r => r.readDate > head.readDate);
        if (fresher && !/Fresher reads below/.test(root.textContent))
          fault("headline date prominence missing", sku,
            p.headlineRetailer + " read " + head.readDate);
      }
      root.querySelectorAll(".buy-pill").forEach(a => {
        const label = norm(a.textContent);
        const checkShipping = label === "Check shipping" &&
          a.classList.contains("dt-check") &&
          !!a.closest(".dt-unproven");
        if (label !== "Buy" && !checkShipping)
          fault("buy button word stacked", sku, label);
      });
      root.querySelectorAll(".terms-line").forEach(e => {
        const t = norm(e.textContent);
        if (t.length > 48 || /Returns:/.test(t))
          fault("store terms line long", sku, t.slice(0, 80));
      });
    }
    if (!root.querySelector(".verify-line"))
      fault("verify line missing", sku, "");
    /* Cobra Air-X pass checks. */
    {
      const verifyCount = (norm(root.textContent).match(/Facts read from the retailer/g) || []).length;
      if (verifyCount > 1)
        fault("verify line repeat", sku, verifyCount + " verify lines");
      const saleEnds = Array.from(root.querySelectorAll(".sale-end-line, .snote"))
        .filter(e => /^Sale ends/.test(norm(e.textContent)));
      const saleDates = saleEnds.map(e => { const d = parseDateText(e.textContent); return d != null ? String(d) : norm(e.textContent); });
      const dupSale = saleDates.filter((d,i) => saleDates.indexOf(d) !== i);
      if (dupSale.length)
        fault("sale end repeat", sku, "Sale ends " + dupSale[0] + " stated " + saleEnds.length + " times");
      /* Only store repeat (Dec 12, 2026): heading is Prices by
         store on every page, the Only store read tag stands
         once on one store pages and never on multi store. */
      {
        const secHeads = Array.from(root.querySelectorAll("section"))
          .map(s => s.getAttribute("aria-label") || "");
        const headOnly = secHeads.some(x => /^Only store read$/i.test(x)) ||
          Array.from(root.querySelectorAll("h2"))
            .some(h => /^Only store read$/i.test(norm(h.textContent)));
        const tagCount = Array.from(root.querySelectorAll(".only-store-tag"))
          .filter(e => /only store read/i.test(norm(e.textContent))).length;
        if (headOnly || tagCount > 0)
          fault("only store repeat", sku,
            "heading only " + headOnly + " tag count " + tagCount +
            " rows " + rowInfo.length);
      }
      if (rowInfo.length === 1) {
        const note = textOf(root.querySelector(".lowest-note"));
        if (/tie/i.test(note))
          fault("one store tie note", sku, note.slice(0,90));
        const kicker = textOf(root.querySelector(".price-box .kicker"));
        if (/LOWEST/i.test(kicker) || /lowest (delivered )?Canadian price/i.test(answerText) || /LOWEST/.test(textOf(root.querySelector(".lowest-tag"))))
          fault("one store lowest claim", sku, (kicker + " " + answerText).slice(0,120));
      }
      if ((p.category === "Package Sets" || p.category === "Bags") && p.photo) {
        const frame = root.querySelector(".product-photo");
        const cls = frame ? (frame.getAttribute("class") || "") : "";
        if (!/tall|package|bag/.test(cls))
          fault("photo subject share package", sku, "wide frame class " + cls);
      }
    }

    /* ZXi5 page principles (Dec 12, 2026). Visible copy is the
       page with every closed fold body removed, summaries kept,
       the same form the repeated text share check uses. */
    {
      const visClone = root.cloneNode(true);
      visClone.querySelectorAll("details:not([open])").forEach(d => {
        Array.from(d.children).forEach(ch => {
          if (ch.tagName !== "SUMMARY") ch.remove();
        });
      });
      visClone.querySelectorAll("[hidden]").forEach(e => e.remove());
      /* Section order: Prices by store before Features. */
      const secLabels = Array.from(root.querySelectorAll("section"))
        .map(s => s.getAttribute("aria-label") || "");
      const pricesIdx = secLabels.findIndex(x => /^(Prices by store|Only store read)$/i.test(x));
      const featIdx = secLabels.findIndex(x => /^Features$/i.test(x));
      if (pricesIdx >= 0 && featIdx >= 0 && featIdx < pricesIdx)
        fault("section order prices before features", sku,
          "Features section " + (featIdx + 1) +
          " before Prices by store section " + (pricesIdx + 1));
      /* Visible feature facts: stated facts exist, none visible
         without a tap. A visible fact is an included fact whose
         text, or a read card carrying it, sits outside a closed
         fold. The count line alone is not a fact. */
      const statedFacts = (p.details && p.details.included || [])
        .map(x => norm(x)).filter(x => x && !/^(none|not stated)\b/i.test(x));
      if (statedFacts.length) {
        const visText = norm(visClone.textContent);
        const visibleFacts = statedFacts.filter(f =>
          visText.includes(f.slice(0, 60)));
        const visibleFactItems = visClone.querySelectorAll(
          ".feat-visible li").length;
        if (visibleFactItems > 0) visibleFacts.push("visible fact item");
        if (!visibleFacts.length)
          fault("visible feature facts zero", sku,
            statedFacts.length + " stated facts, 0 visible without a tap");
      }
      /* Lowest price repeat count: visible own claim copy only,
         Keep comparing tiles removed because another product at
         the same price is not a repeat of this claim. Allowed
         three: answer sentence, price box, lowest store row. */
      if (p.headlinePriceCad != null) {
        const own = visClone.cloneNode(true);
        /* Visual additions (Dec 12, 2026): the sparkline label
           is a dated chart annotation and the sticky bar shows
           only once the price box has scrolled away, so neither
           is a simultaneous repeat of the headline claim. Both
           are held exact by their own classes below. */
        own.querySelectorAll(".related-block, a.related-tile, " +
          ".ph-spark, .sticky-buy")
          .forEach(e => e.remove());
        /* An exact tie rival row price is that store's own claim,
           not a repeat of the featured claim. Its subline still
           counts, so a duplicated listed figure there faults. */
        const fmt = "$" + Number(p.headlinePriceCad)
          .toLocaleString("en-CA", { minimumFractionDigits: 2,
            maximumFractionDigits: 2 });
        own.querySelectorAll(".r-row").forEach(row => {
          if (row.querySelector(".lowest-tag")) return;
          const priceEl = row.querySelector(".cell-low, .cell-price");
          if (priceEl && norm(priceEl.textContent).startsWith(fmt))
            priceEl.remove();
        });
        const repeats = norm(own.textContent).split(fmt).length - 1;
        if (repeats > 3)
          fault("lowest price repeat count", sku,
            fmt + " stated " + repeats + " times in visible copy, allowed 3");
      }
      /* Terms stale unmarked: a terms checked date over 14 days
         old prints with no stale marker on its line. The
         shopper visible "Terms refresh queued." line is that
         marker, as is any stale wording. The older 45 day
         terms checked stale class above stays as is. */
      root.querySelectorAll(".term-checked").forEach(tc => {
        const t = textOf(tc);
        const d = parseDateText(t);
        if (d != null && todayN - d > 14 &&
            !/(stale|terms refresh queued)/i.test(t))
          fault("terms stale unmarked", sku,
            t + " age " + (todayN - d) + " days, no stale marker");
      });
      /* Photo badge wording: award or badge words in the photo
         record or the rendered caption and alt. Baked in badge
         pixels carry no wording here and stay a manual image
         check; subject share is not measurable in this harness. */
      if (p.photo) {
        const img = root.querySelector(".product-photo img");
        const hay = [p.photo.imageUrl, p.photo.retailer,
          img ? img.getAttribute("alt") : "",
          textOf(root.querySelector(".answer-fold .photo-credit"))].join(" ");
        const badge = /\b(hot list|golf digest|editor'?s choice|best new|gold medal|silver medal|award winner)\b/i
          .exec(hay);
        if (badge)
          fault("photo badge wording", sku, badge[0] + " in photo record or caption");
      }
    }

    const badMoney = /\$\d{4,}\.\d{2}/.exec(text);
    if (badMoney) fault("money format", sku, badMoney[0] + " missing comma");
    if (answer && /lowest price we have ever recorded/i.test(answerText)) {
      const allPrices = (p.reads || []).filter(r => r.priceCad != null)
        .map(r => cents(r.priceCad));
      if (allPrices.length && p.headlineListedPriceCad != null &&
          cents(p.headlineListedPriceCad) > Math.min(...allPrices))
        fault("lowest ever claim false", sku,
          "headline listed " + p.headlineListedPriceCad +
          " min read " + Math.min(...allPrices) / 100);
    }
    const pctM = /about (\d+)%/i.exec(text);
    if (pctM && p.savingCad != null && p.headlineListedPriceCad) {
      const was = p.headlineListedPriceCad + p.savingCad;
      const pct = Math.round(p.savingCad / was * 100);
      if (Math.abs(pct - Number(pctM[1])) > 1)
        fault("percent claim arithmetic", sku,
          "stated about " + pctM[1] + "% computed " + pct + "%");
    }
    /* tile vs page */
    try {
      const tileHolder = doc.createElement("div");
      tileHolder.innerHTML = w.eval("tileHTML(BY_SKU[" + JSON.stringify(sku) + "], true)");
      const tileEl = tileHolder.querySelector("article.tile") || tileHolder;
      checkTile(sku + " shop tile", tileEl, p);
    } catch (e) { fault("tile render error", sku, e.message.slice(0, 100)); }

    /* related tiles */
    const rel = Array.from(root.querySelectorAll("a.related-tile"));
    const seen = new Set();
    rel.forEach(a => {
      const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
      if (!m) { fault("related link malformed", sku, a.getAttribute("href")); return; }
      const tSku = decodeURIComponent(m[1]);
      const t = bySku[tSku];
      if (!t) { fault("related link dead", sku, tSku); return; }
      if (tSku === sku) fault("related self link", sku, "");
      if (seen.has(tSku)) fault("related duplicate", sku, tSku);
      seen.add(tSku);
      if (audienceMap[sku] && audienceMap[tSku] &&
          audienceMap[sku] !== audienceMap[tSku])
        fault("cross audience tile", sku, tSku + " " + t.audience + " vs " + p.audience);
      /* Related proof (Dec 12, 2026): a proven audience host
         never tiles an unproven audience product, a Current
         host never tiles a Prior product or the reverse, and
         generation proof is strict both ways, a proven side
         never tiles an unproven side. Both sides unproven
         generation may pair, the strict pool form. */
      if (audienceMap[sku] && !audienceMap[tSku])
        fault("related audience unproven", sku,
          tSku + " audience not stated vs host " + audienceMap[sku]);
      /* Strict symmetric form (Dec 12, 2026): exactly one
         side stated Current or Prior is unproven whichever
         side carries it, and a year or other generation
         wording counts unstated. Current beside Current
         passes. See relatedGenerationFault. */
      const genFault = relatedGenerationFault(p, t);
      if (genFault === "mismatch")
        fault("related generation mismatch", sku,
          tSku + " " + relatedGenerationOf(t) +
          " vs host " + relatedGenerationOf(p));
      else if (genFault === "unproven")
        fault("related generation unproven", sku,
          tSku + " generation " +
          (relatedGenerationOf(t) || "not stated") +
          " vs host " + (relatedGenerationOf(p) || "not stated"));
      if (t.headlineRetailer && !a.textContent.includes(t.headlineRetailer))
        fault("related tile store unnamed", sku, tSku);
      /* Related generation label (Dec 12, 2026): a tile whose
         record proves Current or Prior labels it in the meta
         line, an unstated generation prints no label. */
      {
        const provenGen = relatedGenerationOf(t);
        const metaText = norm((a.querySelector(".related-meta") || {}).textContent || "");
        const labelGen = /\b(Current|Prior)\b/.exec(metaText);
        if ((provenGen && (!labelGen || labelGen[1] !== provenGen)) ||
            (!provenGen && labelGen))
          fault("related generation label missing", sku,
            tSku + " record " + (provenGen || "not stated") +
            " meta " + metaText.slice(0, 60));
      }
      const relImg = a.querySelector("img");
      if (relImg && relImg.getAttribute("alt") == null)
        fault("thumbnail alt missing", sku, tSku);
      if (t.category !== p.category)
        fault("cross category tile", sku, tSku + " " + t.category);
      const figs = figures(a.textContent);
      if (t.headlinePriceCad != null && figs.length &&
          !figs.some(f => cents(f) === cents(t.headlinePriceCad)))
        fault("related tile price vs page", sku,
          tSku + " tile " + figs.join(",") + " headline " + t.headlinePriceCad);
      if (p.headlinePriceCad && t.headlinePriceCad) {
        const ratio = t.headlinePriceCad / p.headlinePriceCad;
        if (ratio < 0.5 || ratio > 2) {
          const inBand = products.filter(q => q.skuId !== sku &&
            q.category === p.category && q.headlinePriceCad && q.photo &&
            !q.headlineOutOfStock &&
            relatedNormSub(q.subcategory) === relatedNormSub(p.subcategory) &&
            (audienceMap[q.skuId] || null) === (audienceMap[sku] || null) &&
            relatedGenerationOf(q) === relatedGenerationOf(p) &&
            relatedExtraEligible(p, q) &&
            q.headlinePriceCad / p.headlinePriceCad >= 0.5 &&
            q.headlinePriceCad / p.headlinePriceCad <= 2).length;
          if (inBand >= 4)
            fault("related price band", sku,
              tSku + " ratio " + ratio.toFixed(2) + " in band pool " + inBand);
        }
      }
    });
    /* Subcategory guard: a cross subcategory tile is a fault only
       when an eligible same subcategory product was available and
       not picked, the avoidable form Troy caught on MLM2PRO. */
    const relatedSkus = new Set(rel.map(a => {
      const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
      return m ? decodeURIComponent(m[1]) : "";
    }));
    function eligibleFor(q) {
      return q.skuId !== sku && q.category === p.category &&
        q.headlinePriceCad != null && q.headlineRetailer && q.photo &&
        !q.headlineOutOfStock &&
        !(audienceMap[sku] && audienceMap[q.skuId] &&
          audienceMap[sku] !== audienceMap[q.skuId]) &&
        !(!audienceMap[sku] &&
          (audienceMap[q.skuId] === "Junior" || audienceMap[q.skuId] === "Women"));
    }
    /* normSub is relatedNormSub (Dec 12, 2026, zxi5f): one
       normalization for pool and guard, Complete Set beside
       Package Set the same type in both. */
    const normSub = relatedNormSub;
    const sameSubAvailable = products.some(q =>
      eligibleFor(q) && q.brand !== p.brand && p.subcategory &&
      normSub(q.subcategory) === normSub(p.subcategory) &&
      !relatedSkus.has(q.skuId));
    const sameBrandSubAvailable = products.some(q =>
      eligibleFor(q) && q.brand === p.brand && p.subcategory &&
      normSub(q.subcategory) === normSub(p.subcategory) &&
      !relatedSkus.has(q.skuId));
    const groups = Array.from(root.querySelectorAll(".related-group-head"));
    groups.forEach(g => {
      const grid = g.nextElementSibling;
      if (!grid) return;
      const isNearby = /Nearby prices/.test(g.textContent);
      grid.querySelectorAll("a.related-tile").forEach(a => {
        const m = /\/product\/([^/?#]+)/.exec(a.getAttribute("href") || "");
        if (!m) return;
        const t = bySku[decodeURIComponent(m[1])];
        if (t && crossSubcategoryTileFault(p.subcategory,
            t.subcategory,
            isNearby ? sameSubAvailable : sameBrandSubAvailable))
          fault(isNearby ? "cross subcategory nearby tile"
                         : "cross subcategory same brand tile", sku,
            t.skuId + " " + t.subcategory + " vs " + p.subcategory);
      });
    });
    /* Related short block faults only when avoidable: the strict
       pool (same category and subcategory, audience and
       generation exact with both unstated allowed) held four or
       more and the block still rendered under four. A strict
       pool under four makes the short block correct. See
       relatedShortPoolFault. */
    const strictPoolSize = relatedShortPoolFault(p, rel.length, products,
      qSku => audienceMap[qSku] || null);
    if (strictPoolSize)
      fault("related short block", sku,
        rel.length + " tiles, strict pool " + strictPoolSize);
    /* Keep comparing cap 4 (Dec 11, 2026 shorter pages pass). */
    if (rel.length > 4)
      fault("related tile cap exceeded", sku, rel.length + " tiles");
  }

  const classes = Object.keys(faults).sort();
  const totalFaults = classes.reduce((s, c) => s + faults[c].count, 0);
  const pages = products.length + sectionPages;
  if (JSON_OUT) {
    console.log(JSON.stringify({
      candidate: htmlPath, today: TODAY, products: products.length,
      sectionPages, classes: classes.length, totalFaults,
      warnings: Object.fromEntries(Object.keys(warnings).sort().map(c => [c, {
        count: warnings[c].count, pages: warnings[c].pages.size,
        examples: warnings[c].examples }])),
      visualCounts, visualExpected,
      checkedClasses: CHECKED_CLASSES,
      cleanClasses: CHECKED_CLASSES.filter(c => !faults[c]),
      faults: Object.fromEntries(classes.map(c => [c, {
        count: faults[c].count, pages: faults[c].pages.size,
        examples: faults[c].examples }]))
    }, null, 1));
  } else {
    console.log("rendered lint: " + products.length + " product pages, " +
      sectionPages + " section pages, today " + TODAY);
    console.log("visual additions: sticky bar " + visualCounts.sticky +
      " (expected " + visualExpected.sticky + "), savings percent chip " +
      visualCounts.chip + " (expected " + visualExpected.chip +
      "), sparkline " + visualCounts.sparkline + " (expected " +
      visualExpected.sparkline + ")");
    classes.forEach(c => {
      const f = faults[c];
      console.log("FAULT " + c + ": " + f.count + " on " + f.pages.size + " pages");
      f.examples.forEach(e => console.log("  " + e));
    });
    Object.keys(warnings).sort().forEach(c => {
      const f = warnings[c];
      console.log("WARN " + c + ": " + f.count + " on " + f.pages.size + " pages");
      f.examples.forEach(e => console.log("  " + e));
    });
    console.log(totalFaults
      ? "Rendered lint: BLOCKED, " + totalFaults + " faults, " + classes.length +
        " classes across " + pages + " pages"
      : "Rendered lint: clean, 0 faults across " + pages + " pages and " +
        CHECKED_CLASSES.length + " classes");
  }
  process.exit(totalFaults ? 1 : 0);
}
main().catch(e => { console.error("rendered lint crashed: " + (e && e.stack || e)); process.exit(1); });
