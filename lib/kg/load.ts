import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { KnowledgeGraph } from "./types";

let cached: KnowledgeGraph | null = null;

/**
 * Loads the vendored knowledge graph from disk and caches it in module scope.
 * Safe to call from any server-side handler — first call hits disk, the rest
 * are O(1).
 */
export function loadGraph(): KnowledgeGraph {
  if (cached) return cached;
  const dataPath = join(process.cwd(), "data", "knowledge-graph.json");
  const raw = readFileSync(dataPath, "utf8");
  cached = JSON.parse(raw) as KnowledgeGraph;
  return cached;
}

/** For tests. */
export function _resetGraphCache() {
  cached = null;
}
