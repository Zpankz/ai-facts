/**
 * Local copy of the subset of `@understand-anything/core` types we consume at
 * runtime. Kept narrow so we never have to pull tree-sitter / Node-only deps
 * into the Next.js bundle.
 */

export type KGNodeType =
  | "document" | "article" | "concept" | "topic" | "claim"
  | "entity" | "source" | "file" | "function" | "class"
  | "module" | "config" | "service" | "table" | "endpoint"
  | "pipeline" | "schema" | "resource" | "domain" | "flow" | "step";

export type KGEdgeType =
  | "cites" | "contradicts" | "builds_on" | "exemplifies"
  | "categorized_under" | "authored_by" | "documents"
  | "related" | "similar_to" | "contains" | "imports" | "exports"
  | "inherits" | "implements" | "calls" | "subscribes" | "publishes"
  | "middleware" | "reads_from" | "writes_to" | "transforms"
  | "validates" | "depends_on" | "tested_by" | "configures"
  | "deploys" | "serves" | "provisions" | "triggers" | "migrates"
  | "routes" | "defines_schema" | "contains_flow" | "flow_step" | "cross_domain";

export interface KGKnowledgeMeta {
  wikilinks?: string[];
  backlinks?: string[];
  category?: string;
  content?: string;
}

export interface KGNode {
  id: string;
  type: KGNodeType;
  name: string;
  filePath?: string;
  summary: string;
  tags: string[];
  complexity: "simple" | "moderate" | "complex";
  knowledgeMeta?: KGKnowledgeMeta;
}

export interface KGEdge {
  source: string;
  target: string;
  type: KGEdgeType;
  direction: "forward" | "backward" | "bidirectional";
  description?: string;
  weight: number;
}

export interface KGLayer {
  id: string;
  name: string;
  description: string;
  nodeIds: string[];
}

export interface KnowledgeGraph {
  version: string;
  kind?: "codebase" | "knowledge";
  project: {
    name: string;
    languages: string[];
    frameworks: string[];
    description: string;
    analyzedAt: string;
    gitCommitHash: string;
  };
  nodes: KGNode[];
  edges: KGEdge[];
  layers: KGLayer[];
  tour: unknown[];
}

export interface KGHit {
  id: string;
  name: string;
  type: KGNodeType;
  summary: string;
  tags: string[];
  filePath?: string;
  /** Best matching content excerpt drawn from knowledgeMeta.content. */
  excerpt?: string;
  lexicalScore: number;
  combinedScore: number;
  neighborIds: string[];
}

export interface LookupFactResult {
  query: string;
  hits: KGHit[];
  /** Compact text block for direct injection into an LLM prompt or tool reply. */
  contextBlock: string;
}
