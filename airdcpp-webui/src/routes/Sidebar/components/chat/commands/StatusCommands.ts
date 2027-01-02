import ConnectivityConstants from '@/constants/ConnectivityConstants';
import FilesystemConstants from '@/constants/FilesystemConstants';
import HashConstants from '@/constants/HashConstants';
import HubConstants from '@/constants/HubConstants';
import LinkConstants from '@/constants/LinkConstants';
import ShareConstants from '@/constants/ShareConstants';
import SystemConstants from '@/constants/SystemConstants';
import TransferConstants from '@/constants/TransferConstants';
import { APISocket } from '@/services/SocketService';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  formatList,
  formatPercentage,
  formatSection,
  formatText,
} from './ChatCommandUtils';

type Data = UI.ChatCommandData;

const formatUptime = (seconds: number) => {
  const pad = (value: number) => value.toString().padStart(2, '0');
  const days = Math.floor(seconds / 86400);
  const time = [
    Math.floor((seconds % 86400) / 3600),
    Math.floor((seconds % 3600) / 60),
    Math.floor(seconds % 60),
  ]
    .map(pad)
    .join(':');
  return days ? `${days} d ${time}` : time;
};

const formatOptional = <ValueT>(
  value: ValueT | null,
  formatter: (value: ValueT) => string,
) => (value === null ? null : formatter(value));

const getResources = (socket: APISocket) =>
  socket.get<API.SystemResources>(SystemConstants.RESOURCES_URL);

const getTransferredBytes = (socket: APISocket) =>
  socket.get<API.TransferredBytes>(TransferConstants.TRANSFERRED_BYTES_URL);

const getVolumes = (socket: APISocket) =>
  socket.get<API.DiskSpaceInfo[]>(FilesystemConstants.VOLUMES_URL);

const getClientUptime = ({ session }: Data) =>
  formatUptime(Math.max(0, Date.now() / 1000 - session.system_info.client_started));

const formatMemory = (
  current: number | null,
  total: number | null,
  { formatter: { formatSize } }: Data,
) =>
  [current, total].map((value) => (value === null ? '-' : formatSize(value))).join(' / ');

const getRatioItems = (
  bytes: API.TransferredBytes,
  { formatter: { formatSize } }: Data,
): [string, string][] => {
  const downloaded = bytes.start_total_downloaded + bytes.session_downloaded;
  const uploaded = bytes.start_total_uploaded + bytes.session_uploaded;
  return [
    ['Ratio', downloaded > 0 ? (uploaded / downloaded).toFixed(2) : '∞'],
    ['Uploaded', formatSize(uploaded)],
    ['Downloaded', formatSize(downloaded)],
  ];
};

const sumVolumes = (
  volumes: API.DiskSpaceInfo[],
  { formatter: { formatSize } }: Data,
) => {
  const sum = (key: 'free_space' | 'total_space') =>
    formatSize(volumes.reduce((total, volume) => total + volume[key], 0));
  return `${sum('free_space')} / ${sum('total_space')}`;
};

const handleRatio = async (data: Data) => {
  const bytes = await getTransferredBytes(data.socket);
  return getRatioItems(bytes, data)
    .map((item) => formatList(data, [item]))
    .join(' | ');
};

const handleUptime = async (data: Data) => {
  const resources = await getResources(data.socket);
  return formatList(data, [
    ['Uptime', getClientUptime(data)],
    ['System uptime', formatOptional(resources.system_uptime, formatUptime)],
  ]);
};

const handleStats = async (data: Data) => {
  const { socket, session, formatter } = data;
  const [resources, bytes] = await Promise.all([
    getResources(socket),
    getTransferredBytes(socket),
  ]);

  return `${session.system_info.client_version}\n${formatList(data, [
    ['Uptime', getClientUptime(data)],
    ['Processor time', formatOptional(resources.process_cpu_time, formatUptime)],
    [
      'Memory usage (current / peak)',
      formatMemory(resources.process_memory, resources.process_memory_peak, data),
    ],
    ['Uploaded in this session', formatter.formatSize(bytes.session_uploaded)],
    ['Downloaded in this session', formatter.formatSize(bytes.session_downloaded)],
    ...getRatioItems(bytes, data),
    ['System', resources.os],
    ['System uptime', formatOptional(resources.system_uptime, formatUptime)],
    ['Processor', resources.cpu],
  ])}`;
};

