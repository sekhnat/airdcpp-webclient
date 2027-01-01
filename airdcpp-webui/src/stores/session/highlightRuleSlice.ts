import { Lens, lens } from '@dhmk/zustand-lens';

import HighlightRuleConstants from '@/constants/HighlightRuleConstants';
import { compileHighlightRules } from '@/utils/HighlightRuleUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const createHighlightRuleSlice: Lens<UI.HighlightRuleSlice, UI.SessionStore> = (set) => ({
  rules: [],
  compiledRules: compileHighlightRules([]),

  setRules: (rules: API.HighlightRule[]) => {
    set({ rules, compiledRules: compileHighlightRules(rules) });
  },
});

export const initHighlightRuleStore = async (
  sessionStore: UI.SessionStore,
  { socket }: UI.SessionStoreInitData,
) => {
  await socket.addListener(
    HighlightRuleConstants.MODULE_URL,
    HighlightRuleConstants.RULES_UPDATED,
    sessionStore.highlightRules.setRules,
  );
};

export const createHighlightRuleStore = () =>
  lens<UI.HighlightRuleSlice, UI.SessionStore>((...a) => createHighlightRuleSlice(...a));
