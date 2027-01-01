import { MockHintedUser1Response, MockHintedUserOfflineResponse } from './user';

import * as API from '@/types/api';

export const FavoriteUserOnlineResponse: API.FavoriteUser = {
  id: MockHintedUser1Response.cid,
  user: {
    ...MockHintedUser1Response,
    flags: [...MockHintedUser1Response.flags, 'favorite', 'reserved_slot'],
  },
  description: 'Online description',
  hubs: MockHintedUser1Response.hub_names,
  last_seen: 0,
  auto_grant_slot: false,
  ignore_speed_limit: true,
};

export const FavoriteUserOfflineResponse: API.FavoriteUser = {
  id: MockHintedUserOfflineResponse.cid,
  user: MockHintedUserOfflineResponse,
  description: '',
  hubs: MockHintedUserOfflineResponse.hub_url,
  last_seen: 1700000000,
  auto_grant_slot: false,
  ignore_speed_limit: false,
};

export const FavoriteUserListResponse = [
  FavoriteUserOnlineResponse,
  FavoriteUserOfflineResponse,
];