const handleInfo = async (data: Data) => {
  const [resources, volumes, bytes] = await Promise.all([
    getResources(data.socket),
    getVolumes(data.socket),
    getTransferredBytes(data.socket),
  ]);

  return formatList(data, [
    ['System', resources.os],
    ['Processor', resources.cpu],
    [
      'Memory (available / total)',
      formatMemory(resources.memory_available, resources.memory_total, data),
    ],
    ['Disk space (free / total)', sumVolumes(volumes, data)],
    ...getRatioItems(bytes, data),
  ]);
};

const handleDiskSpace = async (data: Data) => {
  const volumes = await getVolumes(data.socket);
  return formatList(data, [['Disk space (free / total)', sumVolumes(volumes, data)]]);
};

const handleDisks = async (data: Data) => {
  const { formatSize } = data.formatter;
  const volumes = await getVolumes(data.socket);
  const disks = volumes.map(
    ({ path, free_space, total_space }) =>
      `\t${path}: ${formatSize(free_space)} / ${formatSize(total_space)}`,
  );

  return `${data.moduleT.translate('Disk space (free / total)')}\n\n${disks.join('\n')}\n\n${formatList(
    data,
    [
      ['Total', sumVolumes(volumes, data)],
      ['Disks', volumes.length],
    ],
  )}`;
};

const handleAway = async (data: Data) => {
  const { socket } = data;
  const { id } = await socket.get<API.AwayState>(SystemConstants.AWAY_STATE_URL);
  const away = id === API.AwayEnum.OFF;
  await socket.post(SystemConstants.AWAY_STATE_URL, { away });
  return away
    ? formatText(data, 'awayEnabled', 'Away mode was enabled')
    : formatText(data, 'awayDisabled', 'Away mode was disabled');
};

const handleConnection = async (data: Data) => {
  const status = await data.socket.get<API.ConnectivityStatus>(
    ConnectivityConstants.STATUS_URL,
  );

  const formatProtocol = (
    protocol: string,
    {
      text,
      external_ip,
      bind_address,
      auto_detect,
      enabled,
    }: API.ConnectivityProtocolStatus,
  ) => {
    const { formatBoolean } = data.formatter;
    const items: Parameters<typeof formatList>[1] = [['Status', text]];
    if (enabled) {
      items.push(
        ['Automatic detection', formatBoolean(auto_detect)],
        ['External address', external_ip],
        ['Bound address', bind_address],
      );
    }

    return `${protocol}\n${formatList(data, items)}`;
  };

  return [
    formatProtocol('IPv4', status.status_v4),
    formatProtocol('IPv6', status.status_v6),
    formatList(data, [
      ['Transfer port', status.tcp_port],
      ['Encrypted transfer port', status.tls_port],
      ['Search port', status.udp_port],
    ]),
  ].join('\n\n');
};

const handleSpeed = async (data: Data) => {
  const { formatSpeed } = data.formatter;
  const stats = await data.socket.get<API.TransferStats>(
    TransferConstants.STATISTICS_URL,
  );
  return formatList(data, [
    ['Downloading', `${formatSpeed(stats.speed_down)} [${stats.downloads}]`],
    ['Uploading', `${formatSpeed(stats.speed_up)} [${stats.uploads}]`],
  ]);
};

const handleVersion = (data: Data) =>
  formatList(data, [
    ['Application version', data.session.system_info.client_version],
    ['Web UI version', UI_VERSION],
  ]);

