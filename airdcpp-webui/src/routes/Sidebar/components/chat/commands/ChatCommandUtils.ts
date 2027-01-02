import UserConstants from '@/constants/UserConstants';
import { APISocket } from '@/services/SocketService';
import { hasAccess } from '@/utils/AuthUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

// Texts of the commands
export const CHAT_COMMAND_MODULE = [UI.Modules.COMMON, 'chatCommands'];

type CommandData = Pick<UI.ChatCommandData, 'moduleT'>;

// Get a translated text with parameters
export const formatText = (
  { moduleT }: CommandData,
  key: string,
  defaultValue: string,
  replace: Record<string, string | number> = {},
) => moduleT.t(key, { defaultValue, replace });

export const getUsageError = (command: string, params: string, data: CommandData) =>
  new Error(
    formatText(data, 'usage', 'Usage: /{{command}} {{params}}', {
      command,
      params,
    }),
  );

// Returns a list with one "caption: value" per line, empty values are left out
export const formatList = (
  { moduleT }: CommandData,
  items: [string, string | number | null | undefined][],
) =>
  items
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([caption, value]) => `${moduleT.translate(caption)}: ${value}`)
    .join('\n');

export const formatSection = (
  { moduleT }: CommandData,
  header: string,
  content: string,
) => `${moduleT.translate(header)}\n\n${content}`;

export const formatPercentage = (value: number, total: number) =>
  `${total > 0 ? Math.round((value / total) * 100) : 0}%`;

export const parseNumber = (text: string, min: number, max = Number.MAX_SAFE_INTEGER) => {
  if (!/^\d+$/.test(text)) {
    return null;
  }

  const value = Number.parseInt(text, 10);
  return value >= min && value <= max ? value : null;
};

const isCommand = (text: string) => text.startsWith('/');

// Split a message into the name of the command (in lower case) and its parameters
export const parseChatCommand = (text: string) => {
  if (!isCommand(text)) {
    return null;
  }

  const [name] = text.substring(1).split(/\s/, 1);
  return {
    name: name.toLowerCase(),
    params: text.substring(name.length + 1).trim(),
  };
};

export const findChatCommand = (name: string, commands: UI.ChatCommandList) =>
  commands.find((command) => command.name === name || command.aliases?.includes(name));

export const canUseChatCommand = (
  { access }: UI.ChatCommand,
  session: UI.AuthenticatedSession,
) => !access || hasAccess(session, access);

// Find out whether the text may contain a password
export const isSecretCommand = (text: string) =>
  parseChatCommand(text)?.name === 'password';

const MAX_USERS = 100;

interface UserMatch {
  user: API.HubUser;

  // Text after the nick
  rest: string;
}

// Find the user from the beginning of the text, the nick may also contain spaces
export const findHubUser = async (
  text: string,
  hubUrl: string,
  socket: APISocket,
): Promise<UserMatch | null> => {
  const users = await socket.post<API.HubUser[]>(UserConstants.SEARCH_NICKS_URL, {
    pattern: text.split(/\s/, 1)[0],
    max_results: MAX_USERS,
    ignore_prefixes: false,
    hub_urls: [hubUrl],
  });

  const find = (normalize: (value: string) => string) =>
    users
      .filter(({ nick }) => `${normalize(text)} `.startsWith(`${normalize(nick)} `))
      .reduce<API.HubUser | null>(
        (best, user) => (best && best.nick.length >= user.nick.length ? best : user),
        null,
      );

  // There may be similar nicks with a different case
  const user = find((value) => value) ?? find((value) => value.toLowerCase());
  return user && { user, rest: text.substring(user.nick.length).trim() };
};
