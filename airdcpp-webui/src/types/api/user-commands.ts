export const enum UserCommandTypeEnum {
  SEPARATOR = 'separator',
  RAW = 'raw',
  CHAT = 'chat',
  PRIVATE_MESSAGE = 'private_message',
}

export const enum UserCommandContextEnum {
  HUB = 'hub',
  USER = 'user',
  SEARCH = 'search',
  FILELIST = 'filelist',
}

export interface UserCommandBase {
  type: UserCommandTypeEnum;
  name: string;
  command: string;
  nick: string;
  hub_url: string;
  contexts: UserCommandContextEnum[];
  once: boolean;
}

export interface UserCommand extends UserCommandBase {
  id: number;
}
