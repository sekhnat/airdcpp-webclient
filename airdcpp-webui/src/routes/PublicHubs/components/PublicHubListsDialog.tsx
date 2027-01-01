import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  PublicHubListActionMenu,
  PublicHubListActionModule,
  PublicHubListAddAction,
  PublicHubListResetAction,
} from '@/actions/ui/public-hub';
import ActionButton from '@/components/ActionButton';
import { ActionMenu } from '@/components/action-menu';
import RouteModal from '@/components/semantic/RouteModal';
import IconConstants from '@/constants/IconConstants';
import ModalRouteDecorator from '@/decorators/ModalRouteDecorator';

interface PublicHubListsDialogProps {
  lists: API.PublicHubList[];
  moduleT: UI.ModuleTranslator;
}

const PublicHubListsDialog: React.FC<PublicHubListsDialogProps> = ({
  lists,
  moduleT,
}) => (
  <RouteModal
    className="public-hub-lists"
    title={moduleT.translate('Hub lists')}
    closable={true}
    icon={IconConstants.HUB}
  >
    <div className="ui relaxed list">
      {lists.map((list) => (
        <div key={list.id} className="item">
          <ActionMenu
            caption={list.url}
            actions={PublicHubListActionMenu}
            itemData={list}
          />
        </div>
      ))}
    </div>
    <ActionButton
      action={PublicHubListAddAction}
      moduleData={PublicHubListActionModule}
    />
    <ActionButton
      action={PublicHubListResetAction}
      moduleData={PublicHubListActionModule}
    />
  </RouteModal>
);

export default ModalRouteDecorator<PublicHubListsDialogProps>(
  PublicHubListsDialog,
  'lists',
);
