import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import SystemConstants from '@/constants/SystemConstants';
import { clickButton, navigateToUrl } from '@/tests/helpers/test-helpers';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { renderDataRoutes } from '@/tests/render/test-renderers';
import FinishActionDialog from '@/routes/Queue/components/FinishActionDialog';

import FinishActionNotice from '../FinishActionNotice';

const NoAction: API.FinishAction = {
  action: API.FinishActionEnum.NONE,
  delay_minutes: 0,
  seconds_left: null,
};

const Options: API.FinishActionOptions = {
  options: [
    { id: API.FinishActionEnum.SHUTDOWN, unavailable_reason: null },
    { id: API.FinishActionEnum.POWEROFF, unavailable_reason: 'Not allowed' },
    { id: API.FinishActionEnum.COMMAND, unavailable_reason: null },
  ],
  command_path: '/config/downloads-finished',
};

describe('Finish action', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderAction = async (
    state = NoAction,
    permissions = [API.AccessEnum.ADMIN],
    path = '/queue',
  ) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const onGet = vi.fn();
    server.addRequestHandler('GET', SystemConstants.FINISH_ACTION_URL, state, onGet);
    server.addRequestHandler(
      'GET',
      `${SystemConstants.FINISH_ACTION_URL}/options`,
      Options,
    );

    const onSet = vi.fn();
    server.addRequestHandler('POST', SystemConstants.FINISH_ACTION_URL, NoAction, onSet);
    const updated = server.addSubscriptionHandler(
      SystemConstants.MODULE_URL,
      SystemConstants.FINISH_ACTION_UPDATED,
    );

    const Test = () => (
      <>
        <div>Queue page</div>
        <FinishActionNotice />
        <FinishActionDialog />
      </>
    );

    const renderData = renderDataRoutes(
      [
        { index: true, Component: () => <div>Index</div> },
        { path: '/queue/*', Component: Test },
      ],
      commonData,
      { routerProps: { initialEntries: [path] } },
    );

    await renderData.findByText('Queue page');
    return { ...renderData, onGet, onSet, updated, userEvent: setupUserEvent() };
  };

  test('should show and cancel the action', async () => {
    const { updated, findByText, queryByRole, getByRole, onGet, onSet } =
      await renderAction();
    await waitFor(() => expect(onGet).toHaveBeenCalled());
    expect(queryByRole('status')).toBeNull();

    // Downloading
    updated.fire({
      action: API.FinishActionEnum.POWEROFF,
      delay_minutes: 5,
      seconds_left: null,
    });
    await findByText('The computer running the application will be powered off');
    await findByText('Waiting for the downloads to finish');

    // The time is updated by the browser
    updated.fire({
      action: API.FinishActionEnum.SHUTDOWN,
      delay_minutes: 5,
      seconds_left: 65,
    });
    await findByText('The application will be closed');
    await findByText('No downloads, time left: 1:05');
    await findByText('No downloads, time left: 1:03', undefined, { timeout: 4000 });

    await clickButton('Minimize', getByRole);
    await waitFor(() => expect(queryByRole('status')).toBeNull());
    await clickButton('Show the action for finished downloads', getByRole);
    await findByText('The application will be closed');

    await clickButton('Cancel', getByRole);
    await waitFor(() => expect(onSet).toHaveBeenCalledTimes(1));
    expect(onSet.mock.calls[0][0].data.action).toBe(API.FinishActionEnum.NONE);

    updated.fire(NoAction);
    await waitFor(() => expect(queryByRole('status')).toBeNull());
  });

  test('should allow only administrators to cancel', async () => {
    const { findByRole, queryByRole } = await renderAction(
      { action: API.FinishActionEnum.COMMAND, delay_minutes: 1, seconds_left: 30 },
      [API.AccessEnum.QUEUE_VIEW],
    );

    expect(await findByRole('status')).toHaveTextContent('The command will be run');
    expect(queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  test('should set the action', async () => {
    const renderData = await renderAction(undefined, undefined, '/queue/finish-action');
    const { findByLabelText, getByLabelText, getByText, getByRole, onSet, router } =
      renderData;

    expect(await findByLabelText(/^Do nothing/)).toBeChecked();
    expect(getByLabelText(/^Power off/)).toBeDisabled();
    expect(getByText('Not allowed')).toBeTruthy();
    expect(getByText(/Create an executable file/)).toHaveTextContent(
      Options.command_path,
    );

    const { userEvent } = renderData;
    await userEvent.click(getByLabelText(/^Run a command/));

    const delay = getByLabelText('Waiting time (minutes)');
    await userEvent.clear(delay);
    await waitFor(() => expect(getByRole('button', { name: 'Save' })).toBeDisabled());
    await userEvent.type(delay, '15');

    await clickButton('Save', getByRole);
    await waitFor(() => expect(onSet).toHaveBeenCalledTimes(1));
    expect(onSet.mock.calls[0][0].data).toEqual({
      action: API.FinishActionEnum.COMMAND,
      delay_minutes: 15,
    });

    await waitFor(() => expect(router.state.location.pathname).toBe('/queue'));
    await navigateToUrl('/', router);
  });
});
