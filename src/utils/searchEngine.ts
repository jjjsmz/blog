// MiniSearch の索引 (toJSON の形式) をそのまま読んで検索する。
//
// MiniSearch.loadJSON は語を radix tree に登録し直すが、日本語は先頭の文字の
// 種類が多く木の根に枝が数千でき、5000 語ほどで 50ms 近くかかる。Worker では
// isolate が破棄されるたびにこれが走るので、ビルド時に語をソートしておき、
// 実行時は二分探索で引く。スコアの計算は MiniSearch の search と同じ (BM25+)。
import { type SearchDoc, searchOptions, tokenize } from './search';

type FieldPostings = Record<string, Record<string, number>>; // fieldId -> shortDocId -> 語の出現回数

export type SerializedIndex = {
  documentCount: number;
  documentIds: Record<string, string>;
  fieldIds: Record<string, number>;
  fieldLength: Record<string, number[]>;
  averageFieldLength: number[];
  storedFields: Record<string, Omit<SearchDoc, 'id'>>;
  // 語でソート済み
  index: [string, FieldPostings][];
};

export type SearchHit = Omit<SearchDoc, 'id'> & {
  id: string;
  score: number;
  // 文書中で一致した語 (前方一致やあいまい一致で広がったものを含む)
  terms: string[];
};

// MiniSearch の既定値と同じ
const BM25 = { k: 1.2, b: 0.7, d: 0.5 };
const WEIGHTS = { fuzzy: 0.45, prefix: 0.375 };
const MAX_FUZZY = 6;

type Accumulated = {
  score: number;
  queryTerms: Set<string>;
  terms: Set<string>;
};

export class SearchIndex {
  private readonly terms: string[];

  constructor(private readonly data: SerializedIndex) {
    this.terms = data.index.map(([term]) => term);
  }

  search(query: string): SearchHit[] {
    const queryTerms = tokenize(query)
      .map((t) => t.toLowerCase())
      .filter((t) => t.length > 0);
    const results = new Map<string, Accumulated>();
    for (const term of queryTerms) this.searchTerm(term, results);

    const hits: SearchHit[] = [];
    for (const [shortId, acc] of results) {
      hits.push({
        id: this.data.documentIds[shortId],
        ...this.data.storedFields[shortId],
        // 一致した検索語が多い文書ほど上に来るようにする (MiniSearch と同じ)
        score: acc.score * (acc.queryTerms.size || 1),
        terms: [...acc.terms],
      });
    }
    return hits.sort((a, b) => b.score - a.score);
  }

  private searchTerm(term: string, results: Map<string, Accumulated>) {
    const exact = this.find(term);
    if (exact >= 0) this.addResults(term, exact, 1, results);

    const prefixed = new Set<number>();
    if (searchOptions.prefix) {
      for (let i = this.lowerBound(term); i < this.terms.length; i++) {
        const t = this.terms[i];
        if (!t.startsWith(term)) break;
        if (t === term) continue;
        prefixed.add(i);
        const distance = t.length - term.length;
        const weight =
          (WEIGHTS.prefix * t.length) / (t.length + 0.3 * distance);
        this.addResults(term, i, weight, results);
      }
    }

    const fuzzy = searchOptions.fuzzy;
    if (typeof fuzzy === 'number' && fuzzy > 0) {
      const maxDistance =
        fuzzy < 1
          ? Math.min(MAX_FUZZY, Math.round(term.length * fuzzy))
          : fuzzy;
      if (maxDistance > 0) {
        for (let i = 0; i < this.terms.length; i++) {
          if (prefixed.has(i)) continue;
          const t = this.terms[i];
          const distance = boundedLevenshtein(term, t, maxDistance);
          if (distance <= 0) continue; // 一致しない (-1) か完全一致 (0)
          const weight = (WEIGHTS.fuzzy * t.length) / (t.length + distance);
          this.addResults(term, i, weight, results);
        }
      }
    }
  }

  private addResults(
    queryTerm: string,
    termIndex: number,
    weight: number,
    results: Map<string, Accumulated>,
  ) {
    const [term, postings] = this.data.index[termIndex];
    for (const [field, fieldId] of Object.entries(this.data.fieldIds)) {
      const docs = postings[fieldId];
      if (!docs) continue;
      const boost = searchOptions.boost?.[field] ?? 1;
      const matching = Object.keys(docs).length;
      const avgLength = this.data.averageFieldLength[fieldId];
      for (const [shortId, termFreq] of Object.entries(docs)) {
        const length = this.data.fieldLength[shortId][fieldId];
        const score =
          weight *
          boost *
          bm25(termFreq, matching, this.data.documentCount, length, avgLength);
        const acc = results.get(shortId);
        if (acc) {
          acc.score += score;
          acc.queryTerms.add(queryTerm);
          acc.terms.add(term);
        } else {
          results.set(shortId, {
            score,
            queryTerms: new Set([queryTerm]),
            terms: new Set([term]),
          });
        }
      }
    }
  }

  private lowerBound(term: string): number {
    let lo = 0;
    let hi = this.terms.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.terms[mid] < term) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  private find(term: string): number {
    const i = this.lowerBound(term);
    return this.terms[i] === term ? i : -1;
  }
}

function bm25(
  termFreq: number,
  matchingCount: number,
  totalCount: number,
  fieldLength: number,
  avgFieldLength: number,
): number {
  const { k, b, d } = BM25;
  const idf = Math.log(
    1 + (totalCount - matchingCount + 0.5) / (matchingCount + 0.5),
  );
  return (
    idf *
    (d +
      (termFreq * (k + 1)) /
        (termFreq + k * (1 - b + (b * fieldLength) / avgFieldLength)))
  );
}

// a と b の編集距離。max を超えるときは -1
function boundedLevenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return -1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return -1;
    prev = cur;
  }
  const distance = prev[b.length];
  return distance <= max ? distance : -1;
}
