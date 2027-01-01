import * as API from '@/types/api';

export const UserCommandRawResponse: API.UserCommand = {
  id: 10,
  type: API.UserCommandTypeEnum.RAW,
  name: 'Admin/Raw command',
  command: 'HTST %[userSID]\n',
  nick: '',
  hub_url: 'adcs://example.com:1511',
  contexts: [API.UserCommandContextEnum.USER, API.UserCommandContextEnum.FILELIST],
  once: false,
};

export const UserCommandSeparatorResponse: API.UserCommand = {
  id: 11,
  type: API.UserCommandTypeEnum.SEPARATOR,
  name: '',
  command: '',
  nick: '',
  hub_url: '',
  contexts: [API.UserCommandContextEnum.HUB],
  once: false,
};

export const UserCommandListResponse = [
  UserCommandRawResponse,
  UserCommandSeparatorResponse,
];
