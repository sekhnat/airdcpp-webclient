import * as API from '@/types/api';

export const AutoSearchDefaultsResponse: API.AutoSearch = {
  id: 900,
  display_name: '',
  search_string: '',
  enabled: true,
  file_type: { id: 'any', str: 'Any' },
  action: API.AutoSearchActionEnum.DOWNLOAD,
  target: '/home/user/Downloads/',
  remove_after_hit: false,
  expire_time: 0,
  group: '',
  status: { id: API.AutoSearchStatusEnum.SEARCHING, str: 'Active' },
  last_search: 0,
  time_added: 1700000000,
  priority: API.PriorityEnum.HIGHEST,
  last_error: '',
  bundles: { str: '', queued: [], finished: [] },
  match_method: API.MatchMethodEnum.PARTIAL,
  match_pattern: '',
  match_full_path: false,
  excluded: '',
  user_pattern: '',
  user_exclude: false,
  check_queued: true,
  check_shared: true,
  search_days: [0, 1, 2, 3, 4, 5, 6],
  start_time: '00:00',
  end_time: '23:59',
  use_params: false,
  current_number: 1,
  max_number: 0,
  number_length: 2,
};

export const AutoSearchSeriesResponse: API.AutoSearch = {
  ...AutoSearchDefaultsResponse,
  id: 901,
  display_name: 'Example.Show.03 (Example.Show.%[inc])',
  search_string: 'Example.Show.%[inc]',
  file_type: { id: 'directory', str: 'Directory' },
  group: 'Series',
  last_search: 1700001000,
  last_error: 'Example.Show.03 has been queued already',
  use_params: true,
  current_number: 3,
  max_number: 10,
  search_days: [1, 3],
  bundles: {
    str: '1 finished bundle(s)',
    queued: [],
    finished: [
      { path: '/home/user/Downloads/Example.Show.02/', time_finished: 1700000500 },
    ],
  },
};

export const AutoSearchDisabledResponse: API.AutoSearch = {
  ...AutoSearchDefaultsResponse,
  id: 902,
  display_name: 'Some old item',
  search_string: 'Some old item',
  enabled: false,
  status: { id: API.AutoSearchStatusEnum.DISABLED, str: 'Disabled' },
};

export const AutoSearchListResponse = [
  AutoSearchSeriesResponse,
  AutoSearchDisabledResponse,
];

export const AutoSearchGroupsResponse: API.AutoSearchGroup[] = [
  'Failed Bundles',
  'Series',
];

export const AutoSearchStatusResponse: API.AutoSearchStatus = {
  next_search: 0,
  has_hubs: true,
  queue_overflow: false,
};
