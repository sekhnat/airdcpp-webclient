import * as API from '@/types/api';

export const PublicHubList1Response: API.PublicHubList = {
  id: 1,
  url: 'https://example.com/hublist.xml.bz2',
  state: API.PublicHubListStateEnum.IDLE,
  error: '',
  last_update: 1700000000,
  hub_count: 2,
};

export const PublicHubList2Response: API.PublicHubList = {
  id: 2,
  url: 'https://example.org/hubs.xml',
  state: API.PublicHubListStateEnum.FAILED,
  error: '404 Not Found',
  last_update: 0,
  hub_count: 0,
};

export const PublicHubListsResponse = [PublicHubList1Response, PublicHubList2Response];

export const PublicHub1Response: API.PublicHub = {
  id: 1,
  name: 'Example hub',
  description: 'Hub for examples',
  hub_url: 'adcs://hub.example.com:2780',
  users: 250,
  country: 'Finland',
  shared: 1024 ** 5,
  min_share: 1024 ** 3,
  min_slots: 2,
  max_hubs: 10,
  max_users: 1000,
  reliability: 0.987,
  rating: 'AA',
  list_id: PublicHubList1Response.id,
};

export const PublicHub2Response: API.PublicHub = {
  ...PublicHub1Response,
  id: 2,
  name: 'Small hub',
  description: '',
  hub_url: 'dchub://small.example.com',
  users: 5,
  country: '',
  shared: 0,
  min_share: 0,
  min_slots: 0,
  max_hubs: 0,
  max_users: 0,
  reliability: 0,
  rating: '',
};

export const PublicHubsResponse = [PublicHub1Response, PublicHub2Response];
