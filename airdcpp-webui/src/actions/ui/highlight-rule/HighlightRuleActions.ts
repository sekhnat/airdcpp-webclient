import { isEqual } from 'lodash';

import { HighlightRuleAPIActions } from '@/actions/store/HighlightRuleActions';
import IconConstants from '@/constants/IconConstants';
import { APISocket } from '@/services/SocketService';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

// The rules don't have IDs in the API
export interface HighlightRuleItem {
  // Position in the list, starting from 1 (the menus don't support 0)
  id: number;
  rule: API.HighlightRule;
}

type RuleEditor = (rules: API.HighlightRule[], index: number) => void;

// Edits the current rules, which may have been changed by other users
export const editHighlightRule = async (
  rule: API.HighlightRule,
  editor: RuleEditor,
  sessionStore: UI.SessionStore,
  socket: APISocket,
) => {
  const rules = [...sessionStore.highlightRules.rules];
  const index = rules.findIndex((curRule) => isEqual(curRule, rule));
  if (index === -1) {
    throw new Error('The rule has been changed or removed by another user');
  }

  editor(rules, index);
  await HighlightRuleAPIActions.saveRules(rules, socket);
};

type Handler = UI.ActionHandler<HighlightRuleItem>;

const createEditHandler =
  (editor: RuleEditor): Handler =>
  ({ itemData: { rule }, sessionStore, socket }) =>
    editHighlightRule(rule, editor, sessionStore, socket);

const createMoveHandler = (offset: number) =>
  createEditHandler((rules, index) => {
    const newIndex = index + offset;
    if (newIndex >= 0 && newIndex < rules.length) {
      rules.splice(newIndex, 0, ...rules.splice(index, 1));
    }
  });

const handleCreate: UI.ActionHandler<void> = ({ navigate }) => {
  navigate('rules');
};

const handleImport: UI.ActionHandler<void> = ({ navigate }) => {
  navigate('import');
};

const handleEdit: Handler = ({ itemData, navigate }) => {
  navigate(`rules/${itemData.id}`);
};

export const HighlightRuleActionModule = {
  moduleId: [UI.Modules.SETTINGS, 'view', 'highlights'],
};

export const HighlightRuleCreateAction = {
  id: 'create',
  displayName: 'Add rule',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.CREATE,
  handler: handleCreate,
};

export const HighlightRuleImportAction = {
  id: 'import',
  displayName: 'Import rules',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.DOWNLOAD,
  handler: handleImport,
};

const HighlightRuleActions: UI.ActionListType<HighlightRuleItem> = {
  edit: {
    id: 'edit',
    displayName: 'Edit',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: IconConstants.EDIT,
    handler: handleEdit,
  },
  moveUp: {
    id: 'moveUp',
    displayName: 'Move up',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: 'arrow up',
    handler: createMoveHandler(-1),
  },
  moveDown: {
    id: 'moveDown',
    displayName: 'Move down',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: 'arrow down',
    handler: createMoveHandler(1),
  },
  remove: {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: IconConstants.REMOVE,
    confirmation: {
      content: 'Are you sure that you want to remove the rule {{item.rule.pattern}}?',
      approveCaption: 'Remove rule',
      rejectCaption: `Don't remove`,
    },
    handler: createEditHandler((rules, index) => {
      rules.splice(index, 1);
    }),
  },
};

export const HighlightRuleActionMenu = {
  moduleData: HighlightRuleActionModule,
  actions: HighlightRuleActions,
};
