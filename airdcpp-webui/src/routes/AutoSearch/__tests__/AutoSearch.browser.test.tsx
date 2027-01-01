import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import AutoSearchConstants from '@/constants/AutoSearchConstants';
import SearchConstants from '@/constants/SearchConstants';
import { NewAutoSearchState } from '@/actions/ui/auto-search';
import { setInputFieldValues, setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { navigateToUrl } from '@/tests/helpers/test-helpers';
import {
  clickMenuItem,
  clickSubMenu,
  openMenu,
  waitDropdownInitialized,
} from '@/tests/helpers/test-menu-helpers';
import {
  AutoSearchDefaultsResponse,
  AutoSearchDisabledResponse,
  AutoSearchGroupsResponse,
  AutoSearchListResponse,
  AutoSearchSeriesResponse,
  AutoSearchStatusResponse,
} from '@/tests/mocks/api/auto-searches';
import { SearchTypesListResponse } from '@/tests/mocks/api/search';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { installTableMocks } from '@/tests/mocks/mock-table';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import AutoSearch from '../components/AutoSearch';
import { dateToTime, timeToDate } from '../components/AutoSearchFields';

interface RenderOptions {
  items?: API.AutoSearch[];
  permissions?: API.AccessEnum[];
  path?: string;
  source?: NewAutoSearchState['source'];
}

const SERIES_URL = `${AutoSearchConstants.ITEMS_URL}/${AutoSearchSeriesResponse.id}`;

describe('Auto search', () => {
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
    items = AutoSearchListResponse,
    permissions = [API.AccessEnum.ADMIN],
    path = '',
    source,
  }: RenderOptions = {}) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const tableMocks = installTableMocks(items, {
      server,
      moduleUrl: AutoSearchConstants.MODULE_URL,
      viewName: AutoSearchConstants.VIEW_ID,
    });

    const { ITEMS_URL, DEFAULTS_URL, STATUS_URL, GROUPS_URL } = AutoSearchConstants;
    addHandler('GET', GROUPS_URL, AutoSearchGroupsResponse);
    addHandler('GET', STATUS_URL, AutoSearchStatusResponse);
    addHandler('GET', DEFAULTS_URL, AutoSearchDefaultsResponse);
    addHandler('GET', SERIES_URL, AutoSearchSeriesResponse);
    addHandler('GET', SearchConstants.SEARCH_TYPES_URL, SearchTypesListResponse);
    server.addSubscriptionHandler(
      AutoSearchConstants.MODULE_URL,
      AutoSearchConstants.GROUPS_UPDATED,
    );

    const handlers = {
      onCreate: addHandler('POST', ITEMS_URL, AutoSearchDefaultsResponse),
      onUpdate: addHandler('PATCH', SERIES_URL, AutoSearchSeriesResponse),
      onRemove: addHandler('DELETE', SERIES_URL),
      onSearch: addHandler('POST', `${SERIES_URL}/search`),
      onNumber: addHandler('POST', `${SERIES_URL}/number`),
      onClearPaths: addHandler('DELETE', `${SERIES_URL}/finished_paths`),
      onClearError: addHandler('DELETE', `${SERIES_URL}/error`),
      onAddGroup: addHandler('POST', GROUPS_URL),
      onRemoveGroup: addHandler('POST', `${GROUPS_URL}/remove`),
      onRenameGroup: addHandler('POST', `${GROUPS_URL}/rename`),
    };

    const routes = [
      {
        index: true,
        Component: () => <div>Index page</div>,
      },
      {
        path: '/auto-search/*',
        Component: AutoSearch,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: {
        initialEntries: [
          { pathname: `/auto-search${path}`, state: source ? { source } : undefined },
        ],
      },
      viewType: VIEW_FIXED_HEIGHT,
    });

    return {
      ...renderData,
      ...handlers,
      socket: commonData.socket,
      tableMocks,
      userEvent: setupUserEvent(),
    };
  };

  // Saved dialogs return to the page after they have been closed
  const leavePage = async (
    { router }: Awaited<ReturnType<typeof renderLayout>>,
    path = '/auto-search',
  ) => {
    await waitFor(() => expect(router.state.location.pathname).toEqual(path));
    await navigateToUrl('/', router);
  };

  const getData = (handler: ReturnType<typeof vi.fn>, call = 0) =>
    handler.mock.calls[call][0].data;

  test('should show items and toggle them', async () => {
    const { findByText, findAllByRole, onUpdate, userEvent, router } =
      await renderLayout();

    await findByText(AutoSearchSeriesResponse.display_name);
    await findByText(AutoSearchDisabledResponse.display_name);

    const [toggle] = (await findAllByRole('checkbox')).map(
      (input) => input.parentElement!,
    );
    await userEvent.click(toggle);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(onUpdate)).toEqual({ enabled: false });

    await navigateToUrl('/', router);
  });

  test('should be read only without the edit permission', async () => {
    const { findByText, findAllByRole, queryByRole, router } = await renderLayout({
      permissions: [API.AccessEnum.AUTO_SEARCH_VIEW],
    });

    await findByText(AutoSearchSeriesResponse.display_name);
    for (const input of await findAllByRole('checkbox')) {
      expect(input.parentElement!).toHaveClass('disabled');
    }

    expect(queryByRole('button', { name: 'Actions...' })).toBeNull();
    await navigateToUrl('/', router);
  });

  test('should run actions', async () => {
    const renderResult = await renderLayout({ items: [AutoSearchSeriesResponse] });
    const { findByRole, userEvent, router, ...handlers } = renderResult;

    const clickAction = async (name: string, handler: ReturnType<typeof vi.fn>) => {
      await openMenu(AutoSearchSeriesResponse.display_name, renderResult);
      await clickMenuItem(name, renderResult);
      await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    };

    await clickAction('Search now', handlers.onSearch);
    await clickAction('Increase number', handlers.onNumber);
    expect(getData(handlers.onNumber)).toEqual({ direction: 'up' });
    await clickAction('Clear finished paths', handlers.onClearPaths);
    await clickAction('Clear error', handlers.onClearError);

    await openMenu(AutoSearchSeriesResponse.display_name, renderResult);
    await clickSubMenu('Move to group', renderResult);
    await clickMenuItem('Failed Bundles', renderResult);
    await waitFor(() => expect(handlers.onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(handlers.onUpdate)).toEqual({ group: 'Failed Bundles' });

    await openMenu(AutoSearchSeriesResponse.display_name, renderResult);
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Remove auto search' }));
    await waitFor(() => expect(handlers.onRemove).toHaveBeenCalledTimes(1));

    await navigateToUrl('/', router);
  });

  test('should add an item for each line', async () => {
    const renderResult = await renderLayout({ path: '/entries' });
    const { findByRole, findByLabelText, onCreate, userEvent } = renderResult;

    const searchString = await findByLabelText('Search string');
    await userEvent.type(searchString, 'First item{enter}{enter} Second item');
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(2));
    expect(getData(onCreate)).toMatchObject({
      search_string: 'First item',
      action: 'download',
      target: AutoSearchDefaultsResponse.target,
      expire_time: null,
      match_method: 'partial',
      search_days: [0, 1, 2, 3, 4, 5, 6],
      start_time: '00:00',
      use_params: false,
      number_length: 2,
    });
    expect(getData(onCreate, 1).search_string).toEqual('Second item');

    await leavePage(renderResult);
  });

  test('should use the provided values and hide advanced options', async () => {
    const renderResult = await renderLayout({
      path: '/entries',
      source: { search_string: 'From results', file_type: { id: 'directory', str: '' } },
    });
    const { findByRole, findByLabelText, getByLabelText, getByText } = renderResult;
    const { onCreate, userEvent } = renderResult;

    expect(await findByLabelText('Search string')).toHaveValue('From results');
    expect(getByLabelText('Current number')).not.toBeVisible();

    await userEvent.click(getByText('Show advanced options'));
    await waitFor(() => expect(getByLabelText('Current number')).toBeVisible());
    expect(getByLabelText('Current number')).toBeDisabled();

    await userEvent.click(await findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(getData(onCreate)).toMatchObject({
      search_string: 'From results',
      file_type: 'directory',
    });

    await leavePage(renderResult);
  });

  test('should allow adding duplicates', async () => {
    const renderResult = await renderLayout({
      path: '/entries',
      source: { search_string: 'Duplicate' },
    });
    const { findByRole, findByLabelText, findByText, onCreate } = renderResult;
    const { socket, userEvent } = renderResult;

    // The mock server doesn't support field errors
    const originalPost = socket.post;
    const postSpy = vi.spyOn(socket, 'post').mockImplementation((url, data) => {
      if (url !== AutoSearchConstants.ITEMS_URL) {
        return originalPost(url, data);
      }

      postSpy.mockRestore();
      return Promise.reject({
        code: 422,
        message: 'Validation failed',
        json: {
          code: 'already_exists',
          field: 'search_string',
          message: 'An item with the same name exists already',
        },
      });
    });

    await findByLabelText('Search string');
    await userEvent.click(await findByRole('button', { name: 'Save' }));
    await findByText('An item with the same name exists already');
    await userEvent.click(
      await findByText('Save even if the same search string exists already'),
    );

    await userEvent.click(await findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(getData(onCreate)).toMatchObject({
      search_string: 'Duplicate',
      allow_duplicate: true,
    });

    await leavePage(renderResult);
  });

  test('should send only the changed values of existing items', async () => {
    const renderResult = await renderLayout();
    const { findByRole, findByLabelText, getByLabelText, getByText } = renderResult;
    const { onUpdate, userEvent } = renderResult;

    await openMenu(AutoSearchSeriesResponse.display_name, renderResult);
    await clickMenuItem('Edit', renderResult);

    expect(await findByLabelText('Search string')).toHaveValue(
      AutoSearchSeriesResponse.search_string,
    );
    await userEvent.click(getByText('Show advanced options'));
    await waitFor(() => expect(getByLabelText('Current number')).toBeVisible());
    await setInputFieldValues(renderResult, {
      'Current number': '5',
      'Excluded words (optional)': 'bad words',
    });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(onUpdate)).toEqual({ current_number: 5, excluded: 'bad words' });

    await leavePage(renderResult);
  });

  test('should manage groups', async () => {
    const renderResult = await renderLayout({ path: '/groups' });
    const { findByRole, findByPlaceholderText, findByText } = renderResult;
    const { onAddGroup, onRenameGroup, onRemoveGroup, userEvent } = renderResult;

    const waitPromptClosed = () =>
      waitFor(() => expect(renderResult.queryByPlaceholderText('Group name')).toBeNull());

    await userEvent.click(await findByRole('button', { name: 'Add group' }));
    await userEvent.type(await findByPlaceholderText('Group name'), 'New group');
    await userEvent.click(await findByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onAddGroup).toHaveBeenCalledTimes(1));
    expect(getData(onAddGroup)).toEqual({ name: 'New group' });
    await waitPromptClosed();

    await waitDropdownInitialized('Series', renderResult);
    await openMenu('Series', renderResult);
    await clickMenuItem('Rename', renderResult);
    const input = await findByPlaceholderText('Group name');
    await userEvent.clear(input);
    await userEvent.type(input, 'Shows');
    await userEvent.click(await findByRole('button', { name: 'Rename' }));
    await waitFor(() => expect(onRenameGroup).toHaveBeenCalledTimes(1));
    expect(getData(onRenameGroup)).toEqual({ name: 'Series', new_name: 'Shows' });
    await waitPromptClosed();

    await waitDropdownInitialized('Series', renderResult);
    await openMenu('Series', renderResult);
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(
      await findByText('Remove the auto searches in the group as well'),
    );
    await userEvent.click(await findByRole('button', { name: 'Remove group' }));
    await waitFor(() => expect(onRemoveGroup).toHaveBeenCalledTimes(1));
    expect(getData(onRemoveGroup)).toEqual({ name: 'Series', remove_items: true });

    await userEvent.click(await findByRole('button', { name: 'Close' }));
    await leavePage(renderResult);
  });

  test('should filter by group', async () => {
    const renderResult = await renderLayout();
    const { findByRole, tableMocks, userEvent, router } = renderResult;

    const button = await waitDropdownInitialized('All groups', renderResult);
    await userEvent.click(button);
    await userEvent.click(await findByRole('menuitem', { name: 'Series' }));
    await waitFor(() =>
      expect(tableMocks.filter.onUpdateFilter).toHaveBeenCalledTimes(1),
    );
    expect(getData(tableMocks.filter.onUpdateFilter)).toEqual({
      pattern: 'Series',
      method: API.FilterMethod.EXACT,
      property: 'group',
    });

    await navigateToUrl('/', router);
  });

  test('should convert dates', () => {
    expect(timeToDate(0)).toBeNull();
    expect(dateToTime(null)).toBeNull();

    const time = dateToTime('2030-02-03')!;
    expect(timeToDate(time)).toEqual('2030-02-03');
    expect(new Date(time * 1000).getHours()).toEqual(23);
  });
});
