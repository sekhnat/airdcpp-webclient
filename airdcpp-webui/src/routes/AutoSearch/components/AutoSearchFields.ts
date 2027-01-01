import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { AutoSearchUpdate } from '@/services/api/AutoSearchApi';

export const ActionCaptions: Record<API.AutoSearchActionEnum, string> = {
  [API.AutoSearchActionEnum.DOWNLOAD]: 'Download',
  [API.AutoSearchActionEnum.QUEUE]: 'Add to queue (paused)',
  [API.AutoSearchActionEnum.REPORT]: 'Report only',
};

export const MatchMethodCaptions: Record<API.MatchMethodEnum, string> = {
  [API.MatchMethodEnum.PARTIAL]: 'Plain text',
  [API.MatchMethodEnum.EXACT]: 'Exact match',
  [API.MatchMethodEnum.REGEX]: 'Regular expression',
  [API.MatchMethodEnum.WILDCARD]: 'Wildcards',
};

// Monday first
const Days = [
  { id: '1', name: 'Monday' },
  { id: '2', name: 'Tuesday' },
  { id: '3', name: 'Wednesday' },
  { id: '4', name: 'Thursday' },
  { id: '5', name: 'Friday' },
  { id: '6', name: 'Saturday' },
  { id: '0', name: 'Sunday' },
];

export const toOptions = (captions: Record<string, string>) =>
  Object.keys(captions).map((id) => ({ id, name: captions[id] }));

const { STRING, TEXT, NUMBER, BOOLEAN, DIRECTORY_PATH, STRUCT, LIST } = {
  STRING: API.SettingTypeEnum.STRING,
  TEXT: API.SettingTypeEnum.TEXT,
  NUMBER: API.SettingTypeEnum.NUMBER,
  BOOLEAN: API.SettingTypeEnum.BOOLEAN,
  DIRECTORY_PATH: API.SettingTypeEnum.DIRECTORY_PATH,
  STRUCT: API.SettingTypeEnum.STRUCT,
  LIST: API.SettingTypeEnum.LIST,
};

export const getFields = (isNew: boolean): UI.FormFieldDefinition[] => [
  {
    key: 'general',
    title: 'General',
    type: STRUCT,
    definitions: [
      {
        key: 'search_string',
        title: 'Search string',
        type: isNew ? TEXT : STRING,
        help: isNew ? 'Each line is added as its own auto search' : undefined,
      },
      {
        key: 'file_type',
        title: 'File type',
        type: STRING,
        optional: true,
      },
      {
        key: 'action',
        title: 'Action',
        type: STRING,
        options: toOptions(ActionCaptions),
        help: 'Reports are shown in the chat of the hub where the item was found',
      },
      {
        key: 'target',
        title: 'Target directory',
        type: DIRECTORY_PATH,
        optional: true,
      },
      {
        key: 'remove_after_hit',
        title: 'Remove after the first hit',
        type: BOOLEAN,
      },
      {
        key: 'expire_date',
        title: 'Expiry date',
        type: STRING,
        optional: true,
        help: 'Leave empty to search until the item is removed',
      },
      {
        key: 'group',
        title: 'Group',
        type: STRING,
        optional: true,
      },
    ],
  },
  {
    key: 'matching',
    title: 'Matching of results',
    type: STRUCT,
    definitions: [
      {
        key: 'match_method',
        title: 'Match type',
        type: STRING,
        options: toOptions(MatchMethodCaptions),
      },
      {
        key: 'match_pattern',
        title: 'Pattern',
        type: STRING,
        optional: true,
        help: 'The search string is used if the pattern is empty',
      },
      {
        key: 'excluded',
        title: 'Excluded words',
        type: STRING,
        optional: true,
      },
      {
        key: 'match_full_path',
        title: 'Match the full path instead of the name',
        type: BOOLEAN,
      },
      {
        key: 'user_pattern',
        title: 'Nick of the user',
        type: STRING,
        optional: true,
        help: 'You may use wildcards and separate multiple nicks with |',
      },
      {
        key: 'user_exclude',
        title: 'Ignore the matching users instead of accepting only them',
        type: BOOLEAN,
      },
      {
        key: 'check_queued',
        title: `Don't download directories that are already in queue`,
        type: BOOLEAN,
      },
      {
        key: 'check_shared',
        title: `Don't download directories that are already in share`,
        type: BOOLEAN,
      },
    ],
  },
  {
    key: 'times',
    title: 'Search times',
    type: STRUCT,
    definitions: [
      {
        key: 'search_days',
        title: 'Days',
        type: LIST,
        item_type: STRING,
        options: Days,
      },
      {
        key: 'start_time',
        title: 'Start time',
        type: STRING,
      },
      {
        key: 'end_time',
        title: 'End time',
        type: STRING,
      },
    ],
  },
  {
    key: 'numbers',
    title: 'Incrementing numbers and dates',
    type: STRUCT,
    definitions: [
      {
        key: 'use_params',
        title: 'Use parameters in the search string and pattern',
        type: BOOLEAN,
        // eslint-disable-next-line max-len
        help: '%[inc] is replaced with the current number, which is increased after the download has finished. Dates can be added with %Y (year), %m (month) and %d (day).',
      },
      {
        key: 'current_number',
        title: 'Current number',
        type: NUMBER,
        min: 0,
      },
      {
        key: 'max_number',
        title: 'Last number',
        type: NUMBER,
        min: 0,
        help: 'The item will expire after this number has been downloaded (0 = no limit)',
      },
      {
        key: 'number_length',
        title: 'Minimum length of the number',
        type: NUMBER,
        min: 1,
        max: 10,
        help: 'Zeros are added in front of shorter numbers',
      },
    ],
  },
];

