import * as React from 'react';

import { Column } from 'fixed-data-table-2';

import FinishedUploadStore from '@/stores/views/FinishedUploadStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  FinishedUploadActionMenu,
  FinishedUploadActionModule,
  FinishedUploadClearAction,
} from '@/actions/ui/upload-queue';
import ActionButton from '@/components/ActionButton';
import { TableUserMenu } from '@/components/action-menu';
import Message from '@/components/semantic/Message';
import {
  DurationCell,
  FileActionCell,
  SizeCell,
  SpeedCell,
} from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import IconConstants from '@/constants/IconConstants';
import MenuConstants from '@/constants/MenuConstants';

const UserCell: React.FC<
  RowWrapperCellChildProps<API.HintedUser, API.FinishedUpload>
> = ({ cellData }) => (
  <TableUserMenu
    user={cellData!}
    userIcon={true}
    remoteMenuId={MenuConstants.HINTED_USER}
  />
);

interface FinishedUploadsProps {
  moduleT: UI.ModuleTranslator;
}

const FinishedUploads: React.FC<FinishedUploadsProps> = ({ moduleT }) => {
  const emptyRowsNodeGetter = () => (
    <Message
      title={moduleT.translate('No finished uploads')}
      icon={IconConstants.UPLOAD_QUEUE}
    />
  );

  return (
    <VirtualTable
      store={FinishedUploadStore}
      moduleId={[UI.Modules.UPLOAD_QUEUE, 'finishedUploads']}
      emptyRowsNodeGetter={emptyRowsNodeGetter}
      footerData={
        <ActionButton
          action={FinishedUploadClearAction}
          moduleData={FinishedUploadActionModule}
        />
      }
    >
      <Column
        name="File"
        width={170}
        flexGrow={5}
        columnKey="name"
        cell={<FileActionCell actions={FinishedUploadActionMenu} />}
      />
      <Column name="Path" width={170} flexGrow={4} columnKey="path" hideWidth={1000} />
      <Column name="User" width={130} flexGrow={3} columnKey="user" cell={<UserCell />} />
      <Column name="Hub" width={130} flexGrow={2} columnKey="hubs" hideWidth={1000} />
      <Column
        name="Size"
        width={80}
        flexGrow={1}
        columnKey="size"
        cell={<SizeCell />}
        hideWidth={600}
      />
      <Column
        name="Average speed"
        width={100}
        flexGrow={1}
        columnKey="speed"
        cell={<SpeedCell />}
        hideWidth={600}
      />
      <Column
        name="Finished"
        width={100}
        flexGrow={1}
        columnKey="time_finished"
        cell={<DurationCell />}
      />
    </VirtualTable>
  );
};

export default FinishedUploads;
