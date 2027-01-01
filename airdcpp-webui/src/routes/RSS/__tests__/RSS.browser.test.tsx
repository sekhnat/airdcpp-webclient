import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import { NewRssFeedState } from '@/actions/ui/rss';
import AutoSearchConstants from '@/constants/AutoSearchConstants';
import RssConstants from '@/constants/RssConstants';
import { setInputFieldValues, setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { navigateToUrl } from '@/tests/helpers/test-helpers';
import { clickMenuItem, openMenu } from '@/tests/helpers/test-menu-helpers';
import { AutoSearchGroupsResponse } from '@/tests/mocks/api/auto-searches';
import {
  RssEntryListResponse,
  RssEntryQueuedResponse,
  RssFeedFailingResponse,
  RssFeedListResponse,
  RssFeedReleasesResponse,
  RssFilterResponse,
} from '@/tests/mocks/api/rss';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { installTableMocks } from '@/tests/mocks/mock-table';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import RSS from '../components/RSS';

const { MODULE_URL, FEEDS_URL } = RssConstants;
const FEED_URL = `${FEEDS_URL}/${RssFeedReleasesResponse.id}`;

interface RenderOptions {
  path?: string;
  source?: NewRssFeedState['source'];
  permissions?: API.AccessEnum[];
}

describe('RSS', () => {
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
    source,
    permissions = [API.AccessEnum.ADMIN],
  }: RenderOptions = {}) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    installTableMocks(RssEntryListResponse, {
      server,
      moduleUrl: MODULE_URL,
      viewName: RssConstants.ENTRY_VIEW_ID,
    });
    installTableMocks(RssFeedListResponse, {
      server,
      moduleUrl: MODULE_URL,
      viewName: RssConstants.FEED_VIEW_ID,
    });

    addHandler('GET', FEEDS_URL, RssFeedListResponse);
    addHandler('GET', FEED_URL, RssFeedReleasesResponse);
    addHandler('GET', AutoSearchConstants.GROUPS_URL, AutoSearchGroupsResponse);
    for (const event of [
      RssConstants.FEED_ADDED,
      RssConstants.FEED_UPDATED,
      RssConstants.FEED_REMOVED,
    ]) {
      server.addSubscriptionHandler(MODULE_URL, event);
    }

    const handlers = {
      onCreate: addHandler('POST', FEEDS_URL, RssFeedReleasesResponse),
      onUpdate: addHandler('PATCH', FEED_URL, RssFeedReleasesResponse),
      onRemove: addHandler('DELETE', FEED_URL),
      onRefresh: addHandler('POST', `${FEED_URL}/refresh`),
      onMatch: addHandler('POST', `${FEED_URL}/match_filters`),
      onClear: addHandler('DELETE', `${FEED_URL}/entries`),
    };

    const routes = [
      {
        index: true,
        Component: () => <div>Index page</div>,
      },
      {
        path: '/rss/*',
        Component: RSS,
      },
      {
        path: '/auto-search/*',
        Component: () => <div>Auto search page</div>,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: {
        initialEntries: [
          { pathname: `/rss${path}`, state: source ? { source } : undefined },
        ],
      },
      viewType: VIEW_FIXED_HEIGHT,
    });

    return { ...renderData, ...handlers, userEvent: setupUserEvent() };
  };

  // Saved dialogs return to the page after they have been closed
  const leavePage = async (
    { router }: Awaited<ReturnType<typeof renderLayout>>,
    path = '/rss/feeds',
  ) => {
    await waitFor(() => expect(router.state.location.pathname).toEqual(path));
    await navigateToUrl('/', router);
  };

  const getData = (handler: ReturnType<typeof vi.fn>) => handler.mock.calls[0][0].data;

  test('should show entries', async () => {
    const renderResult = await renderLayout();
    const { findByText, queryByRole, router } = renderResult;

    await findByText(RssEntryQueuedResponse.title);
    await findByText('Added');

    // Entities should be decoded and unsafe links ignored
    await openMenu('What’s new', renderResult);
    expect(queryByRole('menuitem', { name: 'Search' })).toBeTruthy();
    expect(queryByRole('menuitem', { name: 'Open link' })).toBeNull();

    await navigateToUrl('/', router);
  });

  test('should add auto searches from entries', async () => {
    const renderResult = await renderLayout();
    const { findByText, router } = renderResult;

    await openMenu(RssEntryQueuedResponse.title, renderResult);
    expect(renderResult.getByRole('menuitem', { name: 'Open link' })).toBeTruthy();
    await clickMenuItem('Add to auto search', renderResult);

    await findByText('Auto search page');
    expect(router.state.location.pathname).toEqual('/auto-search/entries');
    expect(router.state.location.state).toEqual({
      source: {
        search_string: RssEntryQueuedResponse.title,
        file_type: { id: 'directory', str: '' },
        remove_after_hit: true,
      },
    });

    await navigateToUrl('/', router);
  });

  test('should run feed actions', async () => {
    const renderResult = await renderLayout();
    const { findByRole, findByText, userEvent, router, ...handlers } = renderResult;

    await userEvent.click(await findByText('Feeds'));
    await findByText(RssFeedFailingResponse.last_error);

    const openFeedMenu = () => openMenu(RssFeedReleasesResponse.name, renderResult);

    await openFeedMenu();
    await clickMenuItem('Refresh now', renderResult);
    await waitFor(() => expect(handlers.onRefresh).toHaveBeenCalledTimes(1));

    await openFeedMenu();
    await clickMenuItem('Apply filters to existing entries', renderResult);
    await waitFor(() => expect(handlers.onMatch).toHaveBeenCalledTimes(1));

    await openFeedMenu();
    await clickMenuItem('Clear entries', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Clear entries' }));
    await waitFor(() => expect(handlers.onClear).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(renderResult.queryByRole('dialog')).toBeNull());

    await openFeedMenu();
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Remove feed' }));
    await waitFor(() => expect(handlers.onRemove).toHaveBeenCalledTimes(1));

    await navigateToUrl('/', router);
  });

  test('should be read only without the edit permission', async () => {
    const { findByText, findAllByRole, queryByRole, router } = await renderLayout({
      path: '/feeds',
      permissions: [API.AccessEnum.RSS_VIEW],
    });

    await findByText(RssFeedFailingResponse.last_error);
    for (const input of await findAllByRole('checkbox')) {
      expect(input.parentElement!).toHaveClass('disabled');
    }

    expect(queryByRole('button', { name: 'Add feed' })).toBeNull();
    await navigateToUrl('/', router);
  });

  test('should add feeds', async () => {
    const renderResult = await renderLayout({ path: '/feeds' });
    const { findByRole, findByLabelText, onCreate, userEvent } = renderResult;

    await userEvent.click(await findByRole('button', { name: 'Add feed' }));
    await findByLabelText('Address');
    await setInputFieldValues(renderResult, {
      Name: 'New feed',
      Address: 'https://example.com/new.xml',
    });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(getData(onCreate)).toEqual({
      name: 'New feed',
      url: 'https://example.com/new.xml',
      update_interval: 60,
      enabled: true,
    });

    await leavePage(renderResult);
  });

  test('should use the provided values for new feeds', async () => {
    const renderResult = await renderLayout({
      path: '/feeds/edit',
      source: { name: 'News', url: 'https://example.com/news.xml' },
    });
    const { findByLabelText, getByLabelText, getByRole, userEvent, router } =
      renderResult;

    expect(await findByLabelText('Name')).toHaveValue('News');
    expect(getByLabelText('Address')).toHaveValue('https://example.com/news.xml');
    expect(getByLabelText('Update interval (minutes)')).toHaveValue('60');

    await userEvent.click(getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(router.state.location.pathname).toEqual('/rss/feeds'));

    await navigateToUrl('/', router);
  });

  test('should edit feeds', async () => {
    const renderResult = await renderLayout({
      path: `/feeds/edit/${RssFeedReleasesResponse.id}`,
    });
    const { findByRole, findByLabelText, onUpdate, userEvent } = renderResult;

    await waitFor(async () =>
      expect(await findByLabelText('Name')).toHaveValue(RssFeedReleasesResponse.name),
    );
    await setInputFieldValues(renderResult, { 'Update interval (minutes)': '120' });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(onUpdate)).toEqual({ update_interval: 120 });

    await leavePage(renderResult);
  });

  test('should edit filters', async () => {
    const renderResult = await renderLayout({
      path: `/feeds/filters/${RssFeedReleasesResponse.id}`,
    });
    const { findByRole, findByLabelText, findAllByLabelText } = renderResult;
    const { onUpdate, userEvent } = renderResult;

    expect(await findByLabelText('Pattern for the title')).toHaveValue(
      RssFilterResponse.pattern,
    );
    expect(await findByLabelText('Auto search group (optional)')).toHaveValue('Series');

    await userEvent.click(await findByRole('button', { name: 'Add' }));
    await waitFor(async () =>
      expect(await findAllByLabelText('Pattern for the title')).toHaveLength(2),
    );

    const [, pattern] = await findAllByLabelText('Pattern for the title');
    await userEvent.type(pattern, 'Unwanted');
    const [, action] = await findAllByLabelText('Action');
    await userEvent.selectOptions(action, 'Remove the entry from the list');
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(onUpdate)).toMatchObject({
      filters: [
        RssFilterResponse,
        {
          pattern: 'Unwanted',
          match_method: 'partial',
          action: 'remove',
          expire_days: 3,
          skip_dupes: true,
          exact_match: true,
        },
      ],
    });

    await leavePage(renderResult);
  });
});
