import { FilelistAPIActions } from '@/actions/store/FilelistActions';
import { getLogUrl } from '@/actions/ui/log';
import HashConstants from '@/constants/HashConstants';
import QueueConstants from '@/constants/QueueConstants';
import SettingConstants from '@/constants/SettingConstants';
import TransferConstants from '@/constants/TransferConstants';
import UserConstants from '@/constants/UserConstants';
import { findLog } from '@/services/api/LogApi';
import { refresh, refreshVirtual } from '@/services/api/ShareApi';
import { APISocket } from '@/services/SocketService';
import { searchStringForeground } from '@/utils/SearchUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { formatText, getUsageError, parseNumber } from './ChatCommandUtils';
import { openWhois, ShareStatusCommands, StatusCommands } from './StatusCommands';

type Data = UI.ChatCommandData;
type ClearHandler = (id: API.IdType, socket: APISocket) => Promise<any>;

// Users

const GRANT_MINUTES = 10;

export const grantSlot = async (user: UI.ActionUserType, data: Data) => {
  await data.socket.post(`${UserConstants.SLOTS_URL}/${user.cid}`, {
    hub_url: user.hub_url,
    duration: GRANT_MINUTES * 60,
  });

  return formatText(
    data,
    'slotGranted',
    'An extra slot was granted for {{nick}} ({{minutes}} minutes)',
    { nick: user.nick ?? user.nicks ?? '', minutes: GRANT_MINUTES },
  );
};

export const openFilelist = (user: UI.ActionUserType, data: Data) =>
  FilelistAPIActions.createRemoteSession({ user }, data);

// Logs

export const openLog = async (
  data: Data,
  chatLogs: { [param in string]: API.LogFindData },
) => {
  const logs: typeof chatLogs = {
    ...chatLogs,
    system: { type: 'system' },
    downloads: { type: 'downloads' },
    uploads: { type: 'uploads' },
  };

  const findData = logs[data.params.toLowerCase()];
  if (!findData) {
    const names = Object.keys(logs).filter(Boolean);
    throw getUsageError('log', `[${names.join('|')}]`, data);
  }

  const { path } = await findLog(findData, data.socket);
  await data.navigate(getLogUrl(path));
};

// Share

const handleRefresh = async (data: Data) => {
  const { params, socket } = data;
  if (!params) {
    await refresh(false, socket);
  } else if (params.toLowerCase() === 'incoming') {
    await refresh(true, socket);
  } else {
    // Name of the directory in the share
    const path = params.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    try {
      await refreshVirtual(`/${path}/`, socket);
    } catch (e) {
      throw new Error(
        formatText(data, 'refreshFailed', 'Failed to refresh {{path}}: {{error}}', {
          path,
          error: (e as Error).message,
        }),
        { cause: e },
      );
    }
  }

  return formatText(data, 'refreshQueued', 'The share will be refreshed');
};

const createMaintenanceHandler = (verify: boolean) => async (data: Data) => {
  await data.socket.post(HashConstants.OPTIMIZE_DATABASE_URL, { verify });
  return formatText(
    data,
    'maintenanceStarted',
    'The maintenance of the hash database was started',
  );
};

const handleCalculatePriorities = async (data: Data) => {
  await data.socket.post(QueueConstants.CALCULATE_PRIORITIES_URL);
  return formatText(
    data,
    'prioritiesCalculated',
    'The automatic priorities are being calculated, see the events for the results',
  );
};

// Limits

const saveSettings = (settings: object, socket: APISocket) =>
  socket.post(SettingConstants.ITEMS_SET_URL, settings);

const getNumberParam = (data: Data, min: number, max?: number) => {
  const value = parseNumber(data.params, min, max);
  if (value === null) {
    throw new Error(
      max === undefined
        ? formatText(data, 'invalidMinNumber', 'Enter a number of at least {{min}}', {
            min,
          })
        : formatText(
            data,
            'invalidNumber',
            'Enter a number between {{min}} and {{max}}',
            {
              min,
              max,
            },
          ),
    );
  }

  return value;
};

const MAX_SLOTS = 250;

const handleSlots = async (data: Data) => {
  const { socket } = data;
  const value = getNumberParam(data, 1, MAX_SLOTS);
  await saveSettings({ upload_slots: value }, socket);

  const { upload_auto_limits } = await socket.post<{ upload_auto_limits: boolean }>(
    SettingConstants.ITEMS_GET_URL,
    { keys: ['upload_auto_limits'] },
  );

  const saved = formatText(data, 'slotsSaved', 'Upload slots: {{value}}', { value });
  if (!upload_auto_limits) {
    return saved;
  }

  return `${saved}\n${formatText(
    data,
    'autoLimitsEnabled',
    'This has no effect as the upload limits are configured automatically. You can change it in the settings.',
  )}`;
};

const handleExtraSlots = async (data: Data) => {
  const value = getNumberParam(data, 1);
  await saveSettings({ upload_minislots: value }, data.socket);
  return formatText(data, 'extraSlotsSaved', 'Extra slots for small files: {{value}}', {
    value,
  });
};

