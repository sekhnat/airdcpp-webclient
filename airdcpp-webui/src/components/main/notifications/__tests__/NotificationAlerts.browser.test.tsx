import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import { LocalSettings } from '@/constants/LocalSettingConstants';
import FavoriteUserConstants from '@/constants/FavoriteUserConstants';
import QueueConstants from '@/constants/QueueConstants';
import { HighlightRuleChatResponse } from '@/tests/mocks/api/highlight-rules';
import { Hub1MessageMe, Hub1MessageOther } from '@/tests/mocks/api/hub-messages';
import { HubADC1 } from '@/tests/mocks/api/hubs';
import { QueueBundleRunningResponse } from '@/tests/mocks/api/queue-bundles';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { createDataFetchRoutes } from '@/tests/helpers/test-route-helpers';
import { renderDataRoutes } from '@/tests/render/test-renderers';
import { claimSound, playSound, SoundEnum } from '@/utils/SoundUtils';

import {
  NOTIFICATION_EVENT_TYPE,
  NotificationEventEmitter,
} from '../effects/NotificationManager';
import SocketNotificationListener from '../SocketNotificationListener';

const onPlay = vi.fn();

// Records the played frequencies
class MockAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};

  resume = () => Promise.resolve();

  createGain = () => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  });

  createOscillator = () => {
    const frequency = { value: 0 };
    return {
      frequency,
      type: 'sine',
      connect: (node: unknown) => node,
      start: () => onPlay(frequency.value),
      stop: vi.fn(),
    };
  };
}

const KNOCK = 180;
const POP = 520;

