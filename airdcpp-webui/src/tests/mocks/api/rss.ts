import * as API from '@/types/api';

export const RssFilterResponse: API.RssFilter = {
  pattern: 'Example Show',
  match_method: API.MatchMethodEnum.PARTIAL,
  action: API.RssFilterActionEnum.DOWNLOAD,
  target: '/home/user/Shows/',
  group: 'Series',
  expire_days: 7,
  skip_dupes: true,
  exact_match: true,
  format_time: false,
};

export const RssFeedReleasesResponse: API.RssFeed = {
  id: 50,
  name: 'Releases',
  url: 'https://example.com/releases.xml',
  enabled: true,
  update_interval: 60,
  last_update: 1700000000,
  last_error: '',
  entry_count: 2,
  filters: [RssFilterResponse],
};

export const RssFeedFailingResponse: API.RssFeed = {
  id: 51,
  name: 'Failing feed',
  url: 'https://example.com/missing.xml',
  enabled: false,
  update_interval: 30,
  last_update: 0,
  last_error: '404 Not Found',
  entry_count: 0,
  filters: [],
};

export const RssFeedListResponse = [RssFeedReleasesResponse, RssFeedFailingResponse];

export const RssEntryQueuedResponse: API.RssEntry = {
  id: 1,
  title: 'Example.Show.S01E01-GRP',
  link: 'https://example.com/1',
  time: 1700000000,
  time_added: 1700000100,
  feed: RssFeedReleasesResponse.name,
  feed_id: RssFeedReleasesResponse.id,
  dupe: { id: API.DupeEnum.QUEUE_FULL, paths: ['/home/user/Shows/'] },
  auto_search: true,
};

export const RssEntryNewsResponse: API.RssEntry = {
  id: 2,
  title: 'What&#8217;s new',
  // eslint-disable-next-line no-script-url
  link: 'javascript:alert(1)',
  time: 1700000200,
  time_added: 1700000300,
  feed: RssFeedReleasesResponse.name,
  feed_id: RssFeedReleasesResponse.id,
  dupe: null,
  auto_search: false,
};

export const RssEntryListResponse = [RssEntryQueuedResponse, RssEntryNewsResponse];
