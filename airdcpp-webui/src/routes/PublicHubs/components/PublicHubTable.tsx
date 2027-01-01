import * as React from 'react';

import { Column } from 'fixed-data-table-2';

import PublicHubStore from '@/stores/views/PublicHubStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { PublicHubActionMenu } from '@/actions/ui/public-hub';
import Loader from '@/components/semantic/Loader';
import Message from '@/components/semantic/Message';
import { ActionMenuCell, SizeCell } from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import IconConstants from '@/constants/IconConstants';

// The values are optional in the lists
const OptionalSizeCell: React.FC<RowWrapperCellChildProps<number, API.PublicHub>> = ({
  cellData,
  ...other
}) => (!cellData ? null : <SizeCell cellData={cellData} {...other} />);

const ReliabilityCell: React.FC<RowWrapperCellChildProps<number, API.PublicHub>> = ({
  cellData,
}) =>
  !cellData ? null : (
    <span className="plain cell">{`${Math.round(cellData * 100)} %`}</span>
  );

interface PublicHubTableProps {
  list: API.PublicHubList;
  moduleT: UI.ModuleTranslator;
}

const PublicHubTable: React.FC<PublicHubTableProps> = ({ list, moduleT }) => {
  const { translate } = moduleT;

  const sourceFilter = React.useMemo<API.TableFilter>(
    () => ({
      property: 'list_id',
      pattern: list.id,
      method: API.FilterMethod.EXACT,
    }),
    [list.id],
  );

  const emptyRowsNodeGetter = () => {
    switch (list.state) {
      case API.PublicHubListStateEnum.DOWNLOADING:
        return (
          <div className="loader-wrapper">
            <Loader text={translate('Downloading list')} />
          </div>
        );
      case API.PublicHubListStateEnum.FAILED:
        return (
          <Message
            title={translate('The hub list could not be downloaded')}
            description={list.error}
            icon={IconConstants.ERROR}
          />
        );
      default:
        return (
          <Message
            title={translate('There are no hubs in this list')}
            icon={IconConstants.HUB}
          />
        );
    }
  };

  return (
    <VirtualTable
      store={PublicHubStore}
      moduleId={UI.Modules.PUBLIC_HUBS}
      sourceFilter={sourceFilter}
      emptyRowsNodeGetter={emptyRowsNodeGetter}
    >
      <Column
        name="Name"
        width={160}
        flexGrow={6}
        columnKey="name"
        cell={<ActionMenuCell actions={PublicHubActionMenu} />}
      />
      <Column
        name="Description"
        width={160}
        flexGrow={6}
        columnKey="description"
        hideWidth={600}
      />
      <Column name="Users" width={70} flexGrow={1} columnKey="users" />
      <Column
        name="Address"
        width={170}
        flexGrow={4}
        columnKey="hub_url"
        hideWidth={800}
      />
      <Column
        name="Shared"
        width={90}
        flexGrow={1}
        columnKey="shared"
        cell={<OptionalSizeCell />}
        hideWidth={700}
      />
      <Column
        name="Country"
        width={100}
        flexGrow={1}
        columnKey="country"
        hideWidth={1000}
      />
      <Column
        name="Min share"
        width={90}
        flexGrow={1}
        columnKey="min_share"
        cell={<OptionalSizeCell />}
      />
      <Column
        name="Min slots"
        width={80}
        flexGrow={1}
        columnKey="min_slots"
        hideWidth={1000}
      />
      <Column
        name="Max hubs"
        width={80}
        flexGrow={1}
        columnKey="max_hubs"
        hideWidth={1000}
      />
      <Column
        name="Reliability"
        width={80}
        flexGrow={1}
        columnKey="reliability"
        cell={<ReliabilityCell />}
        hideWidth={900}
      />
      <Column name="Rating" width={70} flexGrow={1} columnKey="rating" hideWidth={1200} />
    </VirtualTable>
  );
};

export default PublicHubTable;
