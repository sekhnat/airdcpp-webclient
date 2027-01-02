import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  editHighlightRule,
  HighlightRuleActionMenu,
  HighlightRuleActionModule,
  HighlightRuleCreateAction,
  HighlightRuleImportAction,
} from '@/actions/ui/highlight-rule';
import ActionButton from '@/components/ActionButton';
import { ActionMenu } from '@/components/action-menu';
import Checkbox from '@/components/semantic/Checkbox';
import Message from '@/components/semantic/Message';
import { HighlightRuleText } from '@/components/text/HighlightRuleText';
import { useSession } from '@/context/AppStoreContext';
import {
  useSessionStoreApi,
  useSessionStoreProperty,
} from '@/context/SessionStoreContext';
import { useSocket } from '@/context/SocketContext';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import HighlightImportDialog from './HighlightImportDialog';
import HighlightRuleDialog, {
  ContextCaptions,
  UserPropertyCaptions,
} from './HighlightRuleDialog';

interface RowProps {
  id: number;
  rule: API.HighlightRule;
  editAccess: boolean;
  onChangeEnabled: (rule: API.HighlightRule, enabled: boolean) => void;
  moduleT: UI.ModuleTranslator;
}

const HighlightRuleRow: React.FC<RowProps> = ({
  id,
  rule,
  editAccess,
  onChangeEnabled,
  moduleT,
}) => {
  const { translate } = moduleT;
  const { pattern, contexts, user_property } = rule;

  const options = [
    rule.regex && 'Regular expression',
    rule.case_sensitive && 'Case sensitive',
    rule.whole_word && 'Whole words',
    rule.whole_line && 'Whole message',
  ].filter(Boolean) as string[];

  const formatContext = (context: API.HighlightRuleContextEnum) => {
    const caption = translate(ContextCaptions[context]);
    return context === API.HighlightRuleContextEnum.USER
      ? `${caption} (${translate(UserPropertyCaptions[user_property])})`
      : caption;
  };

  const caption = <HighlightRuleText rule={rule}>{pattern}</HighlightRuleText>;
  return (
    <tr>
      <td className="enabled collapsing">
        <Checkbox
          type="toggle"
          checked={rule.enabled}
          disabled={!editAccess}
          onChange={(enabled) => onChangeEnabled(rule, enabled)}
        />
      </td>
      <td className="pattern dropdown" style={{ wordBreak: 'break-word' }}>
        {editAccess ? (
          <ActionMenu
            caption={caption}
            actions={HighlightRuleActionMenu}
            itemData={{ id, rule }}
            contextElement="#setting-scroll-context"
          />
        ) : (
          caption
        )}
      </td>
      <td className="contexts">{contexts.map(formatContext).join(', ')}</td>
      <td className="options">{options.map((text) => translate(text)).join(', ')}</td>
    </tr>
  );
};

interface HighlightRuleListProps {
  moduleT: UI.ModuleTranslator;
}

const HighlightRuleList: React.FC<HighlightRuleListProps> = ({ moduleT }) => {
  const { t: plainT } = useTranslation();
  const session = useSession();
  const socket = useSocket();
  const sessionStoreApi = useSessionStoreApi();
  const rules = useSessionStoreProperty(({ highlightRules }) => highlightRules.rules);
  const { t, translate } = moduleT;

  const onChangeEnabled = (rule: API.HighlightRule, enabled: boolean) => {
    runBackgroundSocketAction(
      () =>
        editHighlightRule(
          rule,
          (newRules, index) => {
            newRules[index] = { ...rule, enabled };
          },
          sessionStoreApi.getState(),
          socket,
        ),
      plainT,
    );
  };

  return (
    <div className="highlight-rules">
      <p>
        {t(
          'highlightsHelp',
          // eslint-disable-next-line max-len
          'The rules are used for changing the color and style of matching text in chat messages and tables. If there are several matching rules, the first one is used. The rules are shared by all users of this client.',
        )}
      </p>
      <ActionButton
        action={HighlightRuleCreateAction}
        moduleData={HighlightRuleActionModule}
      />
      <ActionButton
        action={HighlightRuleImportAction}
        moduleData={HighlightRuleActionModule}
      />
      {!rules.length ? (
        <Message title={translate('No rules')} />
      ) : (
        <table className="ui striped table">
          <thead>
            <tr>
              <th>{translate('Enabled')}</th>
              <th>{translate('Pattern')}</th>
              <th>{translate('Used in')}</th>
              <th>{translate('Options')}</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule, index) => (
              <HighlightRuleRow
                // eslint-disable-next-line @eslint-react/no-array-index-key
                key={`${index}-${rule.pattern}`}
                id={index + 1}
                rule={rule}
                editAccess={hasAccess(session, API.AccessEnum.SETTINGS_EDIT)}
                onChangeEnabled={onChangeEnabled}
                moduleT={moduleT}
              />
            ))}
          </tbody>
        </table>
      )}
      <HighlightRuleDialog moduleT={moduleT} />
      <HighlightImportDialog moduleT={moduleT} />
    </div>
  );
};

export default HighlightRuleList;
