import { useEffect } from 'react';

import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import PrivateChatConstants from '@/constants/PrivateChatConstants';
import ViewFileConstants from '@/constants/ViewFileConstants';
import { default as QueueConstants } from '@/constants/QueueConstants';
import { default as EventConstants } from '@/constants/EventConstants';
import FavoriteUserConstants from '@/constants/FavoriteUserConstants';

import NotificationActions from '@/actions/NotificationActions';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Severity = API.SeverityEnum;
import {
  SocketSubscriptionDecorator,
  SocketSubscriptionDecoratorChildProps,
} from '@/decorators/SocketSubscriptionDecorator';
import { translate, toI18nKey } from '@/utils/TranslationUtils';
import HubConstants from '@/constants/HubConstants';

import { useSessionStoreApi } from '@/context/SessionStoreContext';
import { LocalSettings } from '@/constants/LocalSettingConstants';
import { useAppStoreApi } from '@/context/AppStoreContext';
import { claimSound, playSound, SoundEnum } from '@/utils/SoundUtils';
import { findMessageNotifications } from '@/utils/HighlightRuleUtils';

const getSeverityStr = (severity: Severity) => {
  switch (severity) {
    case Severity.NOTIFY:
      return 'Information';
    case Severity.VERBOSE:
      return 'VERBOSE';
    case Severity.INFO:
      return 'INFO';
    case Severity.ERROR:
      return 'ERROR';
    case Severity.WARNING:
      return 'WARNING';
    default:
      return '';
  }
};

const notifyHubMessage = (
  message: API.ChatMessage,
  appStore: UI.AppStore,
  sessionStore: UI.SessionStore,
) => {
  const { settings } = appStore;
  if (message.has_mention && settings.getValue(LocalSettings.NOTIFY_MENTION)) {
    return true;
  }

  if (settings.getValue(LocalSettings.NOTIFY_HUB_MESSAGE)) {
    const sessionId = message.from.hub_session_id;
    const session = sessionStore.hubs.getSession(sessionId);
    if (session && session.settings.use_main_chat_notify) {
      return true;
    }
  }

  return false;
};

const notifyPrivateMessage = (message: API.ChatMessage, appStore: UI.AppStore) => {
  const { settings } = appStore;
  if (message.has_mention && settings.getValue(LocalSettings.NOTIFY_MENTION)) {
    return true;
  }

  if (message.reply_to!.flags.includes('bot')) {
    if (settings.getValue(LocalSettings.NOTIFY_PM_BOT)) {
      return true;
    }
  } else if (settings.getValue(LocalSettings.NOTIFY_PM_USER)) {
    return true;
  }

  return false;
};

const isOwnMessage = (message: API.ChatMessage) => message.from.flags.includes('self');

const isHubOnline = (hub: API.Hub) =>
  hub.connect_state.id === API.HubConnectStateEnum.CONNECTED;

interface SocketNotificationListenerProps {}

type Props = SocketNotificationListenerProps & SocketSubscriptionDecoratorChildProps;