const MIN_SMALL_FILE_SIZE = 64;

const handleSmallFileSize = async (data: Data) => {
  const value = getNumberParam(data, MIN_SMALL_FILE_SIZE);
  await saveSettings({ upload_minislot_size: value }, data.socket);
  return formatText(
    data,
    'smallFileSizeSaved',
    'Maximum size of small files: {{value}} KiB',
    { value },
  );
};

const MAX_SPEED_LIMIT = 1024 * 1024;

const createLimitHandler =
  (key: 'limit_up' | 'limit_down', caption: string) => async (data: Data) => {
    const value = getNumberParam(data, 0, MAX_SPEED_LIMIT);

    // Changes the alternative limit if it's in use
    await data.socket.post(TransferConstants.LIMITS_URL, { [key]: value });

    const { moduleT, formatter } = data;
    const limit = value
      ? formatter.formatUnitsPerSecond(`${value} ${formatter.formatUnit('KiB')}`)
      : moduleT.translate('Disabled');
    return `${moduleT.translate(caption)}: ${limit}`;
  };

// Commands that are available in all chats
export const buildChatCommands = (
  editAccess: API.AccessEnum,
  clearAPIAction: ClearHandler,
  storeSelector: UI.MessageStoreSelector,
  sessionCommands: UI.ChatCommandList = [],
): UI.ChatCommandList => [
  {
    name: 'clear',
    aliases: ['cls'],
    help: 'Clear message cache',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: editAccess,
    handler: async ({ chatSession, sessionStore, socket }) => {
      await clearAPIAction(chatSession.id, socket);

      // There is no event if there are only private messages
      storeSelector(sessionStore).messages.clearMessages(chatSession.id);
    },
  },
  {
    name: 'me',
    params: '<message>',
    help: 'Send message in third person',
    category: UI.ChatCommandCategoryEnum.CHAT,
    handler: ({ params, chatApi, chatSession, socket }) => {
      chatApi.sendChatMessage(socket, chatSession, { text: params, third_person: true });
    },
  },
  {
    name: 'close',
    help: 'Close the chat',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: editAccess,
    handler: ({ chatApi, chatSession, socket }) =>
      chatApi.removeSession(chatSession, socket),
  },
  ...sessionCommands,
  {
    name: 'search',
    params: '<text>',
    help: 'Search for files',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.SEARCH,
    handler: ({ params, location, navigate }) =>
      searchStringForeground(params, location, navigate),
  },
  {
    name: 'whois',
    params: '<ip>',
    help: 'Open the public information about an IP address (RIPE)',
    category: UI.ChatCommandCategoryEnum.USERS,
    handler: openWhois,
  },
  {
    name: 'slots',
    params: '<number>',
    help: 'Set the number of upload slots',
    category: UI.ChatCommandCategoryEnum.LIMITS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: handleSlots,
  },
  {
    name: 'extraslots',
    params: '<number>',
    help: 'Set the number of extra slots for small files',
    category: UI.ChatCommandCategoryEnum.LIMITS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: handleExtraSlots,
  },
  {
    name: 'smallfilesize',
    params: '<KiB>',
    help: 'Set the maximum size of small files',
    category: UI.ChatCommandCategoryEnum.LIMITS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: handleSmallFileSize,
  },
  {
    name: 'upload',
    params: '<KiB/s>',
    help: 'Set the upload limit (0 = no limit)',
    category: UI.ChatCommandCategoryEnum.LIMITS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: createLimitHandler('limit_up', 'Upload limit'),
  },
  {
    name: 'download',
    params: '<KiB/s>',
    help: 'Set the download limit (0 = no limit)',
    category: UI.ChatCommandCategoryEnum.LIMITS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: createLimitHandler('limit_down', 'Download limit'),
  },
  ...StatusCommands,
  {
    name: 'refresh',
    params: '[incoming|directory]',
    help: 'Refresh the whole share, incoming directories or a directory',
    category: UI.ChatCommandCategoryEnum.SHARE,
    access: API.AccessEnum.SHARE_EDIT,
    handler: handleRefresh,
  },
  {
    name: 'optimizedb',
    help: 'Remove unused entries from the hash database',
    category: UI.ChatCommandCategoryEnum.SHARE,
    access: API.AccessEnum.SHARE_EDIT,
    handler: createMaintenanceHandler(false),
  },
  {
    name: 'verifydb',
    help: 'Optimize the hash database and check its integrity',
    category: UI.ChatCommandCategoryEnum.SHARE,
    access: API.AccessEnum.SHARE_EDIT,
    handler: createMaintenanceHandler(true),
  },
  ...ShareStatusCommands,
  {
    name: 'calcprio',
    help: 'Calculate the automatic priorities of the queue',
    category: UI.ChatCommandCategoryEnum.QUEUE,
    access: API.AccessEnum.QUEUE_EDIT,
    handler: handleCalculatePriorities,
  },
];
