import { CIVIC_KNOWLEDGE_CHUNKS, type CivicKnowledgeChunk } from "./civic-data";
import { getCloudflareCredentials } from "./cloudflare-ai";
import { getCached, recordRagQuery, setCached } from "./ttl-cache";

export type RetrievedChunk = CivicKnowledgeChunk & {
  score: number;
  method: "hybrid-vector-bm25" | "bm25";
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

function buildBigrams(tokens: string[]): Set<string> {
  const bigrams = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

function scoreBM25(query: string, chunk: CivicKnowledgeChunk): number {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return 0;

  const docText = `${chunk.titleEn} ${chunk.titleBn} ${chunk.contentEn} ${chunk.contentBn}`;
  const docTokens = tokenize(docText);
  const titleTokens = new Set(tokenize(`${chunk.titleEn} ${chunk.titleBn}`));
  const docFreq = new Map<string, number>();
  for (const token of docTokens) {
    docFreq.set(token, (docFreq.get(token) ?? 0) + 1);
  }

  let score = 0;
  const avgDocLen = 42;
  const k1 = 1.5;
  const b = 0.75;
  const dl = Math.max(1, docTokens.length);

  for (const qt of queryTokens) {
    const tf = docFreq.get(qt) ?? 0;
    if (tf > 0) {
      const idf = 1.4;
      score += (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * dl) / avgDocLen));
    }
    if (titleTokens.has(qt)) score += 1.25;
    // Partial prefix match for Bangla/English inflections
    for (const dt of docFreq.keys()) {
      if (dt !== qt && (dt.startsWith(qt) || qt.startsWith(dt)) && Math.min(dt.length, qt.length) >= 3) {
        score += 0.35;
        break;
      }
    }
  }

  // Bigram phrase boost
  const qBigrams = buildBigrams(queryTokens);
  const dBigrams = buildBigrams(docTokens);
  for (const bg of qBigrams) {
    if (dBigrams.has(bg)) score += 0.9;
  }

  return score;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

const EMBEDDING_MODEL = "@cf/baai/bge-base-en-v1.5";
const CHUNK_EMBEDDINGS_CACHE_KEY = "rag:chunk_embeddings:v1";

async function fetchEmbeddings(texts: string[]): Promise<number[][] | null> {
  const credentials = getCloudflareCredentials();
  if (!credentials || texts.length === 0) return null;

  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(credentials.accountId)}/ai/run/${EMBEDDING_MODEL}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: texts }),
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      }
    );
    if (!response.ok) return null;
    const json = (await response.json()) as {
      result?: { data?: number[][] };
    };
    return Array.isArray(json.result?.data) ? json.result.data : null;
  } catch {
    return null;
  }
}

async function getChunkEmbeddings(): Promise<number[][] | null> {
  const cached = getCached<number[][]>(CHUNK_EMBEDDINGS_CACHE_KEY);
  if (cached) return cached;

  const texts = CIVIC_KNOWLEDGE_CHUNKS.map((c) => `${c.titleEn}. ${c.contentEn}`);
  const embeddings = await fetchEmbeddings(texts);
  if (embeddings && embeddings.length === CIVIC_KNOWLEDGE_CHUNKS.length) {
    setCached(CHUNK_EMBEDDINGS_CACHE_KEY, embeddings, 6 * 60 * 60 * 1000);
    return embeddings;
  }
  return null;
}

/**
 * Hybrid RAG retriever combining BM25 lexical scoring with optional dense embedding cosine similarity.
 * Falls back transparently to pure BM25 if Cloudflare AI embeddings are unavailable or time out.
 */
export async function retrieveCivicContext(query: string, topK = 3): Promise<RetrievedChunk[]> {
  recordRagQuery();
  const trimmed = query.trim();
  if (!trimmed) return [];

  const bm25Scores = CIVIC_KNOWLEDGE_CHUNKS.map((chunk) => scoreBM25(trimmed, chunk));
  const maxBm25 = Math.max(1, ...bm25Scores);

  let queryEmbedding: number[] | null = null;
  let chunkEmbeddings: number[][] | null = null;

  if (getCloudflareCredentials()) {
    const [qEmbList, cEmbs] = await Promise.all([
      fetchEmbeddings([trimmed]),
      getChunkEmbeddings(),
    ]);
    if (qEmbList?.[0] && cEmbs) {
      queryEmbedding = qEmbList[0];
      chunkEmbeddings = cEmbs;
    }
  }

  const usedHybrid = Boolean(queryEmbedding && chunkEmbeddings);

  const ranked = CIVIC_KNOWLEDGE_CHUNKS.map((chunk, idx) => {
    const lexicalNorm = bm25Scores[idx] / maxBm25;
    let combined = lexicalNorm;
    if (queryEmbedding && chunkEmbeddings) {
      const semantic = Math.max(0, cosineSimilarity(queryEmbedding, chunkEmbeddings[idx]));
      combined = 0.55 * lexicalNorm + 0.45 * semantic;
    }
    return {
      ...chunk,
      score: Number(combined.toFixed(3)),
      method: usedHybrid ? ("hybrid-vector-bm25" as const) : ("bm25" as const),
    };
  })
    .filter((item) => item.score > 0.14)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return ranked;
}
