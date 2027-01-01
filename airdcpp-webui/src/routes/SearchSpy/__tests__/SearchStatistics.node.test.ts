import { describe, expect, test } from 'vitest';

import * as API from '@/types/api';

import { MAX_ROWS, SearchStatistics } from '../components/SearchStatistics';

const createSearch = (
  pattern: string,
  hits = 0,
  query: Partial<API.IncomingSearchQuery> = {},
): API.IncomingSearch => ({
  results: new Array(hits).fill({}),
  query: {
    pattern,
    file_type: 'any',
    extensions: [],
    excluded: [],
    ...query,
  },
});

describe('SearchStatistics', () => {
  test('should combine identical searches', () => {
    const statistics = new SearchStatistics();
    statistics.add(createSearch('linux', 5), 1);
    statistics.add(createSearch('other'), 2);
    statistics.add(createSearch('linux'), 3);

    expect(statistics.getRows()).toMatchObject([
      { pattern: 'other', count: 1, hits: 0, time: 2 },
      { pattern: 'linux', count: 2, hits: 1, time: 3 },
    ]);
    expect(statistics.getTotals()).toMatchObject({ total: 3, hits: 1 });
  });

  test('should show extensions for searches without a pattern', () => {
    const statistics = new SearchStatistics();
    statistics.add(createSearch('', 0, { extensions: ['iso', 'img'] }), 1);
    expect(statistics.getRows()[0].pattern).toBe('*.iso *.img');
  });

  test('should remove the oldest searches', () => {
    const statistics = new SearchStatistics();
    for (let i = 0; i < MAX_ROWS; i++) {
      statistics.add(createSearch(`search ${i}`), i);
    }

    // Searched again, shouldn't be removed
    statistics.add(createSearch('search 0'), MAX_ROWS);
    statistics.add(createSearch('new search'), MAX_ROWS);

    const patterns = statistics.getRows().map(({ pattern }) => pattern);
    expect(patterns).toHaveLength(MAX_ROWS);
    expect(patterns).toContain('search 0');
    expect(patterns).not.toContain('search 1');
    expect(statistics.getTotals().total).toBe(MAX_ROWS + 2);
  });

  test('should count the average during the last minute', () => {
    const statistics = new SearchStatistics();
    expect(statistics.getTotals().perSecond).toBe(0);

    for (let i = 0; i < 4; i++) {
      statistics.add(createSearch('search'), 1);
    }

    statistics.tick();
    expect(statistics.getTotals().perSecond).toBe(4);

    statistics.tick();
    expect(statistics.getTotals().perSecond).toBe(2);

    for (let i = 0; i < 60; i++) {
      statistics.tick();
    }
    expect(statistics.getTotals().perSecond).toBe(0);
  });
});
