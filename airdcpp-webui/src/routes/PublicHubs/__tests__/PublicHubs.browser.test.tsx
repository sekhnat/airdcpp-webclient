import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import FavoriteHubConstants from '@/constants/FavoriteHubConstants';
import HubConstants from '@/constants/HubConstants';
import PublicHubConstants from '@/constants/PublicHubConstants';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { navigateToUrl } from '@/tests/helpers/test-helpers';
import {
  clickMenuItem,
  openMenu,
  waitDropdownInitialized,
} from '@/tests/helpers/test-menu-helpers';
import {
  PublicHub1Response,
  PublicHub2Response,
  PublicHubList1Response,
  PublicHubList2Response,
  PublicHubListsResponse,
  PublicHubsResponse,
} from '@/tests/mocks/api/public-hubs';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { installTableMocks } from '@/tests/mocks/mock-table';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import PublicHubs from '../components/PublicHubs';

const { MODULE_URL, LISTS_URL, LIST_UPDATED, LISTS_CHANGED, VIEW_ID } =
  PublicHubConstants;

interface RenderOptions {
  path?: string;
  lists?: API.PublicHubList[];
  hubs?: API.PublicHub[];
  permissions?: API.AccessEnum[];
}

describe('Public hubs', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const addHandler = (method: string, url: string, response?: object) => {
    const handler = vi.fn();
    server.addRequestHandler(method, url, response, handler);
    return handler;
  };

  const renderLayout = async ({
    path = '',
    lists = PublicHubListsResponse,
    hubs = PublicHubsResponse,
    permissions = [API.AccessEnum.ADMIN],
  }: RenderOptions = {}) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const tableMocks = installTableMocks(hubs, {
      server,
      moduleUrl: MODULE_URL,
      viewName: VIEW_ID,
    });

    const listUrl = `${LISTS_URL}/${PublicHubList1Response.id}`;
    const handlers = {
      onGetLists: addHandler('GET', LISTS_URL, lists),
      onLoad: addHandler('POST', `${listUrl}/load`),
      onLoadSecond: addHandler('POST', `${LISTS_URL}/${PublicHubList2Response.id}/load`),
      onAdd: addHandler('POST', LISTS_URL, PublicHubList2Response),
      onReset: addHandler('POST', `${LISTS_URL}/reset`),
      onMove: addHandler('POST', `${listUrl}/move`),
      onRemove: addHandler('DELETE', listUrl),
      onConnect: addHandler('POST', HubConstants.SESSIONS_URL, { id: 10 }),
      onAddFavorite: addHandler('POST', FavoriteHubConstants.HUBS_URL, { id: 20 }),
      listUpdated: server.addSubscriptionHandler(MODULE_URL, LIST_UPDATED),
      listsChanged: server.addSubscriptionHandler(MODULE_URL, LISTS_CHANGED),
    };

    const routes = [
      {
        index: true,
        Component: () => <div>Index page</div>,
      },
      {
        path: '/public-hubs/*',
        Component: PublicHubs,
      },
      {
        path: '/hubs/*',
        Component: () => <div>Hub session page</div>,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: [`/public-hubs${path}`] },
      viewType: VIEW_FIXED_HEIGHT,
    });

    return { ...renderData, ...handlers, tableMocks, userEvent: setupUserEvent() };
  };

  const getData = (handler: ReturnType<typeof vi.fn>, call = 0) =>
    handler.mock.calls[call][0].data;

  test('should load and show hubs', async () => {
    const { findByText, onLoad, tableMocks, router } = await renderLayout();

    await findByText(PublicHub1Response.name);
    await findByText(PublicHub2Response.name);
    await findByText(/^Updated /);

    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(getData(onLoad)).toEqual({ force: false });
    expect(getData(tableMocks.onSettings)).toMatchObject({
      source_filter: { property: 'list_id', pattern: 1, method: 3 },
    });

    await navigateToUrl('/', router);
  });

  test('should refresh and switch lists', async () => {
    const renderResult = await renderLayout();
    const { findByRole, findByText, userEvent, router, tableMocks } = renderResult;
    const { onLoad, onLoadSecond } = renderResult;

    await userEvent.click(await findByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(2));
    expect(getData(onLoad, 1)).toEqual({ force: true });

    await userEvent.selectOptions(
      await findByRole('combobox', { name: 'Hub list' }),
      PublicHubList2Response.url,
    );
    await waitFor(() => expect(onLoadSecond).toHaveBeenCalledTimes(1));
    await findByText('Downloading the list failed: 404 Not Found');

    const filters = () =>
      tableMocks.onSettings.mock.calls
        .map(([{ data }]: any) => data.source_filter?.pattern)
        .filter(Boolean);
    await waitFor(() => expect(filters()).toEqual([1, 2]));

    await navigateToUrl('/', router);
  });

  test('should show download errors and updates', async () => {
    const list = { ...PublicHubList2Response };
    const { findAllByText, findByText, listUpdated, onGetLists, router } =
      await renderLayout({ lists: [list], hubs: [] });

    await findByText('The hub list could not be downloaded');
    await findAllByText(/404 Not Found/);

    Object.assign(list, { state: API.PublicHubListStateEnum.DOWNLOADING, error: '' });
    listUpdated.fire(list);
    await waitFor(() => expect(onGetLists).toHaveBeenCalledTimes(2));
    await waitFor(async () =>
      expect(await findAllByText('Downloading list')).toHaveLength(2),
    );

    await navigateToUrl('/', router);
  });

  test('should connect to hubs', async () => {
    const renderResult = await renderLayout();
    const { findByText, onConnect, router } = renderResult;

    await openMenu(PublicHub1Response.name, renderResult);
    await clickMenuItem('Connect', renderResult);

    await findByText('Hub session page');
    expect(getData(onConnect)).toEqual({ hub_url: PublicHub1Response.hub_url });
    await navigateToUrl('/', router);
  });

  test('should add favorite hubs', async () => {
    const renderResult = await renderLayout();
    const { onAddFavorite, router } = renderResult;

    await openMenu(PublicHub1Response.name, renderResult);
    await clickMenuItem('Add to favorites', renderResult);

    await waitFor(() => expect(onAddFavorite).toHaveBeenCalledTimes(1));
    expect(getData(onAddFavorite)).toEqual({
      name: PublicHub1Response.name,
      hub_url: PublicHub1Response.hub_url,
      hub_description: PublicHub1Response.description,
    });

    await navigateToUrl('/', router);
  });

  test('should hide actions without permissions', async () => {
    const renderResult = await renderLayout({ permissions: [API.AccessEnum.HUBS_VIEW] });
    const { findByRole, findByText, queryByRole, router } = renderResult;

    await findByText(PublicHub1Response.name);
    await findByRole('button', { name: 'Refresh' });
    expect(queryByRole('button', { name: 'Manage lists...' })).toBeNull();

    await openMenu(PublicHub1Response.name, renderResult);
    expect(queryByRole('menuitem', { name: 'Copy address' })).toBeTruthy();
    expect(queryByRole('menuitem', { name: 'Connect' })).toBeNull();
    expect(queryByRole('menuitem', { name: 'Add to favorites' })).toBeNull();

    await navigateToUrl('/', router);
  });

  test('should manage lists', async () => {
    const renderResult = await renderLayout({ path: '/lists' });
    const { findByRole, findByPlaceholderText, queryByPlaceholderText } = renderResult;
    const { onAdd, onMove, onRemove, onReset, queryByRole, router, userEvent } =
      renderResult;
    const { url } = PublicHubList1Response;

    await waitDropdownInitialized(url, renderResult);
    await openMenu(url, renderResult);
    await clickMenuItem('Move down', renderResult);
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    expect(getData(onMove)).toEqual({ direction: 'down' });

    await openMenu(url, renderResult);
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Remove list' }));
    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(queryByRole('button', { name: 'Remove list' })).toBeNull(),
    );

    await userEvent.click(await findByRole('button', { name: 'Restore defaults' }));
    await findByRole('button', { name: "Don't restore" });
    const resetButtons = renderResult.getAllByRole('button', {
      name: 'Restore defaults',
    });
    await userEvent.click(resetButtons.at(-1)!);
    await waitFor(() => expect(onReset).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(queryByRole('button', { name: "Don't restore" })).toBeNull(),
    );

    await userEvent.click(await findByRole('button', { name: 'Add list' }));
    const placeholder = 'https://example.com/hublist.xml.bz2';
    await userEvent.type(
      await findByPlaceholderText(placeholder),
      ' https://example.net/list.xml{enter}',
    );
    await userEvent.click(
      renderResult.getAllByRole('button', { name: 'Add list' }).at(-1)!,
    );
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(getData(onAdd)).toEqual({ url: 'https://example.net/list.xml' });
    await waitFor(() => expect(queryByPlaceholderText(placeholder)).toBeNull());

    await userEvent.click(await findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(router.state.location.pathname).toEqual('/public-hubs'));
    await navigateToUrl('/', router);
  });
});
