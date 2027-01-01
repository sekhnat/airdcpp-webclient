import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import FavoriteUserConstants from '@/constants/FavoriteUserConstants';
import MenuConstants from '@/constants/MenuConstants';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { navigateToUrl } from '@/tests/helpers/test-helpers';
import { clickMenuItem, openMenu } from '@/tests/helpers/test-menu-helpers';
import {
  FavoriteUserListResponse,
  FavoriteUserOfflineResponse,
  FavoriteUserOnlineResponse,
} from '@/tests/mocks/api/favorite-users';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { installTableMocks } from '@/tests/mocks/mock-table';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import FavoriteUsers from '../components/FavoriteUsers';

describe('Favorite users', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLayout = async (
    items = FavoriteUserListResponse,
    permissions = [API.AccessEnum.ADMIN],
  ) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const tableMocks = installTableMocks(items, {
      server,
      moduleUrl: FavoriteUserConstants.MODULE_URL,
      viewName: FavoriteUserConstants.VIEW_ID,
    });

    server.addRequestHandler(
      'POST',
      `${MenuConstants.MODULE_URL}/${MenuConstants.HINTED_USER}/list_grouped`,
      [],
    );

    const routes = [
      {
        index: true,
        Component: () => <div>Index page</div>,
      },
      {
        path: '/favorite-users/*',
        Component: FavoriteUsers,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: ['/favorite-users'] },
      viewType: VIEW_FIXED_HEIGHT,
    });

    return { ...renderData, tableMocks, userEvent: setupUserEvent() };
  };

  const installUpdateMock = (id: string) => {
    const onUpdate = vi.fn();
    server.addRequestHandler(
      'PATCH',
      `${FavoriteUserConstants.USERS_URL}/${id}`,
      undefined,
      onUpdate,
    );
    return onUpdate;
  };

  test('should render online and offline users', async () => {
    const { findByText, findAllByText, router } = await renderLayout();

    await findByText(FavoriteUserOnlineResponse.user.nicks);
    await findByText(FavoriteUserOfflineResponse.user.nicks);

    expect(await findAllByText('Online')).toHaveLength(1);
    await findByText(FavoriteUserOfflineResponse.hubs);

    await navigateToUrl('/', router);
  });

  test('should show a message without users', async () => {
    const { findByText, router } = await renderLayout([]);
    await findByText('No favorite users');
    await navigateToUrl('/', router);
  });

  test('should change settings', async () => {
    const onUpdate = installUpdateMock(FavoriteUserOfflineResponse.id);
    const { findAllByRole, userEvent, router } = await renderLayout([
      FavoriteUserOfflineResponse,
    ]);

    const [autoGrant, ignoreLimits] = (await findAllByRole('checkbox')).map(
      (input) => input.parentElement!,
    );
    await userEvent.click(autoGrant);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate.mock.calls[0][0].data).toEqual({ auto_grant_slot: true });

    await userEvent.click(ignoreLimits);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    expect(onUpdate.mock.calls[1][0].data).toEqual({ ignore_speed_limit: true });

    await navigateToUrl('/', router);
  });

  test('should not change settings without permission', async () => {
    const onUpdate = installUpdateMock(FavoriteUserOfflineResponse.id);
    const { findAllByRole, router } = await renderLayout(
      [FavoriteUserOfflineResponse],
      [API.AccessEnum.SETTINGS_VIEW],
    );

    const [autoGrant] = (await findAllByRole('checkbox')).map(
      (input) => input.parentElement!,
    );
    expect(autoGrant).toHaveClass('disabled');
    autoGrant.click();
    expect(onUpdate).not.toHaveBeenCalled();

    await navigateToUrl('/', router);
  });

  test('should edit description', async () => {
    const onUpdate = installUpdateMock(FavoriteUserOnlineResponse.id);
    const renderResult = await renderLayout([FavoriteUserOnlineResponse]);
    const { findByPlaceholderText, findByRole, userEvent, router } = renderResult;

    await openMenu(FavoriteUserOnlineResponse.description, renderResult);
    await clickMenuItem('Edit description', renderResult);

    const input = await findByPlaceholderText('Enter description');
    expect(input).toHaveValue(FavoriteUserOnlineResponse.description);

    await userEvent.clear(input);
    await userEvent.type(input, 'New description');
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate.mock.calls[0][0].data).toEqual({ description: 'New description' });

    await navigateToUrl('/', router);
  });
});
