/**
 * Builds the @font-face CSS that html-to-image needs, for one rendered element.
 *
 * Why: when html-to-image collects fonts itself, it re-downloads every cross-origin
 * stylesheet (Google Fonts links) and inserts its rules into the page on EVERY call,
 * without removing them. Each next screenshot then embeds all earlier copies again,
 * so thumbnails get slower with every template. Passing our own `fontEmbedCSS`
 * skips that code path completely.
 *
 * What it does:
 * - reads @font-face rules from the page (readable sheets directly, cross-origin
 *   sheets by fetching their CSS once), de-duplicated
 * - keeps only the families, weights and styles the element actually uses, and only
 *   the unicode-range subsets that cover characters in its text
 * - replaces font file URLs with data URLs (each file fetched once per session)
 */

interface FontFaceEntry {
  family: string;
  weight: string;
  style: string;
  unicodeRange: string;
  cssText: string;
  baseUrl: string;
}

interface UsedFonts {
  /** family (lower case) -> used weights / styles */
  families: Map<string, { weights: Set<number>; styles: Set<string> }>;
  /** code points of the visible text */
  codePoints: Set<number>;
}

const remoteCssCache = new Map<string, Promise<string>>();
const fontDataUrlCache = new Map<string, Promise<string | undefined>>();

export async function buildFontEmbedCSS(root: HTMLElement): Promise<string> {
  const used = collectUsedFonts(root);
  if (used.families.size === 0) return "";

  const faces = await collectFontFaces();

  const selected: FontFaceEntry[] = [];
  for (const [family, usage] of used.families) {
    const familyFaces = faces.filter((f) => f.family === family);
    if (familyFaces.length === 0) continue;

    const byWeight = familyFaces.filter((f) => matchesWeight(f.weight, usage.weights) && matchesStyle(f.style, usage.styles));
    // no exact weight/style → keep all of the family, the browser picks the nearest
    const candidates = byWeight.length > 0 ? byWeight : familyFaces;

    selected.push(...candidates.filter((f) => matchesUnicodeRange(f.unicodeRange, used.codePoints)));
  }

  const cssTexts = await Promise.all(selected.map((f) => embedFontUrls(f.cssText, f.baseUrl)));
  return cssTexts.join("\n");
}

/* ------------------------------------------------------------------ */
/* Used fonts                                                         */
/* ------------------------------------------------------------------ */

function collectUsedFonts(root: HTMLElement): UsedFonts {
  const families: UsedFonts["families"] = new Map();
  const codePoints = new Set<number>();

  const visit = (el: Element) => {
    const style = getComputedStyle(el);
    const weight = normalizeWeight(style.fontWeight);
    const fontStyle = style.fontStyle === "normal" ? "normal" : "italic";

    for (const raw of style.fontFamily.split(",")) {
      const family = normalizeFamily(raw);
      if (!family) continue;
      let usage = families.get(family);
      if (!usage) {
        usage = { weights: new Set(), styles: new Set() };
        families.set(family, usage);
      }
      usage.weights.add(weight);
      usage.styles.add(fontStyle);
    }

    for (const child of Array.from(el.children)) visit(child);
  };
  visit(root);

  for (const ch of root.textContent ?? "") {
    const cp = ch.codePointAt(0)!;
    if (cp > 0x20) codePoints.add(cp);
  }

  return { families, codePoints };
}

/* ------------------------------------------------------------------ */
/* @font-face rules on the page                                       */
/* ------------------------------------------------------------------ */

async function collectFontFaces(): Promise<FontFaceEntry[]> {
  const entries: FontFaceEntry[] = [];
  const seen = new Set<string>();

  const add = (entry: FontFaceEntry) => {
    const key = entry.cssText.replace(/\s+/g, "");
    if (seen.has(key)) return;
    seen.add(key);
    entries.push(entry);
  };

  const fromSheet = async (sheet: CSSStyleSheet) => {
    let rules: CSSRuleList | undefined;
    try {
      rules = sheet.cssRules;
    } catch {
      rules = undefined; // cross-origin
    }

    if (!rules) {
      if (sheet.href) {
        parseFontFaces(await fetchRemoteCss(sheet.href), sheet.href).forEach(add);
      }
      return;
    }

    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) {
        add(fromRule(rule, sheet.href ?? location.href));
      } else if (rule instanceof CSSImportRule && rule.styleSheet) {
        await fromSheet(rule.styleSheet);
      }
    }
  };

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      await fromSheet(sheet);
    } catch {
      // ignore broken sheets
    }
  }

  return entries;
}

