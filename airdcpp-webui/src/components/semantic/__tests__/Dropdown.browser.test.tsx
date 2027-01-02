import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { waitFor } from '@testing-library/dom';

import 'fomantic-ui-css/components/transition';
import 'fomantic-ui-css/components/transition.min.css';

import { AnimationConstants } from '@/constants/UIConstants';

import Dropdown from '../Dropdown';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Dropdown', () => {
  afterEach(() => {
    cleanup();
    vi.mocked(AnimationConstants).dropdown = 0;
  });

  const renderDropdown = async () => {
    const renderResult = render(
      <Dropdown caption="Open">
        <div className="item" role="menuitem">
          Item
        </div>
      </Dropdown>,
    );

    const trigger = renderResult.getByRole('button', { name: 'Open' });
    await waitFor(() =>
      expect(trigger.parentElement!.querySelector('.menu')).toHaveAttribute('tabindex'),
    );

    const expectOpen = () =>
      waitFor(() => expect(renderResult.getByRole('menuitem')).toBeVisible());
    return { ...renderResult, trigger, expectOpen };
  };

  // The content of a closed menu is removed with a delay
  test.each([0, 50, 100, 150, 190, 200, 210, 250])(
    'should stay open when reopened %i ms after closing',
    async (delay) => {
      vi.mocked(AnimationConstants).dropdown = 200;
      const { trigger, expectOpen } = await renderDropdown();

      trigger.click();
      await expectOpen();
      await sleep(400);

      trigger.click();
      await sleep(delay);
      trigger.click();

      await sleep(600);
      await expectOpen();
    },
  );

  test('should reopen immediately without animations', async () => {
    const { trigger, expectOpen } = await renderDropdown();
    for (let i = 0; i < 50; i++) {
      trigger.click();
      await expectOpen();
      trigger.click();
      if (i % 2) {
        await sleep(0);
      }
      trigger.click();
      await sleep(20);
      await expectOpen();
      trigger.click();
      await sleep(20);
    }
  });
});
