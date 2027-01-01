import HighlightRuleConstants from '@/constants/HighlightRuleConstants';
import { APISocket } from '@/services/SocketService';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const fetchRules = async (sessionStore: UI.SessionStore, socket: APISocket) => {
  const rules = await socket.get<API.HighlightRule[]>(HighlightRuleConstants.MODULE_URL);
  sessionStore.highlightRules.setRules(rules);
};

// The rules are always saved together, the event updates them in the store
const saveRules = (rules: API.HighlightRule[], socket: APISocket) =>
  socket.put(HighlightRuleConstants.MODULE_URL, { rules });

export const HighlightRuleAPIActions = {
  fetchRules,
  saveRules,
};
