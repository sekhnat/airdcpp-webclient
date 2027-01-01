import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { useTranslation } from 'react-i18next';

import * as UI from '@/types/ui';

import UserCommandConstants from '@/constants/UserCommandConstants';
import { setInputFieldValues, setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { clickMenuItem, openMenu } from '@/tests/helpers/test-menu-helpers';
import {
  UserCommandListResponse,
  UserCommandRawResponse,
} from '@/tests/mocks/api/user-commands';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { VIEW_SCROLLABLE } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';
import { getModuleT } from '@/utils/TranslationUtils';

import UserCommandList from '../components/user-commands/UserCommandList';

const openCommandMenu = async (
  name: string,
  renderResult: Parameters<typeof openMenu>[1],
) => {
  // The dropdowns are initialized only after rendering them
  const button = await renderResult.findByRole('button', { name });
  await waitFor(() =>
    expect(button.parentElement!.querySelector('.menu')).toHaveAttribute('tabindex'),
  );

  await openMenu(name, renderResult);
};

describe('User commands', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLayout = async (commands: object[] = UserCommandListResponse) => {
    const commonData = await initCommonDataMocks(server);

    const addHandler = (method: string, path: string, response?: object) => {
      const handler = vi.fn();
      server.addRequestHandler(
        method,
        `${UserCommandConstants.COMMANDS_URL}${path}`,
        response,
        handler,
      );
      return handler;
    };

    const id = UserCommandRawResponse.id;
    const onList = addHandler('GET', '', commands);
    addHandler('GET', `/${id}`, UserCommandRawResponse);
    const onCreate = addHandler('POST', '');
    const onUpdate = addHandler('PATCH', `/${id}`);
    const onRemove = addHandler('DELETE', `/${id}`);
    const onMove = addHandler('POST', `/${id}/move`);

    const UserCommandsTest = () => {
      const { t } = useTranslation();
      return (
        <div id="setting-scroll-context">
          <UserCommandList
            moduleT={getModuleT(t, [UI.Modules.SETTINGS, 'profile', 'hubCommands'])}
          />
        </div>
      );
    };

    const routes = [
      {
        path: '/settings/*',
        Component: UserCommandsTest,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: ['/settings'] },
      viewType: VIEW_SCROLLABLE,
    });

    return {
      ...renderData,
      userEvent: setupUserEvent(),
      onList,
      onCreate,
      onUpdate,
      onRemove,
      onMove,
    };
  };

  test('should show commands', async () => {
    const { findByText, getAllByText } = await renderLayout();

    await findByText(UserCommandRawResponse.name);
    await findByText('Users, Filelists');

    // Type and name
    expect(getAllByText('Separator')).toHaveLength(2);
  });

  test('should show a message without commands', async () => {
    const { findByText } = await renderLayout([]);
    await findByText('No commands');
  });

  test('should create new', async () => {
    const renderResult = await renderLayout([]);
    const { findByRole, findByLabelText, userEvent, onCreate, onList } = renderResult;

    await userEvent.click(await findByRole('button', { name: 'Add command' }));

    const nick = await findByLabelText('Receiver of the private message (optional)');
    expect(nick).toBeDisabled();
    await userEvent.selectOptions(await findByLabelText('Type'), 'Private message');
    expect(nick).toBeEnabled();

    await setInputFieldValues(renderResult, {
      Name: 'Say hello',
      Command: 'Hello there',
      'Receiver of the private message (optional)': 'Bot',
    });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0][0].data).toMatchObject({
      type: 'private_message',
      name: 'Say hello',
      command: 'Hello there',
      nick: 'Bot',
      contexts: ['user'],
    });

    // The list should be updated
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(2));
  });

  test('should edit existing', async () => {
    const renderResult = await renderLayout();
    const { findByRole, findByLabelText, userEvent, onUpdate, onList } = renderResult;

    await openCommandMenu(UserCommandRawResponse.name, renderResult);
    await clickMenuItem('Edit', renderResult);

    const name = await findByLabelText('Name');
    await waitFor(() => expect(name).toHaveValue(UserCommandRawResponse.name));
    await setInputFieldValues(renderResult, { Name: 'New name' });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate.mock.calls[0][0].data).toEqual({ name: 'New name' });
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(2));
  });

  test('should move and remove', async () => {
    const renderResult = await renderLayout();
    const { findByRole, userEvent, onMove, onRemove, onList } = renderResult;

    await openCommandMenu(UserCommandRawResponse.name, renderResult);
    await clickMenuItem('Move down', renderResult);
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    expect(onMove.mock.calls[0][0].data).toEqual({ direction: 'down' });
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(2));

    await openCommandMenu(UserCommandRawResponse.name, renderResult);
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Remove command' }));
    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(3));
  });

  test('should not edit separators', async () => {
    const renderResult = await renderLayout();
    await openCommandMenu('Separator', renderResult);

    expect(renderResult.getByRole('menuitem', { name: 'Remove' })).toBeTruthy();
    expect(renderResult.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
  });
});