const SocketNotificationListener: React.FC<Props> = ({ addSocketListener }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sessionStoreApi = useSessionStoreApi();
  const appStoreApi = useAppStoreApi();

  const translateNotification = (
    text: string,
    moduleId: UI.Modules,
    isAction = false,
  ) => {
    const moduleIds = [moduleId, UI.SubNamespaces.NOTIFICATIONS];
    if (isAction) {
      moduleIds.push(UI.SubNamespaces.ACTIONS);
    }

    return translate(text, t, moduleIds);
  };

  const playEventSound = async (settingKey: LocalSettings) => {
    const { settings } = appStoreApi.getState();
    const sound = settings.getValue<string>(settingKey);
    const volume = settings.getValue<number>(LocalSettings.SOUND_VOLUME);
    if (sound !== SoundEnum.NONE && volume > 0 && (await claimSound())) {
      await playSound(sound, volume);
    }
  };

  // Play a single sound for each message
  // Returns true if a popup should be shown because of the highlight rules
  const handleMessageAlerts = (message: API.ChatMessage, isPrivate: boolean) => {
    if (isOwnMessage(message)) {
      return false;
    }

    const { highlightRules } = sessionStoreApi.getState();
    const { settings } = appStoreApi.getState();
    const { notify, sound } = findMessageNotifications(
      message.text,
      highlightRules.compiledRules[API.HighlightRuleContextEnum.CHAT],
    );

    const isSet = (key: LocalSettings) =>
      settings.getValue<string>(key) !== SoundEnum.NONE;

    if (message.has_mention && isSet(LocalSettings.SOUND_MENTION)) {
      void playEventSound(LocalSettings.SOUND_MENTION);
    } else if (sound && isSet(LocalSettings.SOUND_HIGHLIGHT)) {
      void playEventSound(LocalSettings.SOUND_HIGHLIGHT);
    } else if (isPrivate && !message.reply_to!.flags.includes('bot')) {
      void playEventSound(LocalSettings.SOUND_PM);
    }

    return notify;
  };

  const skipEventNotification = (message: API.StatusMessage) => {
    const isLoggable = message.severity != Severity.NOTIFY;
    const userActive = sessionStoreApi.getState().activity.userActive;
    const viewActive = sessionStoreApi.getState().events.viewActive;
    return isLoggable && viewActive && userActive;
  };

  const onEventMessage = (message: API.StatusMessage) => {
    if (message.is_read || skipEventNotification(message)) {
      return;
    }

    const { text, severity } = message;

    const notification: UI.Notification = {
      title: translateNotification(getSeverityStr(severity), UI.Modules.EVENTS),
      message: text,
      action:
        severity === Severity.NOTIFY
          ? undefined
          : {
              label: translateNotification('View events', UI.Modules.EVENTS, true),
              callback: () => {
                navigate('/events');
              },
            },
    };

    const { settings } = appStoreApi.getState();
    if (severity === Severity.NOTIFY) {
      NotificationActions.info(notification);
    } else if (
      severity === Severity.INFO &&
      settings.getValue(LocalSettings.NOTIFY_EVENTS_INFO)
    ) {
      NotificationActions.info(notification);
    } else if (
      severity === Severity.WARNING &&
      settings.getValue(LocalSettings.NOTIFY_EVENTS_WARNING)
    ) {
      NotificationActions.warning(notification);
    } else if (
      severity === Severity.ERROR &&
      settings.getValue(LocalSettings.NOTIFY_EVENTS_ERROR)
    ) {
      NotificationActions.error(notification);
    }
  };

  const skipSessionNotification = (
    sessionId: API.IdType,
    sessionSlice: UI.SessionSlice<UI.SessionItem>,
  ) => {
    const isActiveSession = sessionSlice.activeSessionId === sessionId;
    const userActive = sessionStoreApi.getState().activity.userActive;
    return isActiveSession && userActive;
  };

  const onViewFileDownloaded = (file: API.ViewFile) => {
    if (!file.content_ready) {
      return;
    }

    if (skipSessionNotification(file.id, sessionStoreApi.getState().viewFiles)) {
      return;
    }

    const message = file.download_state
      ? 'File has finished downloading'
      : 'File was loaded';
    NotificationActions.info({
      title: file.name,
      message: translateNotification(message, UI.Modules.VIEWED_FILES),
      uid: `view_file_${file.id}`,
      action: {
        label: translateNotification('View file', UI.Modules.VIEWED_FILES, true),
        callback: () => {
          navigate(`/files/session/${file.id}`);
        },
      },
    } as UI.Notification);
  };

  const onHubMessage = (message: API.ChatMessage) => {
    const hubId = message.from.hub_session_id;
    if (
      message.is_read ||
      skipSessionNotification(hubId, sessionStoreApi.getState().hubs)
    ) {
      return;
    }

    const ruleMatched = handleMessageAlerts(message, false);
    if (
      !ruleMatched &&
      !notifyHubMessage(message, appStoreApi.getState(), sessionStoreApi.getState())
    ) {
      return;
    }

    NotificationActions.info({
      title: message.from.nick,
      message: message.text,
      uid: undefined,
      action: {
        label: translateNotification('View chat', UI.Modules.HUBS, true),
        callback: () => {
          navigate(`/hubs/session/${hubId}`);
        },
      },
    } as UI.Notification);
  };

  const onPrivateMessage = (message: API.ChatMessage) => {
    const cid = message.reply_to!.cid;
    if (
      message.is_read ||
      skipSessionNotification(cid, sessionStoreApi.getState().privateChats)
    ) {
      return;
    }

    const ruleMatched = handleMessageAlerts(message, true);
    if (!ruleMatched && !notifyPrivateMessage(message, appStoreApi.getState())) {
      return;
    }

    NotificationActions.info({
      title: message.from.nick,
      message: message.text,
      uid: cid,
      action: {
        label: translateNotification('View message', UI.Modules.MESSAGES, true),
        callback: () => {
          navigate(`/messages/session/${cid}`);
        },
      },
    } as UI.Notification);
  };

  // Notify only when the connection state changes, not for each connection attempt
  const onHubsChanged = (newHubs: API.Hub[] | null, oldHubs: API.Hub[] | null) => {
    if (!newHubs || !oldHubs || newHubs === oldHubs) {
      return;
    }

    for (const hub of newHubs) {
      const oldHub = oldHubs.find(({ id }) => id === hub.id);
      if (oldHub && isHubOnline(oldHub) !== isHubOnline(hub)) {
        onHubConnectionChanged(hub);
      }
    }
  };

  const onHubConnectionChanged = (hub: API.Hub) => {
    const online = isHubOnline(hub);
    void playEventSound(
      online ? LocalSettings.SOUND_HUB_CONNECTED : LocalSettings.SOUND_HUB_DISCONNECTED,
    );

    const { settings } = appStoreApi.getState();
    if (!settings.getValue(LocalSettings.NOTIFY_HUB_CONNECTION)) {
      return;
    }

    const notify = online ? NotificationActions.info : NotificationActions.warning;
    notify({
      title: hub.identity.name || hub.hub_url,
      message: translateNotification(
        online ? 'Hub connected' : 'Hub disconnected',
        UI.Modules.HUBS,
      ),
      uid: `hub_connection_${hub.id}`,
      action: {
        label: translateNotification('View chat', UI.Modules.HUBS, true),
        callback: () => {
          navigate(`/hubs/session/${hub.id}`);
        },
      },
    });
  };

  const onFavoriteUserConnected = ({ id, user }: API.FavoriteUser) => {
    void playEventSound(LocalSettings.SOUND_FAVORITE_USER);

    const { settings } = appStoreApi.getState();
    if (!settings.getValue(LocalSettings.NOTIFY_FAVORITE_USERS)) {
      return;
    }

    NotificationActions.info({
      title: user.nicks,
      message: translateNotification(
        'Favorite user is online',
        UI.Modules.FAVORITE_USERS,
      ),
      uid: `favorite_user_${id}`,
      action: {
        label: translateNotification(
          'View favorite users',
          UI.Modules.FAVORITE_USERS,
          true,
        ),
        callback: () => {
          navigate('/favorite-users');
        },
      },
    });
  };

  const playBundleSound = (bundle: API.QueueBundle) => {
    switch (bundle.status.id) {
      case API.QueueBundleStatusEnum.COMPLETED: {
        void playEventSound(LocalSettings.SOUND_BUNDLE_FINISHED);
        break;
      }
      case API.QueueBundleStatusEnum.DOWNLOAD_ERROR:
      case API.QueueBundleStatusEnum.COMPLETION_VALIDATION_ERROR: {
        void playEventSound(LocalSettings.SOUND_BUNDLE_ERROR);
        break;
      }
      default:
    }
  };

  const onBundleStatus = (bundle: API.QueueBundle) => {
    playBundleSound(bundle);

    const { settings } = appStoreApi.getState();
    if (!settings.getValue(LocalSettings.NOTIFY_BUNDLE_STATUS)) {
      return;
    }

    let text;
    let level: 'info' | 'error' | undefined;
    switch (bundle.status.id) {
      case API.QueueBundleStatusEnum.QUEUED: {
        text = translateNotification('Bundle was added in queue', UI.Modules.QUEUE);
        level = 'info';
        break;
      }
      case API.QueueBundleStatusEnum.DOWNLOAD_ERROR: {
        text = t(
          toI18nKey('bundleDownloadError', [
            UI.Modules.QUEUE,
            UI.SubNamespaces.NOTIFICATIONS,
          ]),
          {
            defaultValue: 'Download error: {{error}}',
            replace: {
              error: bundle.status.str,
            },
          },
        );
        level = 'error';
        break;
      }
      case API.QueueBundleStatusEnum.COMPLETION_VALIDATION_RUNNING: {
        text = translateNotification('Validating downloaded bundle', UI.Modules.QUEUE);
        level = 'info';
        break;
      }
      case API.QueueBundleStatusEnum.COMPLETION_VALIDATION_ERROR: {
        const { hook_name, str } = bundle.status.hook_error;
        text = t(
          toI18nKey('bundleContentValidationError', [
            UI.Modules.QUEUE,
            UI.SubNamespaces.NOTIFICATIONS,
          ]),
          {
            defaultValue: 'Bundle content validation failed: {{error}} ({{hook}})',
            replace: {
              error: str,
              hook: hook_name,
            },
          },
        );
        level = 'error';
        break;
      }
      case API.QueueBundleStatusEnum.COMPLETED: {
        text = translateNotification(
          'Bundle was completed successfully',
          UI.Modules.QUEUE,
        );
        level = 'info';
        break;
      }
      case API.QueueBundleStatusEnum.SHARED: {
        text = translateNotification('Bundle was added in share', UI.Modules.QUEUE);
        level = 'info';
        break;
      }
      default:
    }

    if (level) {
      const action =
        level === 'info' ? NotificationActions.info : NotificationActions.error;
      action({
        title: bundle.name,
        message: text,
        uid: `queue_bundle_${bundle.id}`,
        action: {
          label: translateNotification('View queue', UI.Modules.QUEUE, true),
          callback: () => {
            navigate('/queue');
          },
        },
      } as UI.Notification);
    }
  };

  useEffect(() => {
    addSocketListener(
      PrivateChatConstants.MODULE_URL,
      PrivateChatConstants.MESSAGE,
      onPrivateMessage,
      undefined,
      API.AccessEnum.PRIVATE_CHAT_VIEW,
    );

    addSocketListener(
      HubConstants.MODULE_URL,
      HubConstants.HUB_MESSAGE,
      onHubMessage,
      undefined,
      API.AccessEnum.HUBS_VIEW,
    );

    addSocketListener(
      QueueConstants.MODULE_URL,
      QueueConstants.BUNDLE_ADDED,
      onBundleStatus,
      undefined,
      API.AccessEnum.QUEUE_VIEW,
    );
    addSocketListener(
      QueueConstants.MODULE_URL,
      QueueConstants.BUNDLE_STATUS,
      onBundleStatus,
      undefined,
      API.AccessEnum.QUEUE_VIEW,
    );

    addSocketListener(
      EventConstants.MODULE_URL,
      EventConstants.MESSAGE,
      onEventMessage,
      undefined,
      API.AccessEnum.EVENTS_VIEW,
    );
    addSocketListener(
      ViewFileConstants.MODULE_URL,
      ViewFileConstants.FILE_DOWNLOADED,
      onViewFileDownloaded,
      undefined,
      API.AccessEnum.VIEW_FILE_VIEW,
    );

    addSocketListener(
      FavoriteUserConstants.MODULE_URL,
      FavoriteUserConstants.USER_CONNECTED,
      onFavoriteUserConnected,
      undefined,
      API.AccessEnum.SETTINGS_VIEW,
    );

    return sessionStoreApi.subscribe((state, oldState) =>
      onHubsChanged(state.hubs.sessions, oldState.hubs.sessions),
    );
  }, []);

  return null;
};

export default SocketSubscriptionDecorator<SocketNotificationListenerProps>(
  SocketNotificationListener,
);