describe('Notification alerts', () => {
  let server: MockServer;
  const onNotification = vi.fn();

  beforeEach(() => {
    server = getMockServer();
    vi.stubGlobal('AudioContext', MockAudioContext);
    localStorage.removeItem('last_sound');
    onPlay.mockReset();
    onNotification.mockReset();
    NotificationEventEmitter.addEventListener(NOTIFICATION_EVENT_TYPE, onNotification);
  });

  afterEach(() => {
    server.stop();
    vi.unstubAllGlobals();
    NotificationEventEmitter.removeEventListener(NOTIFICATION_EVENT_TYPE, onNotification);
  });

  const renderListener = async () => {
    const commonData = await initCommonDataMocks(server);
    const bundleStatus = server.addSubscriptionHandler(
      QueueConstants.MODULE_URL,
      QueueConstants.BUNDLE_STATUS,
    );
    const favoriteUser = server.addSubscriptionHandler(
      FavoriteUserConstants.MODULE_URL,
      FavoriteUserConstants.USER_CONNECTED,
    );

    const ListenerTest = () => (
      <>
        <div>Home page</div>
        <SocketNotificationListener />
      </>
    );

    const renderData = renderDataRoutes(
      createDataFetchRoutes([{ path: '/home', Component: ListenerTest }]),
      commonData,
      { routerProps: { initialEntries: ['/home'] } },
    );
    await renderData.findByText('Home page');

    const { sessionStore, appStore, mockStoreListeners } = commonData;
    await waitFor(() => expect(sessionStore.getState().hubs.sessions).toBeTruthy());

    const setSound = (key: LocalSettings, sound: SoundEnum) =>
      appStore.getState().settings.setValue(key, sound);

    const fireHubMessage = (message: object) =>
      mockStoreListeners.hub.chatMessage.fire(
        {
          ...Hub1MessageOther,
          from: { ...Hub1MessageOther.from, hub_session_id: HubADC1.id },
          is_read: false,
          ...message,
        },
        HubADC1.id,
      );

    const setHubState = (id: API.HubConnectStateEnum) =>
      mockStoreListeners.hub.updated.fire(
        { id: HubADC1.id, connect_state: { id, str: id } },
        HubADC1.id,
      );

    return {
      ...commonData,
      ...renderData,
      bundleStatus,
      favoriteUser,
      setSound,
      fireHubMessage,
      setHubState,
    };
  };

  const getTitles = () =>
    onNotification.mock.calls.map(([event]) => event.detail.notification.title);

  // The minimum interval would prevent testing several sounds
  const allowSound = () => {
    localStorage.removeItem('last_sound');
    onPlay.mockReset();
  };

  const expectSilence = async () => {
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(onPlay).not.toHaveBeenCalled();
  };

  test('should play sounds of messages', async () => {
    const { setSound, fireHubMessage, mockStoreListeners } = await renderListener();

    // Nothing is enabled by default
    fireHubMessage({ has_mention: true });
    await expectSilence();

    setSound(LocalSettings.SOUND_MENTION, SoundEnum.POP);
    fireHubMessage({});
    fireHubMessage({ has_mention: true, is_read: true });
    await expectSilence();

    fireHubMessage({ has_mention: true });
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(POP));

    // Options of the highlight rules
    mockStoreListeners.highlightRules.fire([
      { ...HighlightRuleChatResponse, pattern: 'both', notify: true, sound: true },
      { ...HighlightRuleChatResponse, pattern: 'popup', notify: true },
    ]);
    setSound(LocalSettings.SOUND_HIGHLIGHT, SoundEnum.KNOCK);
    onNotification.mockReset();

    allowSound();
    fireHubMessage({ text: 'nothing' });
    fireHubMessage({ text: 'a popup' });
    await waitFor(() => expect(onNotification).toHaveBeenCalledTimes(1));
    await expectSilence();

    fireHubMessage({ text: 'for both' });
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(KNOCK));
    expect(onNotification).toHaveBeenCalledTimes(2);

    // Own messages
    allowSound();
    fireHubMessage({
      text: 'for both',
      from: { ...Hub1MessageMe.from, hub_session_id: HubADC1.id },
    });
    await expectSilence();
    expect(onNotification).toHaveBeenCalledTimes(2);
  });

  test('should report changes in the state of hubs', async () => {
    const { setSound, setHubState, appStore, mockStoreListeners } =
      await renderListener();
    setSound(LocalSettings.SOUND_HUB_CONNECTED, SoundEnum.POP);
    setSound(LocalSettings.SOUND_HUB_DISCONNECTED, SoundEnum.KNOCK);
    appStore.getState().settings.setValue(LocalSettings.NOTIFY_HUB_CONNECTION, true);

    setHubState(API.HubConnectStateEnum.DISCONNECTED);
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(KNOCK));
    expect(getTitles()).toEqual([HubADC1.identity.name]);

    // Failing connection attempts
    allowSound();
    for (let i = 0; i < 3; i++) {
      setHubState(API.HubConnectStateEnum.CONNECTING);
      setHubState(API.HubConnectStateEnum.DISCONNECTED);
    }
    await expectSilence();
    expect(onNotification).toHaveBeenCalledTimes(1);

    setHubState(API.HubConnectStateEnum.CONNECTING);
    setHubState(API.HubConnectStateEnum.CONNECTED);
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(POP));
    expect(onNotification).toHaveBeenCalledTimes(2);

    // Closed by the user
    allowSound();
    mockStoreListeners.hub.removed.fire({ id: HubADC1.id }, HubADC1.id);
    await expectSilence();
    expect(onNotification).toHaveBeenCalledTimes(2);
  });

  test('should play sounds of bundles and favorite users', async () => {
    const { setSound, bundleStatus, favoriteUser } = await renderListener();
    setSound(LocalSettings.SOUND_BUNDLE_FINISHED, SoundEnum.POP);
    setSound(LocalSettings.SOUND_BUNDLE_ERROR, SoundEnum.KNOCK);

    const fireStatus = (id: API.QueueBundleStatusEnum) =>
      bundleStatus.fire({
        ...QueueBundleRunningResponse,
        status: { ...QueueBundleRunningResponse.status, id },
      });

    fireStatus(API.QueueBundleStatusEnum.QUEUED);
    await expectSilence();

    fireStatus(API.QueueBundleStatusEnum.COMPLETED);
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(POP));

    allowSound();
    fireStatus(API.QueueBundleStatusEnum.DOWNLOAD_ERROR);
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(KNOCK));

    allowSound();
    setSound(LocalSettings.SOUND_FAVORITE_USER, SoundEnum.POP);
    favoriteUser.fire({ id: 'id', user: { nicks: 'Friend' } });
    await waitFor(() => expect(onPlay).toHaveBeenCalledWith(POP));
  });

  test('should limit sounds', async () => {
    // Another sound was played recently
    expect(await claimSound()).toBe(true);
    expect(await claimSound()).toBe(false);

    // Another tab claims the sound at the same time
    localStorage.removeItem('last_sound');
    const claim = claimSound();
    localStorage.setItem('last_sound', JSON.stringify({ tab: 'x', time: Date.now() }));
    expect(await claim).toBe(false);

    // The time has changed
    localStorage.setItem(
      'last_sound',
      JSON.stringify({ tab: 'x', time: Date.now() + 1000000 }),
    );
    expect(await claimSound()).toBe(true);

    // Nothing to play
    expect(await playSound(SoundEnum.NONE, 50)).toBe(false);
    expect(await playSound(SoundEnum.POP, 0)).toBe(false);
    expect(await playSound('unknown', 50)).toBe(false);
    expect(onPlay).not.toHaveBeenCalled();
    expect(await playSound(SoundEnum.POP, 50)).toBe(true);
  });
});
