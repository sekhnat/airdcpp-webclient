import * as React from 'react';

import ActionButton from '@/components/ActionButton';
import { ActionMenu } from '@/components/action-menu';
import Message from '@/components/semantic/Message';
import UserCommandConstants from '@/constants/UserCommandConstants';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  createUserCommandActionMenu,
  UserCommandActionModule,
  UserCommandCreateAction,
} from '@/actions/ui/user-command';

import UserCommandDialog, { ContextCaptions, TypeCaptions } from './UserCommandDialog';

interface RowProps {
  command: API.UserCommand;
  actions: UI.ModuleActions<API.UserCommand>;
  moduleT: UI.ModuleTranslator;
}

const UserCommandRow: React.FC<RowProps> = ({ command, actions, moduleT }) => {
  const { translate } = moduleT;
  const { name, type, contexts, hub_url } = command;
  const typeCaption = translate(TypeCaptions[type]);
  return (
    <tr>
      <td className="name dropdown">
        <ActionMenu
          caption={<strong>{name || typeCaption}</strong>}
          actions={actions}
          itemData={command}
          contextElement="#setting-scroll-context"
        />
      </td>
      <td className="type">{typeCaption}</td>
      <td className="command" style={{ wordBreak: 'break-word' }}>
        {command.command}
      </td>
      <td className="contexts">
        {contexts.map((context) => translate(ContextCaptions[context])).join(', ')}
      </td>
      <td className="hub" style={{ wordBreak: 'break-word' }}>
        {hub_url}
      </td>
    </tr>
  );
};

interface UserCommandListProps {
  moduleT: UI.ModuleTranslator;
}

interface DataProps extends DataProviderDecoratorChildProps {
  commands: API.UserCommand[];
}

const UserCommandList: React.FC<UserCommandListProps & DataProps> = ({
  commands,
  moduleT,
  refetchData,
}) => {
  const { t, translate } = moduleT;
  const onUpdated = () => refetchData(['commands']);
  const actions = createUserCommandActionMenu(onUpdated);
  return (
    <div className="user-commands">
      <h3 className="ui header">{translate('Own commands')}</h3>
      <p>
        {t(
          'ownCommandsHelp',
          'The commands are shown in the context menus, together with the commands sent by the hubs',
        )}
      </p>
      <ActionButton
        action={UserCommandCreateAction}
        moduleData={UserCommandActionModule}
      />
      {!commands.length ? (
        <Message title={translate('No commands')} />
      ) : (
        <table className="ui striped table">
          <thead>
            <tr>
              <th>{translate('Name')}</th>
              <th>{translate('Type')}</th>
              <th>{translate('Command')}</th>
              <th>{translate('Menus')}</th>
              <th>{translate('Hub')}</th>
            </tr>
          </thead>
          <tbody>
            {commands.map((command) => (
              <UserCommandRow
                key={command.id}
                command={command}
                actions={actions}
                moduleT={moduleT}
              />
            ))}
          </tbody>
        </table>
      )}
      <UserCommandDialog moduleT={moduleT} onSaved={onUpdated} />
    </div>
  );
};

export default DataProviderDecorator<UserCommandListProps, DataProps>(UserCommandList, {
  urls: {
    commands: UserCommandConstants.COMMANDS_URL,
  },
});
