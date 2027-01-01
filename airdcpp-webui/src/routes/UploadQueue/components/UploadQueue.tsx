import * as React from 'react';

import { Column } from 'fixed-data-table-2';
import { useTranslation } from 'react-i18next';

import UploadQueueStore from '@/stores/views/UploadQueueStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { UploadQueueItemActionMenu } from '@/actions/ui/upload-queue';
import { TableActionMenu, TableUserMenu } from '@/components/action-menu';
import FormattedFile from '@/components/format/FormattedFile';
import Message from '@/components/semantic/Message';
import { DurationCell, SizeCell } from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import IconConstants from '@/constants/IconConstants';
import MenuConstants from '@/constants/MenuConstants';
import { useFormatter } from '@/context/FormatterContext';
import { getModuleT } from '@/utils/TranslationUtils';

const UserCell: React.FC<
  RowWrapperCellChildProps<API.HintedUser, API.UploadQueueItem>
> = ({ cellData, rowDataGetter }) => (
  <TableUserMenu
    user={cellData!}
    userIcon={true}
    remoteMenuId={MenuConstants.HINTED_USER}
  >
    <TableActionMenu actions={UploadQueueItemActionMenu} itemData={rowDataGetter!} />
  </TableUserMenu>
);

const NameCell: React.FC<RowWrapperCellChildProps<string, API.UploadQueueItem>> = ({
  cellData,
  rowDataGetter,
}) => <FormattedFile typeInfo={rowDataGetter!().type} caption={cellData} />;

const PositionCell: React.FC<RowWrapperCellChildProps<number, API.UploadQueueItem>> = ({
  cellData,
  rowDataGetter,
}) => {
  const { formatSize } = useFormatter();
  const { size } = rowDataGetter!();
  const percentage = size > 0 ? (cellData! * 100) / size : 0;
  return (
    <span className="plain cell">
      {`${formatSize(cellData!)} (${percentage.toFixed(1)} %)`}
    </span>
  );
};

const UploadQueue: React.FC = () => {
  const { t } = useTranslation();
  const { translate } = getModuleT(t, UI.Modules.UPLOAD_QUEUE);

  const emptyRowsNodeGetter = () => (
    <Message
      title={translate('No users waiting for a slot')}
      icon={IconConstants.UPLOAD_QUEUE}
    />
  );

  return (
    <VirtualTable
      store={UploadQueueStore}
      moduleId={UI.Modules.UPLOAD_QUEUE}
      emptyRowsNodeGetter={emptyRowsNodeGetter}
    >
      <Column name="User" width={170} flexGrow={3} columnKey="user" cell={<UserCell />} />
      <Column name="File" width={170} flexGrow={5} columnKey="name" cell={<NameCell />} />
      <Column name="Path" width={170} flexGrow={4} columnKey="path" hideWidth={1000} />
      <Column
        name="Size"
        width={80}
        flexGrow={1}
        columnKey="size"
        cell={<SizeCell />}
        hideWidth={600}
      />
      <Column
        name="Transferred"
        width={130}
        flexGrow={1}
        columnKey="position"
        cell={<PositionCell />}
        hideWidth={800}
      />
      <Column
        name="Added"
        width={100}
        flexGrow={1}
        columnKey="time_added"
        cell={<DurationCell />}
      />
    </VirtualTable>
  );
};

export default UploadQueue;
