import * as React from 'react';
import { useTranslation } from 'react-i18next';

import ActionButton from '@/components/ActionButton';
import { ActionMenu } from '@/components/action-menu';
import Checkbox from '@/components/semantic/Checkbox';
import Icon from '@/components/semantic/Icon';
import Message from '@/components/semantic/Message';
import FilelistRuleConstants from '@/constants/FilelistRuleConstants';
import IconConstants from '@/constants/IconConstants';
import { useSession } from '@/context/AppStoreContext';
import { useFormatter } from '@/context/FormatterContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  createFilelistRuleActionMenu,
  FilelistRuleActionModule,
  FilelistRuleCreateAction,
} from '@/actions/ui/filelist-rule';

import FilelistRuleDialog, { MatchTypeCaptions } from './FilelistRuleDialog';

interface RowProps {
  rule: API.FilelistRule;
  actions: UI.ModuleActions<API.FilelistRule>;
  editAccess: boolean;
  onChangeEnabled: (rule: API.FilelistRule, enabled: boolean) => void;
  moduleT: UI.ModuleTranslator;
}

const FilelistRuleRow: React.FC<RowProps> = ({
  rule,
  actions,
  editAccess,
  onChangeEnabled,
  moduleT,
}) => {
  const { formatSize } = useFormatter();
  const { translate } = moduleT;
  const { pattern, match_type, min_size, max_size, destination, comment } = rule;
  const caption = <strong>{pattern}</strong>;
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
            actions={actions}
            itemData={rule}
            contextElement="#setting-scroll-context"
          />
        ) : (
          caption
        )}
        {!!comment && <div>{comment}</div>}
      </td>
      <td className="match-type">{translate(MatchTypeCaptions[match_type])}</td>
      <td className="size">
        {!!min_size && <div>{`≥ ${formatSize(min_size)}`}</div>}
        {!!max_size && <div>{`≤ ${formatSize(max_size)}`}</div>}
      </td>
      <td className="destination" style={{ wordBreak: 'break-word' }}>
        {destination}
        {rule.auto_queue && (
          <div>
            <Icon icon={IconConstants.DOWNLOAD} />
            {translate('Downloaded automatically')}
          </div>
        )}
      </td>
    </tr>
  );
};

interface FilelistRuleListProps {
  moduleT: UI.ModuleTranslator;
}

interface DataProps extends DataProviderDecoratorChildProps {
  rules: API.FilelistRule[];
}

const FilelistRuleList: React.FC<FilelistRuleListProps & DataProps> = ({
  rules,
  moduleT,
  refetchData,
  socket,
}) => {
  const { t: plainT } = useTranslation();
  const session = useSession();
  const { t, translate } = moduleT;

  const onUpdated = () => refetchData(['rules']);
  const onChangeEnabled = (rule: API.FilelistRule, enabled: boolean) => {
    runBackgroundSocketAction(
      () => socket.patch(`${FilelistRuleConstants.RULES_URL}/${rule.id}`, { enabled }),
      plainT,
    ).then(onUpdated);
  };

  const actions = createFilelistRuleActionMenu(onUpdated);
  return (
    <div className="filelist-rules">
      <h3 className="ui header">{translate('Rules')}</h3>
      <p>
        {t(
          'rulesHelp',
          // eslint-disable-next-line max-len
          'The rules (also known as ADL search) are used for finding content from the filelists of other users when the lists are opened. The results are shown in separate directories in the list.',
        )}
      </p>
      <ActionButton
        action={FilelistRuleCreateAction}
        moduleData={FilelistRuleActionModule}
      />
      {!rules.length ? (
        <Message title={translate('No rules')} />
      ) : (
        <table className="ui striped table">
          <thead>
            <tr>
              <th>{translate('Enabled')}</th>
              <th>{translate('Pattern')}</th>
              <th>{translate('Match')}</th>
              <th>{translate('Size')}</th>
              <th>{translate('Result directory')}</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <FilelistRuleRow
                key={rule.id}
                rule={rule}
                actions={actions}
                editAccess={hasAccess(session, API.AccessEnum.SETTINGS_EDIT)}
                onChangeEnabled={onChangeEnabled}
                moduleT={moduleT}
              />
            ))}
          </tbody>
        </table>
      )}
      <FilelistRuleDialog moduleT={moduleT} onSaved={onUpdated} />
    </div>
  );
};

export default DataProviderDecorator<FilelistRuleListProps, DataProps>(FilelistRuleList, {
  urls: {
    rules: FilelistRuleConstants.RULES_URL,
  },
});
