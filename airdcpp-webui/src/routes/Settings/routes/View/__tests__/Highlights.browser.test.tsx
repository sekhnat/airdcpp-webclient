import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import HighlightRuleConstants from '@/constants/HighlightRuleConstants';
import {
  setInputFieldValues,
  setupUserEvent,
  toggleCheckboxValue,
} from '@/tests/helpers/test-form-helpers';
import {
  clickMenuItem,
  openMenu,
  waitDropdownInitialized,
} from '@/tests/helpers/test-menu-helpers';
import {
  HighlightRuleChatResponse,
  HighlightRuleListResponse,
  HighlightRuleUserResponse,
} from '@/tests/mocks/api/highlight-rules';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { VIEW_SCROLLABLE } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';
import { getModuleT } from '@/utils/TranslationUtils';

import HighlightRuleList from '../components/highlight-rules/HighlightRuleList';

const { pattern } = HighlightRuleChatResponse;

describe('Highlights', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLayout = async (
    rules: API.HighlightRule[] = HighlightRuleListResponse,
    permissions = [API.AccessEnum.ADMIN],
    path = '',
  ) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const { highlightRules } = commonData.sessionStore.getState();
    highlightRules.setRules(rules);

    const onSave = vi.fn();
    server.addRequestHandler('PUT', HighlightRuleConstants.MODULE_URL, [], onSave);

    const HighlightsTest = () => {
      const { t } = useTranslation();
      return (
        <div id="setting-scroll-context">
          <HighlightRuleList
            moduleT={getModuleT(t, [UI.Modules.SETTINGS, 'view', 'highlights'])}
          />
        </div>
      );
    };

    const routes = [{ path: '/settings/*', Component: HighlightsTest }];
    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: [`/settings${path}`] },
      viewType: VIEW_SCROLLABLE,
    });

    return { ...commonData, ...renderData, onSave, userEvent: setupUserEvent() };
  };

  type RenderResult = Awaited<ReturnType<typeof renderLayout>>;

  const openRuleMenu = async (renderResult: RenderResult) => {
    await waitDropdownInitialized(pattern, renderResult);
    await openMenu(pattern, renderResult);
  };

  // The dialog returns to the page after it has been closed
  const waitClosed = ({ router }: RenderResult) =>
    waitFor(() => expect(router.state.location.pathname).toEqual('/settings'));

  const getSavedRules = async ({ onSave }: RenderResult, count = 1) => {
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(count));
    return onSave.mock.calls[count - 1][0].data.rules;
  };

  test('should show rules and updates', async () => {
    const { findByText, mockStoreListeners } = await renderLayout([]);
    await findByText('No rules');

    mockStoreListeners.highlightRules.fire(HighlightRuleListResponse);
    expect(await findByText(pattern)).toHaveStyle({
      color: 'rgb(255, 0, 0)',
      fontWeight: '700',
    });
    await findByText('User lists (IP address)');
  });

  test('should create new', async () => {
    const renderResult = await renderLayout();
    const { findByRole, findByLabelText, findByTestId, userEvent } = renderResult;

    await userEvent.click(await findByRole('button', { name: 'Add rule' }));
    await findByLabelText('Pattern');

    await setInputFieldValues(renderResult, {
      Pattern: 'new',
      'Text for testing the rule': 'Something new or renewed',
    });
    await toggleCheckboxValue('Match whole words only', renderResult);
    await toggleCheckboxValue('Italic', renderResult);

    const preview = await findByTestId('highlight-preview');
    await waitFor(() => {
      const parts = preview.querySelectorAll<HTMLElement>('.highlight-rule');
      expect(parts).toHaveLength(1);
      expect(parts[0].textContent).toEqual('new');
      expect(parts[0].style.fontStyle).toEqual('italic');
    });

    await userEvent.click(await findByRole('button', { name: 'Save' }));
    expect(await getSavedRules(renderResult)).toEqual([
      ...HighlightRuleListResponse,
      {
        ...HighlightRuleChatResponse,
        pattern: 'new',
        whole_word: true,
        italic: true,
        bold: false,
        color: '#db2828',
      },
    ]);
    await waitClosed(renderResult);
  });

  test('should refuse invalid expressions', async () => {
    const renderResult = await renderLayout([]);
    const { findAllByText, findByRole, findByLabelText, onSave, userEvent } =
      renderResult;

    await userEvent.click(await findByRole('button', { name: 'Add rule' }));
    await findByLabelText('Pattern');
    await setInputFieldValues(renderResult, { Pattern: '(invalid' });
    await toggleCheckboxValue('Regular expression', renderResult);
    expect(await findAllByText(/Unterminated group/)).toHaveLength(1);

    await userEvent.click(await findByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect(await findAllByText(/Unterminated group/)).toHaveLength(2),
    );
    expect(onSave).not.toHaveBeenCalled();

    // The dialog would be left open for the other tests
    await userEvent.click(await findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(renderResult.queryByRole('dialog')).toBeNull());
    await waitClosed(renderResult);
  });

  test('should edit existing', async () => {
    const renderResult = await renderLayout();
    const { findAllByRole, findByRole, findByLabelText, userEvent } = renderResult;

    await openRuleMenu(renderResult);
    await clickMenuItem('Edit', renderResult);

    expect(await findByLabelText('Pattern')).toHaveValue(pattern);
    expect(await findByLabelText('Match in user lists')).toBeDisabled();

    // Clear the text color
    const [resetColor, resetBackground] = await findAllByRole('button', {
      name: 'Use default',
    });
    expect(resetBackground).toBeDisabled();
    await userEvent.click(resetColor);
    await waitFor(() => expect(resetColor).toBeDisabled());

    await userEvent.click(await findByRole('button', { name: 'Save' }));
    expect(await getSavedRules(renderResult)).toEqual([
      { ...HighlightRuleChatResponse, color: null },
      HighlightRuleUserResponse,
    ]);
    await waitClosed(renderResult);
  });

  test('should wait for the rules when opening the dialog directly', async () => {
    const renderResult = await renderLayout([], undefined, '/rules/1');
    const { findByLabelText, findByRole, findByText, mockStoreListeners, userEvent } =
      renderResult;

    await findByText('No rules');
    expect(renderResult.queryByRole('dialog')).toBeNull();

    mockStoreListeners.highlightRules.fire(HighlightRuleListResponse);
    expect(await findByLabelText('Pattern')).toHaveValue(pattern);

    await userEvent.click(await findByRole('button', { name: 'Cancel' }));
    await waitClosed(renderResult);
  });

  test('should disable, move and remove', async () => {
    const renderResult = await renderLayout();
    const { findAllByRole, findByRole, userEvent } = renderResult;

    const [enabled] = await findAllByRole('checkbox');
    await userEvent.click(enabled.parentElement!);
    expect(await getSavedRules(renderResult)).toEqual([
      { ...HighlightRuleChatResponse, enabled: false },
      HighlightRuleUserResponse,
    ]);

    await openRuleMenu(renderResult);
    await clickMenuItem('Move down', renderResult);
    expect(await getSavedRules(renderResult, 2)).toEqual([
      HighlightRuleUserResponse,
      HighlightRuleChatResponse,
    ]);

    await openRuleMenu(renderResult);
    await clickMenuItem('Remove', renderResult);
    await userEvent.click(await findByRole('button', { name: 'Remove rule' }));
    expect(await getSavedRules(renderResult, 3)).toEqual([HighlightRuleUserResponse]);
  });

  test('should be read only without the edit permission', async () => {
    const { findByText, getAllByRole, queryByRole } = await renderLayout(undefined, [
      API.AccessEnum.SETTINGS_VIEW,
    ]);

    await findByText(pattern);
    for (const input of getAllByRole('checkbox')) {
      expect(input.parentElement!).toHaveClass('disabled');
    }

    expect(queryByRole('button', { name: 'Add rule' })).toBeNull();
    expect(queryByRole('button', { name: pattern })).toBeNull();
  });
});
