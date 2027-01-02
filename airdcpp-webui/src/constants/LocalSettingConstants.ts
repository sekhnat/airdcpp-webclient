import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { SoundEnum, SoundOptions } from '@/utils/SoundUtils';

export const enum LocalSettings {
  NOTIFY_MENTION = 'notify_mention_my_nick',
  NOTIFY_PM_USER = 'notify_pm_user',
  NOTIFY_PM_BOT = 'notify_pm_bot',
  NOTIFY_HUB_MESSAGE = 'notify_hub_message',

  NOTIFY_BUNDLE_STATUS = 'notify_bundle_status',

  NOTIFY_FAVORITE_USERS = 'notify_favorite_users',

  NOTIFY_HUB_CONNECTION = 'notify_hub_connection',

  NOTIFY_EVENTS_INFO = 'notify_events_info',
  NOTIFY_EVENTS_WARNING = 'notify_events_warning',
  NOTIFY_EVENTS_ERROR = 'notify_events_error',

  SOUND_VOLUME = 'sound_volume',
  SOUND_MENTION = 'sound_mention',
  SOUND_PM = 'sound_pm',
  SOUND_HIGHLIGHT = 'sound_highlight',
  SOUND_BUNDLE_FINISHED = 'sound_bundle_finished',
  SOUND_BUNDLE_ERROR = 'sound_bundle_error',
  SOUND_FAVORITE_USER = 'sound_favorite_user',
  SOUND_HUB_CONNECTED = 'sound_hub_connected',
  SOUND_HUB_DISCONNECTED = 'sound_hub_disconnected',

  UNREAD_LABEL_DELAY = 'unread_label_delay',
  BACKGROUND_IMAGE_URL = 'background_image_url',

  NO_INSTALL_PROMPT = 'no_install_prompt',

  SEARCH_SPY_IGNORE_TTH = 'search_spy_ignore_tth',
}

type LocalFormFieldDefinition = UI.FormFieldDefinition & {
  default_value: UI.FormValueBase;
};

const createSoundDefinition = (
  key: LocalSettings,
  title: string,
  defaultValue: string = SoundEnum.NONE,
): LocalFormFieldDefinition => ({
  key,
  title,
  type: API.SettingTypeEnum.STRING,
  options: SoundOptions,
  default_value: defaultValue,
});

export const LocalSettingDefinitions: LocalFormFieldDefinition[] = [
  {
    key: LocalSettings.NOTIFY_MENTION,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
    title: 'Mentions of my nick',
  },
  {
    key: LocalSettings.NOTIFY_PM_USER,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
    title: 'Private messages (users)',
  },
  {
    key: LocalSettings.NOTIFY_PM_BOT,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: false,
    title: 'Private messages (bots)',
  },
  {
    key: LocalSettings.NOTIFY_HUB_MESSAGE,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: false,
    title: 'Hub chat messages (only in hubs where chat notifications are enabled)',
  },
  {
    key: LocalSettings.NOTIFY_BUNDLE_STATUS,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
    title: 'Bundle status changes',
  },
  {
    key: LocalSettings.NOTIFY_FAVORITE_USERS,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
    title: 'Favorite users coming online',
  },
  {
    key: LocalSettings.NOTIFY_HUB_CONNECTION,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: false,
    title: 'Hubs being connected or disconnected',
  },
  {
    key: LocalSettings.NOTIFY_EVENTS_INFO,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: false,
    title: 'Info events',
  },
  {
    key: LocalSettings.NOTIFY_EVENTS_WARNING,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
    title: 'Warning events',
  },
  {
    key: LocalSettings.NOTIFY_EVENTS_ERROR,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
    title: 'Error events',
  },
  {
    key: LocalSettings.SOUND_VOLUME,
    type: API.SettingTypeEnum.NUMBER,
    default_value: 50,
    min: 0,
    max: 100,
    title: 'Volume (%)',
  },
  createSoundDefinition(LocalSettings.SOUND_MENTION, 'Mentions of my nick'),
  createSoundDefinition(LocalSettings.SOUND_PM, 'Private messages (users)'),
  // Enabled separately for each rule
  createSoundDefinition(
    LocalSettings.SOUND_HIGHLIGHT,
    'Highlight rules that have sounds enabled',
    SoundEnum.CHIME,
  ),
  createSoundDefinition(LocalSettings.SOUND_BUNDLE_FINISHED, 'Bundle finished'),
  createSoundDefinition(LocalSettings.SOUND_BUNDLE_ERROR, 'Download errors'),
  createSoundDefinition(
    LocalSettings.SOUND_FAVORITE_USER,
    'Favorite users coming online',
  ),
  createSoundDefinition(LocalSettings.SOUND_HUB_CONNECTED, 'Hub connected'),
  createSoundDefinition(LocalSettings.SOUND_HUB_DISCONNECTED, 'Hub disconnected'),
  {
    key: LocalSettings.UNREAD_LABEL_DELAY,
    type: API.SettingTypeEnum.NUMBER,
    default_value: 0,
    title: 'Delay for marking chat sessions as read (seconds)',
  },
  {
    key: LocalSettings.BACKGROUND_IMAGE_URL,
    type: API.SettingTypeEnum.URL,
    default_value: null,
    optional: true,
    title: 'Custom background image URL',
  },
  {
    key: LocalSettings.NO_INSTALL_PROMPT,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: false,
    title: `Never show the application install prompt in Home view`,
  },
  {
    key: LocalSettings.SEARCH_SPY_IGNORE_TTH,
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: false,
    title: 'Ignore TTH searches in search spy',
  },
];
