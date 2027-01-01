import { PriorityEnum } from './common';

export const enum AutoSearchActionEnum {
  DOWNLOAD = 'download',
  QUEUE = 'queue',
  REPORT = 'report',
}

export const enum MatchMethodEnum {
  PARTIAL = 'partial',
  REGEX = 'regex',
  WILDCARD = 'wildcard',
  EXACT = 'exact',
}

export const enum AutoSearchStatusEnum {
  DISABLED = 'disabled',
  EXPIRED = 'expired',
  MANUAL = 'manual',
  SEARCHING = 'searching',
  COLLECTING = 'collecting',
  WAITING = 'waiting',
  POST_SEARCH = 'post_search',
  QUEUED = 'queued',
  FILES_MISSING = 'files_missing',
  SHARING_FAILED = 'sharing_failed',
}

export interface AutoSearchBase {
  search_string: string;
  action: AutoSearchActionEnum;
  target: string;
  remove_after_hit: boolean;
  // 0 = never
  expire_time: number;
  group: string;

  match_method: MatchMethodEnum;
  // Empty if the search string is used
  match_pattern: string;
  match_full_path: boolean;
  excluded: string;
  user_pattern: string;
  user_exclude: boolean;
  check_queued: boolean;
  check_shared: boolean;

  // 0 = Sunday
  search_days: number[];
  // HH:MM
  start_time: string;
  end_time: string;

  use_params: boolean;
  current_number: number;
  max_number: number;
  number_length: number;
}

export interface AutoSearchBundles {
  str: string;
  queued: {
    id: number;
    name: string;
    target: string;
  }[];
  finished: {
    path: string;
    time_finished: number;
  }[];
}

export interface AutoSearch extends AutoSearchBase {
  id: number;
  display_name: string;
  enabled: boolean;
  file_type: {
    id: string;
    str: string;
  };
  status: {
    id: AutoSearchStatusEnum;
    str: string;
  };
  last_search: number;
  time_added: number;
  priority: PriorityEnum;
  last_error: string;
  bundles: AutoSearchBundles;
}

export interface AutoSearchStatus {
  // 0 if there is nothing to search for
  next_search: number;
  has_hubs: boolean;
  queue_overflow: boolean;
}

export type AutoSearchGroup = string;
