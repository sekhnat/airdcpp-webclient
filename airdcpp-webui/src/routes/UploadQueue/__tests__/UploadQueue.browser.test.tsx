import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import * as API from '@/types/api';

import FinishedUploadConstants from '@/constants/FinishedUploadConstants';
import UploadQueueConstants from '@/constants/UploadQueueConstants';
import MenuConstants from '@/constants/MenuConstants';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { navigateToUrl } from '@/tests/helpers/test-helpers';
import { clickMenuItem, openMenu } from '@/tests/helpers/test-menu-helpers';
import {
  FinishedUpload1Response,
  UploadQueueItem1Response,
  UploadQueueItem2Response,
  UploadQueueListResponse,
} from '@/tests/mocks/api/upload-queue';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { installTableMocks } from '@/tests/mocks/mock-table';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import UploadQueue from '../components/UploadQueue';

describe('Upload queue', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLayout = async (
    items = UploadQueueListResponse,
    permissions = [API.AccessEnum.ADMIN],
    finishedItems = [FinishedUpload1Response],
  ) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const tableMocks = installTableMocks(items, {
      server,
      moduleUrl: UploadQueueConstants.MODULE_URL,
      viewName: UploadQueueConstants.VIEW_ID,
    });
    installTableMocks(finishedItems, {
      server,
      moduleUrl: FinishedUploadConstants.MODULE_URL,
      viewName: FinishedUploadConstants.VIEW_ID,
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
        path: '/upload-queue/*',
        Component: UploadQueue,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: ['/upload-queue'] },
      viewType: VIEW_FIXED_HEIGHT,
    });

    return { ...renderData, tableMocks, userEvent: setupUserEvent() };
  };

  test('should render waiting users', async () => {
    const { findByText, router } = await renderLayout();

    await findByText(UploadQueueItem1Response.name);
    await findByText(UploadQueueItem2Response.name);
    await findByText(/25\.0 %/);
    await findByText(UploadQueueItem2Response.user.nicks);

    await navigateToUrl('/', router);
  });

  test('should show a message without users', async () => {
    const { findByText, router } = await renderLayout([]);
    await findByText('No users waiting for a slot');
    await navigateToUrl('/', router);
  });

  test('should remove user', async () => {
    const onRemove = vi.fn();
    server.addRequestHandler(
      'DELETE',
      `${UploadQueueConstants.USERS_URL}/${UploadQueueItem1Response.user.cid}`,
      undefined,
      onRemove,
    );

    const renderResult = await renderLayout([UploadQueueItem1Response]);

    await openMenu(UploadQueueItem1Response.user.nicks, renderResult);
    await clickMenuItem('Remove user from upload queue', renderResult);

    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
    await navigateToUrl('/', renderResult.router);
  });

  test('should show, remove and clear finished uploads', async () => {
    const addRemoveHandler = (url: string) => {
      const handler = vi.fn();
      server.addRequestHandler('DELETE', url, undefined, handler);
      return handler;
    };

    const { MODULE_URL } = FinishedUploadConstants;
    const { name } = FinishedUpload1Response;
    const onRemove = addRemoveHandler(`${MODULE_URL}/${FinishedUpload1Response.id}`);
    const onClear = addRemoveHandler(MODULE_URL);

    const renderResult = await renderLayout();
    const { findByText, findByRole, router, userEvent } = renderResult;

    await userEvent.click(await findByText('Finished'));
    await waitFor(() =>
      expect(router.state.location.pathname).toEqual('/upload-queue/finished'),
    );

    await findByText(name);
    await findByText('3.00 MiB');
    await findByText(FinishedUpload1Response.hubs);

    await openMenu(name, renderResult);
    await clickMenuItem('Remove', renderResult);
    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));

    await userEvent.click(await findByRole('button', { name: 'Clear list' }));
    await findByText(/Are you sure that you want to clear/);
    await userEvent.click(await findByRole('button', { name: 'Clear uploads' }));
    await waitFor(() => expect(onClear).toHaveBeenCalledTimes(1));

    await navigateToUrl('/', router);
  });

  test('should show a message without finished uploads', async () => {
    const { findByText, router, userEvent } = await renderLayout(
      undefined,
      undefined,
      [],
    );
    await userEvent.click(await findByText('Finished'));
    await findByText('No finished uploads');
    await navigateToUrl('/', router);
  });
});
