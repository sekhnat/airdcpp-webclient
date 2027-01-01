import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  AutoSearchCreateGroupAction,
  AutoSearchGroupActionMenu,
  AutoSearchGroupActionModule,
} from '@/actions/ui/auto-search';
import ActionButton from '@/components/ActionButton';
import { ActionMenu } from '@/components/action-menu';
import RouteModal from '@/components/semantic/RouteModal';
import IconConstants from '@/constants/IconConstants';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';

interface AutoSearchGroupsDialogProps {
  moduleT: UI.ModuleTranslator;
  groups: API.AutoSearchGroup[];
}

type Props = AutoSearchGroupsDialogProps & ModalRouteDecoratorChildProps;

const AutoSearchGroupsDialog: React.FC<Props> = ({ moduleT, groups }) => (
  <RouteModal
    className="auto-search-groups"
    title={moduleT.translate('Auto search groups')}
    closable={true}
    icon={IconConstants.FOLDER}
  >
    {!!groups.length && (
      <div className="ui relaxed list">
        {groups.map((name) => (
          <div key={name} className="item">
            <ActionMenu
              caption={name}
              actions={AutoSearchGroupActionMenu}
              itemData={{ id: name }}
            />
          </div>
        ))}
      </div>
    )}
    <ActionButton
      action={AutoSearchCreateGroupAction}
      moduleData={AutoSearchGroupActionModule}
    />
  </RouteModal>
);

export default ModalRouteDecorator<AutoSearchGroupsDialogProps>(
  AutoSearchGroupsDialog,
  'groups',
);
