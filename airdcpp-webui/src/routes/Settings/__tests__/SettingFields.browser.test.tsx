import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import { renderDataRoutes } from '@/tests/render/test-renderers';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { clickButton } from '@/tests/helpers/test-helpers';
import {
  expectFieldsDisabled,
  expectFieldsEnabled,
  setInputFieldValues,
  setupUserEvent,
  toggleCheckboxValue,
} from '@/tests/helpers/test-form-helpers';

import SettingConstants from '@/constants/SettingConstants';
import * as API from '@/types/api';

import Settings from '../components/Settings';

const PriorityModes = [
  { id: 0, name: 'Disabled' },
  { id: 1, name: 'Balanced' },
  { id: 2, name: 'Progress' },
];

const RemoveModes = [
  { id: 0, name: 'File' },
  { id: 1, name: 'Bundle' },
  { id: 2, name: 'All' },
];

const DefaultValues: API.SettingValueMap = {
  slow_disconnect_default: true,
  slow_disconnect_speed: 5,
  slow_disconnect_time: 40,
  slow_remove_speed: 2,
  slow_remove_mode: 0,

  prio_auto_mode: 1,
  prio_auto_interval: 10,
  prio_auto_files: true,

  segmented_downloads: true,
  segments_manual: false,
  segments_max: 3,

  disconnect_offline_users: false,
  disconnect_offline_skip_favorites: false,
  nmdc_encoding: '',
};

// Settings of the tested pages use their key as the title
const toDefinition = (key: string) => {
  const value = DefaultValues[key] ?? 1;
  const types = {
    boolean: API.SettingTypeEnum.BOOLEAN,
    string: API.SettingTypeEnum.STRING,
    number: API.SettingTypeEnum.NUMBER,
  };

  return {
    key,
    title: key,
    default_value: value,
    type: types[typeof value as keyof typeof types],
    optional: typeof value === 'string',
    ...(key === 'slow_disconnect_speed' ? { min: 1 } : {}),
    ...(key === 'prio_auto_mode' ? { options: PriorityModes } : {}),
    ...(key === 'slow_remove_mode' ? { options: RemoveModes } : {}),
  };
};

interface SettingRequest {
  data?: object;
}

const getKeys = ({ data }: SettingRequest) => (data as { keys: string[] }).keys;

describe('Setting fields', () => {
  let server: MockServer;

  const renderPage = async (path: string) => {
    const commonData = await initCommonDataMocks(server);

    server.addRequestHandler(
      'POST',
      SettingConstants.ITEMS_GET_URL,
      (request: SettingRequest) => ({
        code: 200,
        data: Object.fromEntries(
          getKeys(request).map((key) => [key, DefaultValues[key] ?? 1]),
        ),
      }),
    );
    server.addRequestHandler(
      'POST',
      SettingConstants.ITEMS_DEFINITIONS_URL,
      (request: SettingRequest) => ({
        code: 200,
        data: getKeys(request).map(toDefinition),
      }),
    );

    const onSave = vi.fn();
    server.addRequestHandler('POST', SettingConstants.ITEMS_SET_URL, undefined, onSave);

    const renderData = renderDataRoutes(
      [{ path: '/settings/*', Component: Settings }],
      commonData,
      { routerProps: { initialEntries: [path] } },
    );

    return { ...renderData, onSave, userEvent: setupUserEvent() };
  };

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  test('should edit slow source settings', async () => {
    const renderData = await renderPage('/settings/downloads/slow-sources');
    const { findByLabelText, getByLabelText, getByRole, getByText, onSave } = renderData;

    await findByLabelText('slow_remove_speed');
    expect(getByText(/at least two online users/)).toBeTruthy();
    expect(getByText('0 = all files')).toBeTruthy();
    expectFieldsEnabled(['slow_remove_mode'], getByLabelText);

    // Values from several forms are saved together
    await setInputFieldValues(renderData, {
      slow_disconnect_speed: '20',
      slow_remove_speed: '0',
    });

    await waitFor(() => expectFieldsDisabled(['slow_remove_mode'], getByLabelText));

    await clickButton('Save changes', getByRole);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls.map((args) => args[0].data)).toEqual(
      expect.arrayContaining([{ slow_disconnect_speed: 20 }, { slow_remove_speed: 0 }]),
    );
  });

  test('should disable priority settings that are not used', async () => {
    const { findByLabelText, getByLabelText, userEvent } = await renderPage(
      '/settings/downloads/priorities',
    );

    const mode = await findByLabelText('prio_auto_mode');
    const fields = ['prio_auto_interval', 'prio_auto_files'];
    expectFieldsEnabled(fields, getByLabelText);

    await userEvent.selectOptions(mode, 'Disabled');
    await waitFor(() => expectFieldsDisabled(fields, getByLabelText));

    await userEvent.selectOptions(mode, 'Progress');
    await waitFor(() => expectFieldsEnabled(fields, getByLabelText));
  });

  test('should disable segment settings that are not used', async () => {
    const renderData = await renderPage('/settings/downloads/download-options');
    const { findByLabelText, getByLabelText } = renderData;

    await findByLabelText('segments_max');
    expectFieldsEnabled(['segments_manual', 'min_segment_size'], getByLabelText);
    expectFieldsDisabled(['segments_max'], getByLabelText);

    await toggleCheckboxValue('segments_manual', renderData);
    await waitFor(() => expectFieldsEnabled(['segments_max'], getByLabelText));

    await toggleCheckboxValue('segmented_downloads', renderData);
    await waitFor(() =>
      expectFieldsDisabled(
        ['segments_manual', 'segments_max', 'min_segment_size'],
        getByLabelText,
      ),
    );
  });

  test('should handle miscellaneous profile settings', async () => {
    const renderData = await renderPage('/settings/profile/miscellaneous');
    const { findByLabelText, getByLabelText, getAllByLabelText, getByText } = renderData;

    await findByLabelText('disconnect_offline_skip_favorites');
    expectFieldsDisabled(['disconnect_offline_skip_favorites'], getByLabelText);
    expect(getByText(/Commonly used values/)).toBeTruthy();

    await toggleCheckboxValue('disconnect_offline_users', renderData);
    await waitFor(() =>
      expectFieldsEnabled(['disconnect_offline_skip_favorites'], getByLabelText),
    );

    expect(getAllByLabelText('nmdc_encoding (optional)').length).toBe(1);
  });
});