const handleClientStats = async (data: Data) => {
  const { formatSize, formatConnection } = data.formatter;
  const stats = await data.socket.get<API.HubStats | undefined>(HubConstants.STATS_URL);
  if (!stats) {
    return formatText(data, 'noHubs', 'There are no users in the hubs');
  }

  const formatCount = (count: number) =>
    `${count} (${formatPercentage(count, stats.unique_users)})`;
  const general = formatList(data, [
    ['All users', stats.total_users],
    [
      'Unique users',
      `${stats.unique_users} (${formatPercentage(stats.unique_users, stats.total_users)})`,
    ],
    ['Active users', formatCount(stats.active_users)],
    ['Operators', formatCount(stats.operators)],
    ['Bots', formatCount(stats.bots)],
    ['Hidden users', formatCount(stats.hidden_users)],
    ['ADC users', stats.adc_users],
    ['NMDC users', stats.nmdc_users],
    ['Total share', formatSize(stats.total_share)],
    [
      'Share per user',
      formatSize(stats.unique_users > 0 ? stats.total_share / stats.unique_users : 0),
    ],
    ['ADC download speed per user', formatConnection(stats.adc_down_per_user)],
    ['ADC upload speed per user', formatConnection(stats.adc_up_per_user)],
    ['NMDC speed per user', formatConnection(stats.nmdc_speed_per_user)],
  ]);

  const clients = (stats.clients ?? []).map(
    ({ name, count }) => `\t${name}: ${formatCount(count)}`,
  );
  return [
    formatSection(data, 'Hub statistics', general),
    formatSection(data, 'Clients', clients.join('\n')),
  ].join('\n\n');
};

const handleShareStats = async (data: Data) => {
  const { formatSize, formatSeconds } = data.formatter;
  const stats = await data.socket.get<API.ShareStats | undefined>(
    ShareConstants.STATS_URL,
  );
  if (!stats) {
    return formatText(data, 'nothingShared', 'No files are shared');
  }

  const files = stats.total_file_count;
  const matchedSearches = stats.recursive_searches - stats.filtered_searches;
  const share = formatList(data, [
    ['Share profiles', stats.profile_count],
    ['Shared directories', stats.root_count],
    ['Total size', formatSize(stats.total_size)],
    ['Files', files],
    ['Files in lower case', formatPercentage(stats.lower_case_file_count, files)],
    [
      'Unique files',
      `${stats.unique_file_count} (${formatPercentage(stats.unique_file_count, files)})`,
    ],
    ['Directories', stats.total_directory_count],
    [
      'Files per directory',
      stats.total_directory_count > 0
        ? (files / stats.total_directory_count).toFixed(1)
        : 0,
    ],
    ['Average age of files', formatSeconds(stats.average_file_age)],
    ['Average length of names', stats.average_name_length.toFixed(1)],
    ['Total size of names', formatSize(stats.total_name_size)],
  ]);

  const searches = formatList(data, [
    [
      'Incoming searches',
      `${stats.total_searches} (${stats.total_searches_per_second.toFixed(1)}/s)`,
    ],
    ['Text searches', stats.recursive_searches],
    [
      'Filtered text searches',
      formatPercentage(stats.filtered_searches, stats.recursive_searches),
    ],
    [
      'Matched searches with results',
      formatPercentage(stats.recursive_searches_responded, matchedSearches),
    ],
    [
      'Automatic searches',
      formatPercentage(stats.auto_searches, stats.recursive_searches),
    ],
    ['Hash searches', formatPercentage(stats.tth_searches, stats.total_searches)],
    ['Average matching time', `${stats.average_match_ms} ms`],
    ['Average words in searches', stats.average_search_token_count],
    ['Average length of words', stats.average_search_token_length],
  ]);

  return [
    formatSection(data, 'Share statistics', share),
    formatSection(data, 'Search statistics', searches),
  ].join('\n\n');
};

