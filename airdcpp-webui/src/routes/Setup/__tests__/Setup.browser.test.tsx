import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import {
  NOTIFICATION_EVENT_TYPE,
  NotificationEventEmitter,
} from '@/components/main/notifications/effects/NotificationManager';
import ConnectivityConstants from '@/constants/ConnectivityConstants';
import SettingConstants from '@/constants/SettingConstants';
import ShareRootConstants from '@/constants/ShareRootConstants';
import { setInputFieldValues, setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { clickButton } from '@/tests/helpers/test-helpers';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { getMockSession } from '@/tests/mocks/mock-session';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import Setup from '../components/Setup';

const Values: API.SettingValueMap = {
  connection_auto_v4: true,
  connection_auto_v6: true,
  setting_profile: 0,
  nick: 'old nick',
};

interface Request {
  data?: object;
}

const getKeys = ({ data }: Request) => (data as { keys: string[] }).keys;
const getValue = (key: string) => Values[key] ?? 'value';

const Status = {
  auto_detect: true,
  text: 'Active mode',
  bind_address: '0.0.0.0',
  external_ip: '',
};

describe('Setup', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderSetup = async (permissions = [API.AccessEnum.ADMIN], path = '/setup') => {
    const commonData = await initCommonDataMocks(server, { permissions });
    commonData.appStore
      .getState()
      .login.onLoginCompleted(
        commonData.socket,
        { ...getMockSession(), wizard_pending: true },
        true,
      );

    // Use keys as titles
    server.addRequestHandler(
      'POST',
      SettingConstants.ITEMS_GET_URL,
      (request: Request) => ({
        code: 200,
        data: Object.fromEntries(getKeys(request).map((key) => [key, getValue(key)])),
      }),
    );
    server.addRequestHandler(
      'POST',
      SettingConstants.ITEMS_DEFINITIONS_URL,
      (request: Request) => ({
        code: 200,
        data: getKeys(request).map((key) => ({
          key,
          title: key,
          default_value: getValue(key),
          type: typeof getValue(key),
        })),
      }),
    );

    const onSave = vi.fn();
    server.addRequestHandler('POST', SettingConstants.ITEMS_SET_URL, undefined, onSave);

    server.addRequestHandler('GET', ConnectivityConstants.STATUS_URL, {
      status_v4: Status,
      status_v6: Status,
      tcp_port: '1',
      udp_port: '2',
      tls_port: '3',
    });
    for (const event of [
      ConnectivityConstants.CONNECTIVITY_STARTED,
      ConnectivityConstants.CONNECTIVITY_FINISHED,
    ]) {
      server.addSubscriptionHandler(ConnectivityConstants.MODULE_URL, event);
    }

    server.addRequestHandler('GET', ShareRootConstants.ROOTS_URL, [
      { id: 'root', path: '/home/user/Shared/', size: 1024 },
    ]);
    const { CREATED, UPDATED, REMOVED, MODULE_URL } = ShareRootConstants;
    for (const event of [CREATED, UPDATED, REMOVED]) {
      server.addSubscriptionHandler(MODULE_URL, event);
    }

    const renderData = renderDataRoutes(
      [
        { path: '/home', Component: () => <div>Home page</div> },
        { path: '/setup/*', Component: Setup },
      ],
      commonData,
      { routerProps: { initialEntries: [path] } },
    );

    return { ...renderData, ...commonData, onSave, userEvent: setupUserEvent() };
  };

  test('should go through the steps', async () => {
    const renderData = await renderSetup();
    const { findByLabelText, findByText, findByRole, getByRole, router } = renderData;
    const { onSave, appStore } = renderData;

    const expectStep = (id: string) =>
      waitFor(() => expect(router.state.location.pathname).toBe(`/setup/${id}`));
    const next = () => clickButton('Next', getByRole);

    await expectStep('user');
    await findByLabelText('nick');
    expect(getByRole('button', { name: 'Back' })).toBeDisabled();

    // The changes are saved with the button
    await setInputFieldValues(renderData, { nick: 'new nick' });
    await next();
    await expectStep('profile');
    expect(onSave.mock.calls.map(([request]) => request.data)).toEqual([
      { nick: 'new nick' },
    ]);

    // Nothing is saved without changes
    await findByLabelText('setting_profile');
    await next();
    await expectStep('speed');
    await findByLabelText('download_speed');
    await clickButton('Back', getByRole);
    await expectStep('profile');
    await next();
    await expectStep('speed');
    await next();

    await expectStep('connectivity');
    await findByLabelText('connection_auto_v4');
    await findByText('Current auto detection status');
    await next();

    await expectStep('files');
    await findByLabelText('download_directory');
    await findByText('/home/user/Shared/');
    await findByRole('button', { name: 'Add directory' });
    await next();

    await expectStep('finish');
    expect(onSave).toHaveBeenCalledTimes(1);
    await clickButton('Close', getByRole);
    await findByText('Home page');
    expect(onSave.mock.calls[1][0].data).toEqual({ wizard_pending: false });
    expect(appStore.getState().login.getSession()?.wizard_pending).toBe(false);
  });

  test('should stay in the step if saving fails', async () => {
    const renderData = await renderSetup();
    const { findByLabelText, getByRole, router } = renderData;
    await findByLabelText('nick');

    const onNotification = vi.fn();
    NotificationEventEmitter.addEventListener(NOTIFICATION_EVENT_TYPE, onNotification);
    server.addErrorHandler('POST', SettingConstants.ITEMS_SET_URL, 'Not saved', 500);
    await setInputFieldValues(renderData, { nick: 'x' });
    await clickButton('Next', getByRole);
    await waitFor(() => expect(onNotification).toHaveBeenCalledTimes(1));
    NotificationEventEmitter.removeEventListener(NOTIFICATION_EVENT_TYPE, onNotification);

    expect(router.state.location.pathname).toBe('/setup/user');
    await waitFor(() => expect(getByRole('button', { name: 'Next' })).toBeEnabled());
  });

  test('should allow skipping', async () => {
    const { findByLabelText, findByText, getByRole, onSave } = await renderSetup(
      undefined,
      '/setup/speed',
    );
    await findByLabelText('upload_speed');
    await clickButton('Skip setup', getByRole);
    await findByText('Home page');
    expect(onSave.mock.calls.map(([request]) => request.data)).toEqual([
      { wizard_pending: false },
    ]);
  });

  test('should redirect unknown steps', async () => {
    const { findByDisplayValue, router } = await renderSetup(undefined, '/setup/unknown');
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/user'));
    await findByDisplayValue('old nick');
  });
});
