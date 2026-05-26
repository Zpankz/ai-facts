import { loadGraph } from "./load";
import type { KGHit, KGNode, KGNodeType, LookupFactResult } from "./types";

/**
 * Retrieves grounded knowledge-graph context for a user's spoken claim.
 *
 * v1 strategy: pure lexical (token-overlap + tag-bonus). No external API,
 * no embeddings — works at build time, edge runtimes, and during tests.
 * The realtime agent calls this via the `lookup_fact` tool every time it
 * receives a verifiable utterance.
 */
export interface LookupFactArgs {
  query: string;
  k?: number;
  types?: KGNodeType[];
}

const STOPWORDS = new Set([
  "a", "an", "and", "or", "the", "is", "are", "was", "were", "be", "been",
  "being", "of", "in", "on", "to", "for", "with", "by", "as", "at", "from",
  "this", "that", "these", "those", "it", "its", "they", "them", "i", "you",
  "we", "do", "does", "did", "has", "have", "had", "if", "but", "not", "no",
  "yes", "what", "which", "who", "how", "why", "when", "where",
]);

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

interface IndexEntry {
  node: KGNode;
  tokens: Set<string>;
  excerpt?: string;
}

let cachedIndex: IndexEntry[] | null = null;

function getIndex(): IndexEntry[] {
  if (cachedIndex) return cachedIndex;
  const g = loadGraph();
  cachedIndex = g.nodes.map((n) => {
    const excerpt = n.knowledgeMeta?.content;
    const haystack = [n.name, n.summary, excerpt ?? "", ...(n.tags ?? [])].join(" ");
    return { node: n, tokens: new Set(tokenize(haystack)), excerpt };
  });
  return cachedIndex;
}

function neighborsOf(nodeId: string, k = 4): string[] {
  const g = loadGraph();
  const out = new Set<string>();
  for (const e of g.edges) {
    if (out.size >= k * 2) break;
    if (e.source === nodeId) out.add(e.target);
    else if (e.target === nodeId) out.add(e.source);
  }
  return [...out].slice(0, k);
}

export async function lookupFact(args: LookupFactArgs): Promise<LookupFactResult> {
  const q = (args.query ?? "").trim();
  if (!q) return { query: q, hits: [], contextBlock: "(empty query)" };
  const k = Math.max(1, Math.min(args.k ?? 5, 12));
  const typeFilter = args.types && args.types.length ? new Set(args.types) : null;
  const queryTokens = new Set(tokenize(q));

  const index = getIndex();
  const scored: Array<{ hit: KGHit; score: number }> = [];
  for (const entry of index) {
    if (typeFilter && !typeFilter.has(entry.node.type)) continue;
    if (entry.tokens.size === 0) continue;
    const score = jaccard(queryTokens, entry.tokens);
    if (score < 0.02) continue;

    // Bias toward `document` nodes that actually have content to ground against.
    const contentBonus = entry.excerpt ? 0.05 : 0;
    const typeBonus = entry.node.type === "claim" ? 0.05 : 0;
    const combined = score + contentBonus + typeBonus;

    scored.push({
      score: combined,
      hit: {
        id: entry.node.id,
        name: entry.node.name,
        type: entry.node.type,
        summary: entry.node.summary,
        tags: entry.node.tags,
        filePath: entry.node.filePath,
        excerpt: entry.excerpt
          ? entry.excerpt.slice(0, 800)
          : entry.node.summary?.slice(0, 400),
        lexicalScore: score,
        combinedScore: combined,
        neighborIds: neighborsOf(entry.node.id, 4),
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const hits = scored.slice(0, k).map((s) => s.hit);
  const contextBlock = buildContextBlock(q, hits);
  return { query: q, hits, contextBlock };
}

function buildContextBlock(query: string, hits: KGHit[]): string {
  if (!hits.length) return `(no matches for "${query}")`;
  const lines: string[] = [];
  lines.push(`Knowledge-graph hits for: ${query}`);
  for (const h of hits) {
    const path = h.filePath ? ` (${h.filePath})` : "";
    const snippet = (h.excerpt ?? h.summary ?? "").replace(/\s+/g, " ").trim();
    lines.push(`- [${h.type}] ${h.name}${path}: ${snippet.slice(0, 300)}`);
  }
  return lines.join("\n");
}