const handleDatabaseStats = async (data: Data) => {
  const { chatApi, chatSession, socket, session } = data;

  // Collecting the statistics may take minutes
  const progressTimeout = setTimeout(() => {
    chatApi.sendStatusMessage(socket, chatSession, {
      text: formatText(
        data,
        'collectingStatistics',
        'Collecting statistics, this may take a few minutes with large databases...',
      ),
      severity: API.SeverityEnum.INFO,
      type: API.StatusMessageTypeEnum.PRIVATE,
      owner: `session:${session.session_id}`,
    });
  }, 1000);

  try {
    const { text } = await socket.get<{ text: string }>(HashConstants.DATABASE_STATS_URL);
    return text.replace(/\r/g, '').trim();
  } finally {
    clearTimeout(progressTimeout);
  }
};

const IP_REGEX = /^(\d{1,3}(\.\d{1,3}){3}|[\da-f:]*:[\da-f:.]+)$/i;

export const openWhois = (data: Data) => {
  if (!IP_REGEX.test(data.params)) {
    throw new Error(formatText(data, 'invalidIp', 'Enter a valid IP address'));
  }

  window.open(
    `${LinkConstants.IP_SEARCH_URL}${encodeURIComponent(data.params)}`,
    '_blank',
    'noopener,noreferrer',
  );
};

const category = UI.ChatCommandCategoryEnum.STATUS;

export const StatusCommands: UI.ChatCommandList = [
  {
    name: 'away',
    help: 'Turn the away mode on or off',
    category,
    handler: handleAway,
  },
  {
    name: 'connection',
    aliases: ['conn'],
    help: 'Show the connectivity settings',
    category,
    access: API.AccessEnum.SETTINGS_VIEW,
    handler: handleConnection,
  },
  {
    name: 'speed',
    help: 'Show the current transfer speeds',
    category,
    access: API.AccessEnum.TRANSFERS,
    handler: handleSpeed,
  },
  {
    name: 'ratio',
    aliases: ['r'],
    help: 'Show the total amount of uploaded and downloaded data',
    category,
    access: API.AccessEnum.TRANSFERS,
    allowPublic: true,
    handler: handleRatio,
  },
  {
    name: 'uptime',
    help: 'Show the uptime of the application and the system',
    category,
    access: API.AccessEnum.SETTINGS_VIEW,
    allowPublic: true,
    handler: handleUptime,
  },
  {
    name: 'stats',
    aliases: ['prvstats'],
    help: 'Show information about the application and the system',
    category,
    access: API.AccessEnum.SETTINGS_VIEW,
    allowPublic: true,
    handler: handleStats,
  },
  {
    name: 'clientstats',
    help: 'Show statistics about the users of the hubs',
    category,
    access: API.AccessEnum.HUBS_VIEW,
    handler: handleClientStats,
  },
  {
    name: 'version',
    help: 'Show the application version',
    category,
    handler: handleVersion,
  },
  {
    name: 'info',
    help: 'Show information about the system',
    category,
    access: API.AccessEnum.SETTINGS_VIEW,
    handler: handleInfo,
  },
  {
    name: 'df',
    aliases: ['dfs'],
    help: 'Show the total disk space',
    category,
    access: API.AccessEnum.FILESYSTEM_VIEW,
    allowPublic: true,
    handler: handleDiskSpace,
  },
  {
    name: 'disks',
    aliases: ['di'],
    help: 'Show the space of each disk',
    category,
    access: API.AccessEnum.FILESYSTEM_VIEW,
    handler: handleDisks,
  },
];

export const ShareStatusCommands: UI.ChatCommandList = [
  {
    name: 'sharestats',
    help: 'Show statistics about the share and incoming searches',
    category: UI.ChatCommandCategoryEnum.SHARE,
    access: API.AccessEnum.SHARE_VIEW,
    handler: handleShareStats,
  },
  {
    name: 'dbstats',
    help: 'Show technical statistics about the hash database',
    category: UI.ChatCommandCategoryEnum.SHARE,
    access: API.AccessEnum.SHARE_VIEW,
    handler: handleDatabaseStats,
  },
];
