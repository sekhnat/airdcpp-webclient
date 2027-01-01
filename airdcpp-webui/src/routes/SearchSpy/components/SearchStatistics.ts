import * as API from '@/types/api';

// Same limits as in the desktop client
export const MAX_ROWS = 500;
const AVERAGE_SECONDS = 60;

export interface SearchRow {
  id: string;
  isHash: boolean;
  pattern: string;

  // Total number of searches
  count: number;

  // Number of searches with matching items in share
  hits: number;

  // Unix time of the latest search
  time: number;
}

export interface SearchTotals {
  total: number;
  hits: number;
  perSecond: number;
}

const parsePattern = ({ pattern, extensions }: API.IncomingSearchQuery) => {
  if (!!pattern) {
    return pattern;
  }

  // The search string isn't mandatory
  return extensions.map((ext) => `*.${ext}`).join(' ') || '*';
};

// Collects information about incoming searches
// Busy hubs may send lots of them so the views should be updated only by using a timer
export class SearchStatistics {
  private rows = new Map<string, SearchRow>();
  private total = 0;
  private hits = 0;

  // Searches received during each second, the last one is the current one
  private counts = [0];

  add = ({ query, results }: API.IncomingSearch, time: number) => {
    const pattern = parsePattern(query);
    const isHash = query.file_type === 'tth';
    const id = `${query.file_type}_${pattern}`;

    const hit = results.length > 0 ? 1 : 0;
    this.total++;
    this.hits += hit;
    this.counts[this.counts.length - 1]++;

    const existing = this.rows.get(id);

    // Move existing items last so that the rows are in the order of the latest search
    this.rows.delete(id);
    this.rows.set(id, {
      id,
      isHash,
      pattern,
      count: (existing?.count || 0) + 1,
      hits: (existing?.hits || 0) + hit,
      time,
    });

    if (this.rows.size > MAX_ROWS) {
      this.rows.delete(this.rows.keys().next().value!);
    }
  };

  // Should be called once per second
  tick = () => {
    this.counts.push(0);
    if (this.counts.length > AVERAGE_SECONDS + 1) {
      this.counts.shift();
    }
  };

  clear = () => {
    this.rows.clear();
    this.total = 0;
    this.hits = 0;
    this.counts = [0];
  };

  getRows = () => Array.from(this.rows.values());

  getTotals = (): SearchTotals => {
    // Use only full seconds
    const finished = this.counts.slice(0, -1);
    const sum = finished.reduce((reduced, count) => reduced + count, 0);
    return {
      total: this.total,
      hits: this.hits,
      perSecond: finished.length ? sum / finished.length : 0,
    };
  };
}
