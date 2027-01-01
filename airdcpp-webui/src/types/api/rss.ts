import { MatchMethodEnum } from './auto-search';
import { Dupe } from './common';

export const enum RssFilterActionEnum {
  DOWNLOAD = 'download',
  ADD_AUTO_SEARCH = 'add_auto_search',
  REMOVE = 'remove',
}

export interface RssFilter {
  pattern: string;
  match_method: MatchMethodEnum;
  action: RssFilterActionEnum;
  target: string;
  group: string;
  // 0 = never
  expire_days: number;
  skip_dupes: boolean;
  exact_match: boolean;
  format_time: boolean;
}

export interface RssFeedBase {
  name: string;
  url: string;
  enabled: boolean;
  // Minutes
  update_interval: number;
  filters: RssFilter[];
}

export interface RssFeed extends RssFeedBase {
  id: number;
  last_update: number;
  last_error: string;
  entry_count: number;
}

export interface RssEntry {
  id: number;
  title: string;
  link: string;
  time: number;
  time_added: number;
  feed: string;
  feed_id: number;
  dupe: Dupe | null;
  auto_search: boolean;
}
