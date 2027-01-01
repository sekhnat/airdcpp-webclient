import * as React from 'react';

import { Column } from 'fixed-data-table-2';
import { useTranslation } from 'react-i18next';

import AutoSearchStore from '@/stores/views/AutoSearchStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  AutoSearchActionModule,
  AutoSearchCreateAction,
  AutoSearchManageGroupsAction,
  createAutoSearchActionMenu,
} from '@/actions/ui/auto-search';
import { ActionMenu } from '@/components/action-menu';
import Icon from '@/components/semantic/Icon';
import Message from '@/components/semantic/Message';
import { ActionMenuCell, CheckboxCell, DurationCell } from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import AutoSearchConstants from '@/constants/AutoSearchConstants';
import IconConstants from '@/constants/IconConstants';
import { useSession } from '@/context/AppStoreContext';
import { useSocket } from '@/context/SocketContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import { updateAutoSearch } from '@/services/api/AutoSearchApi';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';
import { getModuleT, translate } from '@/utils/TranslationUtils';

import AutoSearchDialog from './AutoSearchDialog';
import { ActionCaptions } from './AutoSearchFields';
import AutoSearchGroupFilter from './AutoSearchGroupFilter';
import AutoSearchGroupsDialog from './AutoSearchGroupsDialog';
import NextSearch from './NextSearch';

import '../style.css';

const StatusIcons: Record<API.AutoSearchStatusEnum, string> = {
  [API.AutoSearchStatusEnum.DISABLED]: 'grey ban',
  [API.AutoSearchStatusEnum.EXPIRED]: 'grey calendar times outline',
  [API.AutoSearchStatusEnum.MANUAL]: 'blue search',
  [API.AutoSearchStatusEnum.SEARCHING]: 'green search',
  [API.AutoSearchStatusEnum.COLLECTING]: 'green sync',
  [API.AutoSearchStatusEnum.WAITING]: 'yellow clock outline',
  [API.AutoSearchStatusEnum.POST_SEARCH]: 'yellow search plus',
  [API.AutoSearchStatusEnum.QUEUED]: 'green check circle',
  [API.AutoSearchStatusEnum.FILES_MISSING]: IconConstants.ERROR,
  [API.AutoSearchStatusEnum.SHARING_FAILED]: IconConstants.ERROR,
};

const StatusCell: React.FC<
  RowWrapperCellChildProps<API.AutoSearch['status'], API.AutoSearch>
> = ({ cellData }) => (
  <span className="plain cell">
    <Icon icon={StatusIcons[cellData!.id]} />
    {cellData!.str}
  </span>
);

const ActionCell: React.FC<
  RowWrapperCellChildProps<API.AutoSearchActionEnum, API.AutoSearch>
> = ({ cellData, t }) => (
  <span className="plain cell">
    {translate(ActionCaptions[cellData!], t!, UI.Modules.AUTO_SEARCH)}
  </span>
);

const ExpirationCell: React.FC<RowWrapperCellChildProps<number, API.AutoSearch>> = ({
  cellData,
  width,
  t,
}) =>
  !cellData ? (
    <span className="plain cell">{translate('Never', t!, UI.Modules.AUTO_SEARCH)}</span>
  ) : (
    <DurationCell cellData={cellData} width={width} />
  );

const LastSearchCell: React.FC<RowWrapperCellChildProps<number, API.AutoSearch>> = ({
  cellData,
  width,
}) => (!cellData ? null : <DurationCell cellData={cellData} width={width} />);

const ErrorCell: React.FC<RowWrapperCellChildProps<string, API.AutoSearch>> = ({
  cellData,
}) => <span className="plain cell last-error">{cellData}</span>;

const FooterMenu = {
  moduleData: AutoSearchActionModule,
  actions: {
    create: AutoSearchCreateAction,
    manageGroups: AutoSearchManageGroupsAction,
  },
};

interface DataProps extends DataProviderDecoratorChildProps {
  groups: API.AutoSearchGroup[];
}