type GeneralFields = Pick<
  API.AutoSearchBase,
  'search_string' | 'action' | 'target' | 'remove_after_hit' | 'group'
> & {
  file_type: string | null;
  // YYYY-MM-DD
  expire_date: string | null;
};

type TimeFields = Pick<API.AutoSearchBase, 'start_time' | 'end_time'> & {
  search_days: string[];
};

export interface AutoSearchFormValue extends UI.FormValueMap {
  general: GeneralFields;
  matching: Pick<
    API.AutoSearchBase,
    | 'match_method'
    | 'match_pattern'
    | 'excluded'
    | 'match_full_path'
    | 'user_pattern'
    | 'user_exclude'
    | 'check_queued'
    | 'check_shared'
  >;
  times: TimeFields;
  numbers: Pick<
    API.AutoSearchBase,
    'use_params' | 'current_number' | 'max_number' | 'number_length'
  >;
}

const pad = (value: number) => String(value).padStart(2, '0');

// Use local dates
export const timeToDate = (time: number) => {
  if (!time) {
    return null;
  }

  const date = new Date(time * 1000);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// The item will expire at the end of the day
export const dateToTime = (date: string | null) => {
  if (!date) {
    return null;
  }

  const [year, month, day] = date.split('-').map(Number);
  return Math.floor(new Date(year, month - 1, day, 23, 59, 59).getTime() / 1000);
};

export const toFormValue = (item: API.AutoSearch): AutoSearchFormValue => {
  return {
    general: {
      search_string: item.search_string,
      file_type: item.file_type.id,
      action: item.action,
      target: item.target,
      remove_after_hit: item.remove_after_hit,
      expire_date: timeToDate(item.expire_time),
      group: item.group,
    },
    matching: item,
    times: {
      search_days: item.search_days.map(String),
      start_time: item.start_time,
      end_time: item.end_time,
    },
    numbers: item,
  };
};

export const fromFormValue = ({
  general = {},
  matching,
  times = {},
  numbers,
}: {
  [K in keyof AutoSearchFormValue]?: Partial<AutoSearchFormValue[K]>;
}): AutoSearchUpdate => {
  const { expire_date, ...otherGeneral } = general as Partial<GeneralFields>;
  const { search_days, ...otherTimes } = times as Partial<TimeFields>;
  return {
    ...otherGeneral,
    ...(expire_date !== undefined && { expire_time: dateToTime(expire_date) }),
    ...matching,
    ...otherTimes,
    ...(search_days && { search_days: search_days.map(Number) }),
    ...numbers,
  };
};
