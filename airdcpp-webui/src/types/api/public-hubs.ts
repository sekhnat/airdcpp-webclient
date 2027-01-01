export const enum PublicHubListStateEnum {
  IDLE = 'idle',
  DOWNLOADING = 'downloading',
  FAILED = 'failed',
}

export interface PublicHubList {
  id: number;
  url: string;
  state: PublicHubListStateEnum;
  error: string;
  // 0 = never
  last_update: number;
  hub_count: number;
}

export interface PublicHub {
  id: number;
  name: string;
  description: string;
  hub_url: string;
  users: number;
  country: string;
  shared: number;
  min_share: number;
  min_slots: number;
  max_hubs: number;
  max_users: number;
  // 0-1
  reliability: number;
  rating: string;
  list_id: number;
}