function fromRule(rule: CSSFontFaceRule, baseUrl: string): FontFaceEntry {
  const style = rule.style;
  return {
    family: normalizeFamily(style.getPropertyValue("font-family")),
    weight: style.getPropertyValue("font-weight") || "400",
    style: style.getPropertyValue("font-style") || "normal",
    unicodeRange: style.getPropertyValue("unicode-range") || "",
    cssText: rule.cssText,
    baseUrl,
  };
}

function parseFontFaces(css: string, baseUrl: string): FontFaceEntry[] {
  const blocks = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/@font-face\s*{[^}]*}/gi) ?? [];
  const prop = (block: string, name: string) =>
    new RegExp(`${name}\\s*:\\s*([^;}]+)`, "i").exec(block)?.[1].trim() ?? "";

  return blocks.map((block) => ({
    family: normalizeFamily(prop(block, "font-family")),
    weight: prop(block, "font-weight") || "400",
    style: prop(block, "font-style") || "normal",
    unicodeRange: prop(block, "unicode-range"),
    cssText: block,
    baseUrl,
  }));
}

function fetchRemoteCss(url: string): Promise<string> {
  let cached = remoteCssCache.get(url);
  if (!cached) {
    cached = fetch(url)
      .then((res) => (res.ok ? res.text() : ""))
      .catch(() => "");
    remoteCssCache.set(url, cached);
  }
  return cached;
}

/* ------------------------------------------------------------------ */
/* Font files → data URLs                                             */
/* ------------------------------------------------------------------ */

async function embedFontUrls(cssText: string, baseUrl: string): Promise<string> {
  const urlRe = /url\((['"]?)([^'")]+)\1\)/g;
  const urls = [...cssText.matchAll(urlRe)]
    .map((m) => m[2])
    .filter((u) => !u.startsWith("data:"));

  let result = cssText;
  for (const url of new Set(urls)) {
    const absolute = resolveUrl(url, baseUrl);
    const dataUrl = absolute ? await fetchFontDataUrl(absolute) : undefined;
    if (dataUrl) result = result.split(url).join(dataUrl);
  }
  return result;
}

function fetchFontDataUrl(url: string): Promise<string | undefined> {
  let cached = fontDataUrlCache.get(url);
  if (!cached) {
    cached = fetch(url)
      .then((res) => (res.ok ? res.blob() : undefined))
      .then((blob) =>
        blob
          ? new Promise<string | undefined>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.onerror = () => resolve(undefined);
              reader.readAsDataURL(blob);
            })
          : undefined,
      )
      .catch(() => undefined);
    fontDataUrlCache.set(url, cached);
  }
  return cached;
}

function resolveUrl(url: string, baseUrl: string): string | undefined {
  try {
    return new URL(url, baseUrl).href;
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* Matching helpers                                                   */
/* ------------------------------------------------------------------ */

function normalizeFamily(family: string): string {
  return family.trim().replace(/["']/g, "").toLowerCase();
}

function normalizeWeight(weight: string): number {
  if (weight === "normal") return 400;
  if (weight === "bold") return 700;
  const n = parseInt(weight, 10);
  return Number.isFinite(n) ? n : 400;
}

/** rule weight is "400", "bold" or a variable-font range "100 900" */
function matchesWeight(ruleWeight: string, used: Set<number>): boolean {
  const parts = ruleWeight.trim().split(/\s+/).map(normalizeWeight);
  const [min, max] = parts.length > 1 ? [parts[0], parts[1]] : [parts[0], parts[0]];
  for (const w of used) if (w >= min && w <= max) return true;
  return false;
}

function matchesStyle(ruleStyle: string, used: Set<string>): boolean {
  return used.has(ruleStyle.trim().startsWith("normal") ? "normal" : "italic");
}

function matchesUnicodeRange(range: string, codePoints: Set<number>): boolean {
  if (!range || codePoints.size === 0) return true;
  const ranges = parseUnicodeRange(range);
  if (ranges.length === 0) return true;
  for (const cp of codePoints) {
    if (ranges.some(([lo, hi]) => cp >= lo && cp <= hi)) return true;
  }
  return false;
}

function parseUnicodeRange(range: string): [number, number][] {
  return range
    .split(",")
    .map((p) => p.trim().replace(/^u\+/i, ""))
    .filter(Boolean)
    .map((p): [number, number] => {
      if (p.includes("?")) {
        return [parseInt(p.replace(/\?/g, "0"), 16), parseInt(p.replace(/\?/g, "F"), 16)];
      }
      const [a, b] = p.split("-");
      const lo = parseInt(a, 16);
      return [lo, b ? parseInt(b, 16) : lo];
    })
    .filter(([lo, hi]) => Number.isFinite(lo) && Number.isFinite(hi));
}
