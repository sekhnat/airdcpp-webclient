import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import FilelistRuleConstants from '@/constants/FilelistRuleConstants';
import { setInputFieldValues, setupUserEvent } from '@/tests/helpers/test-form-helpers';
import {
  clickMenuItem,
  openMenu,
  waitDropdownInitialized,
} from '@/tests/helpers/test-menu-helpers';
import {
  FilelistRuleDirectoryResponse,
  FilelistRuleListResponse,
  FilelistRuleQueuedResponse,
} from '@/tests/mocks/api/filelist-rules';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { VIEW_SCROLLABLE } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';
import { getModuleT } from '@/utils/TranslationUtils';

import FilelistRuleList from '../components/filelist-rules/FilelistRuleList';

const { pattern } = FilelistRuleQueuedResponse;

describe('Filelist rules', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLayout = async (
    rules: object[] = FilelistRuleListResponse,
    permissions = [API.AccessEnum.ADMIN],
  ) => {
    const commonData = await initCommonDataMocks(server, { permissions });

    const addHandler = (method: string, path: string, response?: object) => {
      const handler = vi.fn();
      server.addRequestHandler(
        method,
        `${FilelistRuleConstants.RULES_URL}${path}`,
        response,
        handler,
      );
      return handler;
    };

    const { id } = FilelistRuleQueuedResponse;
    const handlers = {
      onList: addHandler('GET', '', rules),
      onGet: addHandler('GET', `/${id}`, FilelistRuleQueuedResponse),
      onCreate: addHandler('POST', '', FilelistRuleQueuedResponse),
      onUpdate: addHandler('PATCH', `/${id}`, FilelistRuleQueuedResponse),
      onRemove: addHandler('DELETE', `/${id}`),
      onMove: addHandler('POST', `/${id}/move`),
    };

    const FilelistRulesTest = () => {
      const { t } = useTranslation();
      return (
        <div id="setting-scroll-context">
          <FilelistRuleList
            moduleT={getModuleT(t, [UI.Modules.SETTINGS, 'downloads', 'filelistRules'])}
          />
        </div>
      );
    };

    const routes = [{ path: '/settings/*', Component: FilelistRulesTest }];
    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: ['/settings'] },
      viewType: VIEW_SCROLLABLE,
    });

    return { ...renderData, ...handlers, userEvent: setupUserEvent() };
  };

  const openRuleMenu = async (renderResult: Awaited<ReturnType<typeof renderLayout>>) => {
    await waitDropdownInitialized(pattern, renderResult);
    await openMenu(pattern, renderResult);
  };

  const getData = (handler: ReturnType<typeof vi.fn>) => handler.mock.calls[0][0].data;

  test('should show rules', async () => {
    const { findByText, getByText, getAllByText } = await renderLayout();

    await findByText(pattern);
    getByText('≥ 100.00 MiB');
    getByText(FilelistRuleQueuedResponse.comment);
    getByText('Directory name');
    expect(getAllByText('Downloaded automatically')).toHaveLength(1);
  });

  test('should show a message without rules', async () => {
    const { findByText } = await renderLayout([]);
    await findByText('No rules');
  });

  test('should create new', async () => {
    const renderResult = await renderLayout([]);
    const { findByRole, findByLabelText, getByLabelText, onCreate, onList, userEvent } =
      renderResult;

    await userEvent.click(await findByRole('button', { name: 'Add rule' }));

    // Directories don't have a size
    const match = await findByLabelText('Match');
    await userEvent.selectOptions(match, 'Directory name');
    await waitFor(() =>
      expect(getByLabelText('Minimum file size (optional)')).toBeDisabled(),
    );
    await userEvent.selectOptions(match, 'Full path');
    await waitFor(() =>
      expect(getByLabelText('Minimum file size (optional)')).toBeEnabled(),
    );

    await setInputFieldValues(renderResult, {
      Pattern: 'example',
      'Maximum file size (optional)': '5',
      'Result directory (optional)': 'Examples',
    });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(getData(onCreate)).toMatchObject({
      pattern: 'example',
      match_type: 'full_path',
      max_size: 5 * 1024 * 1024,
      destination: 'Examples',
      enabled: true,
    });
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(2));
  });

  test('should edit existing', async () => {
    const renderResult = await renderLayout();
    const { findByRole, findByLabelText, onUpdate, onList, userEvent } = renderResult;

    await openRuleMenu(renderResult);
    await clickMenuItem('Edit', renderResult);

    const input = await findByLabelText('Pattern');
    await waitFor(() => expect(input).toHaveValue(pattern));
    expect(await findByLabelText('Minimum file size (optional)')).toHaveValue('100');

    await setInputFieldValues(renderResult, { Pattern: 'bsd iso' });
    await userEvent.click(await findByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(onUpdate)).toEqual({ pattern: 'bsd iso' });
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(2));
  });

  test('should disable, move and remove', async () => {
    const renderResult = await renderLayout();
    const { findAllByRole, findByRole, userEvent } = renderResult;
    const { onList, onMove, onRemove, onUpdate } = renderResult;

    const [enabled] = await findAllByRole('checkbox');
    await userEvent.click(enabled.parentElement!);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(getData(onUpdate)).toEqual({ enabled: false });
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(2));

    await openRuleMenu(renderResult);
    await clickMenuItem('Move down', renderResult);
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    expect(getData(onMove)).toEqual({ direction: 'down' });
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(3));

    await openRuleMenu(renderResult);
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Remove rule' }));
    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onList).toHaveBeenCalledTimes(4));
  });

  test('should be read only without the edit permission', async () => {
    const { findByText, getAllByRole, queryByRole } = await renderLayout(undefined, [
      API.AccessEnum.SETTINGS_VIEW,
    ]);

    await findByText(FilelistRuleDirectoryResponse.pattern);
    for (const input of getAllByRole('checkbox')) {
      expect(input.parentElement!).toHaveClass('disabled');
    }

    expect(queryByRole('button', { name: 'Add rule' })).toBeNull();
    expect(queryByRole('button', { name: pattern })).toBeNull();
  });
});
