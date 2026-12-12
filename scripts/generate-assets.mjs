import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const brandDir = path.join(root, "public", "images", "brand");
const catalogDir = path.join(root, "public", "images", "catalog");
const bannerDir = path.join(root, "public", "images", "banners");
const uploadsDir = path.join(root, "public", "uploads");

for (const dir of [brandDir, catalogDir, bannerDir, uploadsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
fs.writeFileSync(path.join(uploadsDir, ".gitkeep"), "");

// Brand Logo & Favicon
fs.writeFileSync(
  path.join(brandDir, "meh-logo.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 56" width="180" height="56">
  <rect width="180" height="56" fill="none"/>
  <text x="6" y="42" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="600" letter-spacing="-2" fill="#111111">meh.</text>
</svg>`
);

fs.writeFileSync(
  path.join(brandDir, "meh-favicon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" fill="#111111"/>
  <text x="12" y="44" font-family="Georgia, serif" font-size="38" font-weight="600" fill="#FAF9F6">m.</text>
</svg>`
);

function makeCatalogSvg({ filename, title, subtitle, bg, garmentColor, accent, silhouette }) {
  let shape = "";
  if (silhouette === "tee") {
    shape = `<path d="M210 175 L265 145 L335 145 L390 175 L368 235 L338 220 L338 445 L262 445 L262 220 L232 235 Z" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>`;
  } else if (silhouette === "hoodie") {
    shape = `<path d="M245 140 Q300 110 355 140 L410 180 L385 245 L350 225 L350 445 L250 445 L250 225 L215 245 L190 180 Z" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>
    <path d="M268 145 Q300 178 332 145" fill="none" stroke="${accent}" stroke-width="2"/>
    <rect x="270" y="340" width="60" height="55" rx="4" fill="none" stroke="${accent}" stroke-width="1.5"/>`;
  } else if (silhouette === "shirt") {
    shape = `<path d="M215 170 L268 142 L332 142 L385 170 L398 310 L365 315 L348 215 L348 445 L252 445 L252 215 L235 315 L202 310 Z" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>
    <line x1="300" y1="145" x2="300" y2="445" stroke="${accent}" stroke-width="1.5"/>`;
  } else if (silhouette === "trousers") {
    shape = `<path d="M248 150 L352 150 L365 450 L315 450 L300 250 L285 450 L235 450 Z" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>
    <line x1="248" y1="175" x2="352" y2="175" stroke="${accent}" stroke-width="1.5"/>`;
  } else if (silhouette === "coat") {
    shape = `<path d="M225 160 L268 135 L332 135 L375 160 L400 340 L366 345 L350 220 L358 465 L242 465 L250 220 L234 345 L200 340 Z" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>
    <line x1="252" y1="305" x2="348" y2="305" stroke="${accent}" stroke-width="2.5"/>`;
  } else if (silhouette === "dress") {
    shape = `<path d="M262 145 L338 145 L344 240 L368 465 L232 465 L256 240 Z" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>`;
  } else {
    shape = `<rect x="235" y="210" width="130" height="175" fill="${garmentColor}" stroke="${accent}" stroke-width="2"/>
    <path d="M265 210 C265 150, 335 150, 335 210" fill="none" stroke="${accent}" stroke-width="3"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" width="600" height="720">
  <rect width="600" height="720" fill="${bg}"/>
  <rect x="28" y="28" width="544" height="664" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="1"/>
  <text x="48" y="70" font-family="Inter, Arial, sans-serif" font-size="11" letter-spacing="3" fill="${accent}">MEH. STUDIO ARCHIVE</text>
  ${shape}
  <text x="48" y="618" font-family="Georgia, serif" font-size="24" fill="#141414">${title}</text>
  <text x="48" y="646" font-family="Inter, Arial, sans-serif" font-size="13" letter-spacing="1.5" fill="${accent}">${subtitle}</text>
  <text x="552" y="646" text-anchor="end" font-family="Georgia, serif" font-size="18" fill="#141414">meh.</text>
</svg>`;
  fs.writeFileSync(path.join(catalogDir, filename), svg);
}

const catalogItems = [
  { filename: "tee-black.svg", title: "Signature Heavyweight Tee", subtitle: "280GSM COMBED COTTON · OBSIDIAN", bg: "#F4F1EC", garmentColor: "#161616", accent: "#6E655B", silhouette: "tee" },
  { filename: "tee-ivory.svg", title: "Signature Heavyweight Tee", subtitle: "280GSM COMBED COTTON · IVORY", bg: "#ECE8E1", garmentColor: "#FAF8F4", accent: "#6E655B", silhouette: "tee" },
  { filename: "hoodie-sand.svg", title: "Oversized Minimalist Hoodie", subtitle: "420GSM BRUSHED FLEECE · SAND", bg: "#F3EFE9", garmentColor: "#C8B9A6", accent: "#5A5046", silhouette: "hoodie" },
  { filename: "hoodie-black.svg", title: "Oversized Minimalist Hoodie", subtitle: "420GSM BRUSHED FLEECE · BLACK", bg: "#ECE9E4", garmentColor: "#1A1A1A", accent: "#6E655B", silhouette: "hoodie" },
  { filename: "shirt-ivory.svg", title: "Desert Linen Camp Shirt", subtitle: "FLAX LINEN BLEND · IVORY", bg: "#EFECE6", garmentColor: "#FAF9F5", accent: "#7A7065", silhouette: "shirt" },
  { filename: "trousers-charcoal.svg", title: "Tailored Pleated Trousers", subtitle: "WOOL VISCOSE BLEND · CHARCOAL", bg: "#F2EFEA", garmentColor: "#363636", accent: "#6E655B", silhouette: "trousers" },
  { filename: "denim-indigo.svg", title: "Raw Indigo Straight Jeans", subtitle: "13.5OZ SELVEDGE COTTON · INDIGO", bg: "#F0EDE8", garmentColor: "#2B3A4E", accent: "#5E6873", silhouette: "trousers" },
  { filename: "trench-beige.svg", title: "Draped Gabardine Trench", subtitle: "WATER-REPELLENT COTTON · SAND", bg: "#F4F0EA", garmentColor: "#C7B8A5", accent: "#5E5448", silhouette: "coat" },
  { filename: "dress-espresso.svg", title: "Ribbed Knit Column Dress", subtitle: "FINE GAUGE VISCOSE · ESPRESSO", bg: "#F1EDE7", garmentColor: "#4A3728", accent: "#7D6A5B", silhouette: "dress" },
  { filename: "shirt-poplin.svg", title: "Crisp Poplin Oversized Shirt", subtitle: "ORGANIC POPLIN · IVORY", bg: "#EEEAE3", garmentColor: "#FFFFFF", accent: "#6E655B", silhouette: "shirt" },
  { filename: "kids-hoodie.svg", title: "Kids Organic Fleece Pullover", subtitle: "SOFT BRUSHED COTTON · SAND", bg: "#F3EFE9", garmentColor: "#D1C4B2", accent: "#6B6156", silhouette: "hoodie" },
  { filename: "kids-tee.svg", title: "Kids Everyday Cotton Tee", subtitle: "220GSM JERSEY · IVORY", bg: "#EFEBE4", garmentColor: "#FAF8F3", accent: "#6E655B", silhouette: "tee" },
  { filename: "overcoat-black.svg", title: "Monochrome Wool Overcoat", subtitle: "STRUCTURED TAILORING · BLACK", bg: "#EDEAE4", garmentColor: "#141414", accent: "#666666", silhouette: "coat" },
  { filename: "tote-canvas.svg", title: "Minimalist Heavy Canvas Tote", subtitle: "16OZ DUCK CANVAS · UNBLEACHED", bg: "#F3F0EA", garmentColor: "#F6F2EA", accent: "#5D544A", silhouette: "tote" },
];

for (const item of catalogItems) {
  makeCatalogSvg(item);
}

function makeBannerSvg(filename, bg, fg, accent, tag, headline) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 760" width="1440" height="760">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect width="1440" height="760" fill="url(#g)"/>
  <circle cx="1120" cy="380" r="240" fill="none" stroke="${fg}" stroke-opacity="0.14" stroke-width="1.5"/>
  <rect x="860" y="130" width="420" height="500" fill="none" stroke="${fg}" stroke-opacity="0.18" stroke-width="1"/>
  <text x="96" y="120" font-family="Inter, Arial, sans-serif" font-size="14" letter-spacing="4" fill="${fg}" fill-opacity="0.72">${tag}</text>
  <text x="96" y="420" font-family="Georgia, serif" font-size="68" fill="${fg}">${headline}</text>
  <text x="96" y="668" font-family="Georgia, serif" font-size="24" fill="${fg}" fill-opacity="0.8">meh. · KARACHI / LAHORE / ISLAMABAD</text>
</svg>`;
  fs.writeFileSync(path.join(bannerDir, filename), svg);
}

makeBannerSvg("hero-main.svg", "#1A1917", "#FAF9F6", "#3A332C", "SEASON CAPSULE · PAKISTAN", "Quiet Form. Modern Craft.");
makeBannerSvg("promo-monochrome.svg", "#EAE4DA", "#141414", "#C8B9A6", "EDITORIAL UNIFORM", "The Monochrome Edit");
makeBannerSvg("collection-monochrome.svg", "#161616", "#FAF9F6", "#2E2E2E", "COLLECTION 01", "Monochrome Edit");
makeBannerSvg("collection-linen.svg", "#EFE8DC", "#1D1915", "#D6C8B6", "COLLECTION 02", "Desert Linen");
makeBannerSvg("collection-winter.svg", "#2B2622", "#FAF9F6", "#4B4138", "COLLECTION 03", "Winter Capsule");

console.log("Generated brand, catalog, and banner SVG assets.");
