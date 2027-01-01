import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { act } from '@testing-library/react';

import * as API from '@/types/api';

import { HighlightRuleChatResponse } from '@/tests/mocks/api/highlight-rules';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import { HighlightedText } from '../HighlightedText';

// The positions of the highlights are in UTF-8
const TEXT = 'Ääkköset 😀 before https://example.com/ after example';
const URL = 'https://example.com/';
const urlStart = new TextEncoder().encode(TEXT.substring(0, TEXT.indexOf(URL))).length;

const Highlights = [
  {
    id: 1,
    type: API.MessageHighlightTypeEnum.LINK_URL,
    text: URL,
    tag: 'url',
    dupe: null,
    content_type: null,
    position: { start: urlStart, end: urlStart + URL.length },
  },
] as unknown as API.MessageHighlight[];

describe('HighlightedText', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderText = async (applyRules: boolean, highlights = Highlights) => {
    const commonData = await initCommonDataMocks(server);
    const routes = [
      {
        index: true,
        Component: () => (
          <div data-testid="text">
            <HighlightedText
              text={TEXT}
              highlights={highlights}
              applyRules={applyRules}
              user={undefined}
              menuProps={{} as any}
            />
          </div>
        ),
      },
    ];

    const { findByTestId } = renderDataRoutes(routes, commonData, {});
    const node = await findByTestId('text');

    const setRules = (...rules: Partial<API.HighlightRule>[]) =>
      act(() =>
        commonData.sessionStore
          .getState()
          .highlightRules.setRules(
            rules.map((rule) => ({ ...HighlightRuleChatResponse, ...rule })),
          ),
      );

    const getParts = () =>
      Array.from(node.querySelectorAll('.highlight-rule')).map(
        ({ textContent }) => textContent,
      );

    return { node, setRules, getParts };
  };

  test('should apply rules to text and links', async () => {
    const { node, setRules, getParts } = await renderText(true);
    expect(node.textContent).toEqual(TEXT);
    expect(getParts()).toEqual([]);

    // Existing messages should be updated
    setRules({ pattern: 'example' }, { pattern: 'köset 😀 be' });
    expect(node.textContent).toEqual(TEXT);
    expect(getParts()).toEqual(['köset 😀 be', URL, 'example']);

    const link = node.querySelector('a')!;
    expect(link.href).toEqual(URL);
    expect(link).toHaveStyle({ color: 'rgb(255, 0, 0)' });

    setRules();
    expect(getParts()).toEqual([]);
    expect(node.textContent).toEqual(TEXT);
  });

  test('should override dupe colors', async () => {
    const release = {
      ...Highlights[0],
      type: API.MessageHighlightTypeEnum.LINK_TEXT,
      dupe: { id: API.DupeEnum.SHARE_FULL, paths: [] },
    };
    const { node, setRules } = await renderText(true, [release]);

    const caption = node.querySelector('.dupe .caption')!;
    expect(caption).toHaveStyle({ color: 'rgb(255, 0, 255)' });
    setRules({ pattern: 'example' });
    expect(node.querySelector('.dupe .caption')).toHaveStyle({ color: 'rgb(255, 0, 0)' });
  });

  test('should apply rules to whole messages', async () => {
    const { node, setRules, getParts } = await renderText(true);
    setRules({ pattern: 'before', whole_line: true });
    expect(getParts()).toEqual([TEXT]);
    expect(node.querySelector('a')!.href).toEqual(URL);
  });

  test('should apply rules without highlights', async () => {
    const { node, setRules, getParts } = await renderText(true, []);
    setRules({ pattern: 'example' });
    expect(getParts()).toEqual(['example', 'example']);
    expect(node.textContent).toEqual(TEXT);
  });

  test('should not apply rules to other texts', async () => {
    const { setRules, getParts } = await renderText(false);
    setRules({ pattern: 'example' });
    expect(getParts()).toEqual([]);
  });
});
