import * as React from 'react';

import { Column } from 'fixed-data-table-2';
import { useTranslation } from 'react-i18next';

import RssFeedStore from '@/stores/views/RssFeedStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  RssFeedActionMenu,
  RssFeedActionModule,
  RssFeedCreateAction,
} from '@/actions/ui/rss';
import ActionButton from '@/components/ActionButton';
import Message from '@/components/semantic/Message';
import { ActionMenuCell, CheckboxCell, DurationCell } from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import IconConstants from '@/constants/IconConstants';
import { useSession } from '@/context/AppStoreContext';
import { useSocket } from '@/context/SocketContext';
import { updateRssFeed } from '@/services/api/RssApi';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';

import RssFeedDialog from './RssFeedDialog';
import RssFiltersDialog from './RssFiltersDialog';

const LastUpdateCell: React.FC<RowWrapperCellChildProps<number, API.RssFeed>> = ({
  cellData,
  width,
}) => (!cellData ? null : <DurationCell cellData={cellData} width={width} />);

const ErrorCell: React.FC<RowWrapperCellChildProps<string, API.RssFeed>> = ({
  cellData,
}) => (
  <span className="plain cell" style={{ color: '#db2828' }}>
    {cellData}
  </span>
);

const FilterCell: React.FC<RowWrapperCellChildProps<API.RssFilter[], API.RssFeed>> = ({
  cellData,
}) => <span className="plain cell">{cellData!.length || null}</span>;

interface RssFeedsProps {
  moduleT: UI.ModuleTranslator;
}

const RssFeeds: React.FC<RssFeedsProps> = ({ moduleT }) => {
  const { t } = useTranslation();
  const socket = useSocket();
  const session = useSession();

  const { translate } = moduleT;
  const editAccess = hasAccess(session, API.AccessEnum.RSS_EDIT);

  const onChangeEnabled = (enabled: boolean, rowData: API.RssFeed) => {
    runBackgroundSocketAction(() => updateRssFeed(rowData, { enabled }, socket), t);
  };

  const emptyRowsNodeGetter = () => (
    <Message
      title={translate('No feeds')}
      description={translate(
        'New entries of the feeds can be downloaded automatically with filters',
      )}
      icon={IconConstants.RSS}
    />
  );

  return (
    <>
      <VirtualTable
        store={RssFeedStore}
        moduleId={UI.Modules.RSS}
        emptyRowsNodeGetter={emptyRowsNodeGetter}
        footerData={
          <ActionButton action={RssFeedCreateAction} moduleData={RssFeedActionModule} />
        }
      >
        <Column
          name="Name"
          width={130}
          flexGrow={3}
          columnKey="name"
          cell={<ActionMenuCell actions={RssFeedActionMenu} />}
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
        <Column name="Address" width={180} flexGrow={5} columnKey="url" hideWidth={800} />
        <Column
          name="Last update"
          width={110}
          flexGrow={1}
          columnKey="last_update"
          cell={<LastUpdateCell />}
        />
        <Column name="Entries" width={70} columnKey="entry_count" hideWidth={600} />
        <Column
          name="Filters"
          width={60}
          columnKey="filters"
          cell={<FilterCell />}
          hideWidth={600}
        />
        <Column
          name="Last error"
          width={150}
          flexGrow={4}
          columnKey="last_error"
          cell={<ErrorCell />}
          hideWidth={700}
        />
      </VirtualTable>
      <RssFeedDialog moduleT={moduleT} />
      <RssFiltersDialog moduleT={moduleT} />
    </>
  );
};

export default RssFeeds;