const AutoSearch: React.FC<DataProps> = ({ groups }) => {
  const { t } = useTranslation();
  const socket = useSocket();
  const session = useSession();

  const moduleT = React.useMemo(() => getModuleT(t, UI.Modules.AUTO_SEARCH), [t]);
  const actions = React.useMemo(() => createAutoSearchActionMenu(groups), [groups]);

  const editAccess = hasAccess(session, API.AccessEnum.AUTO_SEARCH_EDIT);

  const onChangeEnabled = (enabled: boolean, rowData: API.AutoSearch) => {
    runBackgroundSocketAction(() => updateAutoSearch(rowData, { enabled }, socket), t);
  };

  const emptyRowsNodeGetter = () => (
    <Message
      title={moduleT.translate('No auto searches')}
      description={moduleT.translate(
        'Items that are added here are searched for regularly and downloaded when they are found',
      )}
      icon={IconConstants.AUTO_SEARCH}
    />
  );

  return (
    <>
      <VirtualTable
        store={AutoSearchStore}
        moduleId={UI.Modules.AUTO_SEARCH}
        customFilter={AutoSearchGroupFilter}
        emptyRowsNodeGetter={emptyRowsNodeGetter}
        footerData={
          <>
            {editAccess && (
              <ActionMenu
                className="top left pointing"
                caption={moduleT.translate('Actions...')}
                actions={FooterMenu}
                header={moduleT.translate('Auto search actions')}
                triggerIcon="chevron up"
                button={true}
              />
            )}
            <NextSearch moduleT={moduleT} />
          </>
        }
      >
        <Column
          name="Name"
          width={200}
          flexGrow={8}
          columnKey="display_name"
          cell={<ActionMenuCell actions={actions} />}
        />
        <Column
          name="Enabled"
          width={75}
          columnKey="enabled"
          cell={
            <CheckboxCell
              onChange={onChangeEnabled}
              type="toggle"
              disabled={!editAccess}
            />
          }
        />
        <Column
          name="Status"
          width={140}
          flexGrow={2}
          columnKey="status"
          cell={<StatusCell />}
        />
        <Column
          name="Type"
          width={80}
          flexGrow={1}
          columnKey="file_type"
          hideWidth={1000}
        />
        <Column
          name="Last search"
          width={100}
          flexGrow={1}
          columnKey="last_search"
          cell={<LastSearchCell />}
          hideWidth={700}
        />
        <Column
          name="Bundles"
          width={120}
          flexGrow={3}
          columnKey="bundles"
          hideWidth={800}
        />
        <Column
          name="Action"
          width={100}
          flexGrow={1}
          columnKey="action"
          cell={<ActionCell />}
          hideWidth={1100}
        />
        <Column
          name="Expires"
          width={90}
          flexGrow={1}
          columnKey="expire_time"
          cell={<ExpirationCell />}
          hideWidth={800}
        />
        <Column
          name="Target directory"
          width={120}
          flexGrow={3}
          columnKey="target"
          hideWidth={1300}
        />
        <Column name="Group" width={90} flexGrow={1} columnKey="group" hideWidth={1000} />
        <Column
          name="Last error"
          width={120}
          flexGrow={3}
          columnKey="last_error"
          cell={<ErrorCell />}
          hideWidth={1000}
        />
      </VirtualTable>
      <AutoSearchDialog moduleT={moduleT} groups={groups} />
      <AutoSearchGroupsDialog moduleT={moduleT} groups={groups} />
    </>
  );
};

export default DataProviderDecorator<object, DataProps>(AutoSearch, {
  urls: {
    groups: AutoSearchConstants.GROUPS_URL,
  },
  onSocketConnected: (addSocketListener, { assignData }) => {
    addSocketListener<API.AutoSearchGroup[]>(
      AutoSearchConstants.MODULE_URL,
      AutoSearchConstants.GROUPS_UPDATED,
      (groups) => assignData({ groups }),
    );
  },
});
