import type { Product } from "./types";

/** Adjacent transpositions count as one typo (shmapoo -> shampoo). */
export function damerauLevenshtein(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

export function normalizeText(text?: string | null): string {
  return String(text ?? "").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()
    .replace(/\b(hair|blow)\s+dryer\b/g, "$1dryer")
    .replace(/\bflat\s+iron\b/g, "flatiron")
    .replace(/\bface\s+wash\b/g, "facewash")
    .replace(/\b(\d+)\s+(ml|kg|gm|g|l)\b/g, "$1$2");
}

export function stripSpaces(text?: string | null): string {
  return normalizeText(text).replace(/\s/g, "");
}

export function isWordFuzzyMatch(query: string, word: string): { isMatch: boolean; dist: number; prefix?: boolean } {
  if (query === word) return { isMatch: true, dist: 0 };
  // Never fuzzy-match sizes, shade numbers or product codes.
  if (/\d/.test(query) || /\d/.test(word)) return { isMatch: false, dist: 99 };
  if (query.length >= 2 && word.startsWith(query)) return { isMatch: true, dist: 0, prefix: true };
  const allowance = query.length < 4 ? 0 : query.length < 7 ? 1 : query.length < 12 ? 2 : 3;
  if (!allowance || Math.abs(query.length - word.length) > allowance || query.length > 64 || word.length > 64) {
    return { isMatch: false, dist: 99 };
  }
  const dist = damerauLevenshtein(query, word);
  return { isMatch: dist <= allowance, dist };
}

const synonymGroups = [
  ["color", "colour", "dye"],
  ["dryer", "drier", "blowdryer", "hairdryer"],
  ["straightener", "flatiron"],
  ["curling", "curler"],
  ["scissor", "scissors", "shears"],
  ["sofa", "couch"],
  ["trolley", "cart"],
  ["mannequin", "manikin", "dummy"],
  ["moisturizer", "moisturiser"],
  ["sulfate", "sulphate"],
  ["shampoo", "shampu"],
];
const stopWords = new Set(["a", "an", "the", "for", "of", "with", "and", "buy", "show", "me", "please", "find"]);
const singular = (word: string) => word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
const canonical = (word: string) => {
  const base = singular(word);
  return synonymGroups.find(group => group.includes(base))?.[0] ?? base;
};

type SearchField = { text: string; compact: string; words: string[]; weight: number };
const index = new WeakMap<Product, SearchField[]>();
function fieldsFor(product: Product): SearchField[] {
  const cached = index.get(product);
  if (cached) return cached;
  const fields: SearchField[] = [];
  const add = (value: unknown, weight: number, compounds = false) => {
    if (typeof value !== "string" || !value.trim()) return;
    const text = normalizeText(value.replace(/<[^>]*>/g, " "));
    const words = text.split(" ").filter(Boolean);
    const terms = new Set(words);
    // Match facewash, hairdryer and merged brand names, including misspellings.
    if (compounds) {
      for (let i = 0; i < words.length - 1; i++) {
        terms.add(words.slice(i, i + 2).join(""));
        if (i + 2 < words.length) terms.add(words.slice(i, i + 3).join(""));
      }
    }
    fields.push({ text, compact: stripSpaces(text), words: [...terms], weight });
  };
  add(product.name, 100, true);
  add(product.brand, 95, true);
  add(product.sku, 100, true);
  add(product.category, 65, true);
  add(product.subcategory, 70, true);
  for (const tag of product.tags ?? []) add(tag, 75, true);
  add(product.volumeSize, 65);
  for (const variant of product.variants ?? []) {
    for (const value of [variant.name, variant.value, variant.shadeName, variant.sku]) add(value, 75, true);
  }
  add(product.shortDescription, 35);
  for (const highlight of product.highlights ?? []) add(highlight, 35);
  for (const [key, value] of Object.entries(product.specifications ?? {})) add(`${key} ${value}`, 40);
  add(product.description, 20);
  index.set(product, fields);
  return fields;
}

/** Shared by autocomplete and catalog: all meaningful words must match. */
export function scoreAndFilterProducts(products: Product[], rawQuery?: string | null): Product[] {
  if (!rawQuery?.trim()) return products;
  const query = normalizeText(rawQuery.slice(0, 200));
  const terms = [...new Set(query.split(" ").filter(word => word && !stopWords.has(word)))].slice(0, 20);
  if (!terms.length) return [];
  const compact = terms.join("");
  // Cache repeated vocabulary comparisons across products within this search.
  const matches = new Map<string, number>();
  const match = (term: string, word: string) => {
    const key = `${term}\0${word}`;
    const cached = matches.get(key);
    if (cached !== undefined) return cached;
    let quality = term === word ? 1 : canonical(term) === canonical(word) ? 0.9 : 0;
    if (!quality) {
      const fuzzy = isWordFuzzyMatch(term, word);
      if (fuzzy.isMatch) quality = fuzzy.prefix ? 0.8 : 0.65 - fuzzy.dist * 0.1;
      // A typo in a synonym still finds the canonical product word.
      if (!quality && term.length >= 4) {
        const group = synonymGroups.find(group => group.includes(singular(word)));
        if (group?.some(alias => isWordFuzzyMatch(term, alias).isMatch)) quality = 0.45;
      }
    }
    matches.set(key, quality);
    return quality;
  };
  return products.map(product => {
    const fields = fieldsFor(product);
    let score = 0;
    let complete = true;
    for (const term of terms) {
      let best = 0;
      for (const field of fields) {
        for (const word of field.words) best = Math.max(best, field.weight * match(term, word));
      }
      if (!best) complete = false;
      score += best;
    }
    // Allow spaces entered inside a word, but only for a complete compact name/brand.
    const phrase = fields.filter(field => field.weight >= 65).reduce((best, field) => {
      if (field.compact === compact) return Math.max(best, field.weight * 3);
      if (field.text === terms.join(" ")) return Math.max(best, field.weight * 3);
      if (terms.length > 1 && compact.length >= 4) {
        const fuzzy = isWordFuzzyMatch(compact, field.compact);
        if (fuzzy.isMatch && !fuzzy.prefix) return Math.max(best, field.weight * (1.5 - fuzzy.dist * 0.2));
      }
      return best;
    }, 0);
    if (!complete && !phrase) return { product, score: 0 };
    return { product, score: score + phrase };
  }).filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score).map(result => result.product);
}
