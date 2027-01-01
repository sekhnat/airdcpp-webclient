import * as React from 'react';

import { Column } from 'fixed-data-table-2';
import { Link } from 'react-router';

import RssEntryStore from '@/stores/views/RssEntryStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { formatRssTitle, RssEntryActionMenu } from '@/actions/ui/rss';
import { TableActionMenu } from '@/components/action-menu';
import Icon from '@/components/semantic/Icon';
import Message from '@/components/semantic/Message';
import { DurationCell } from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import IconConstants from '@/constants/IconConstants';
import { dupeToStringType } from '@/utils/TypeConvert';
import { translate } from '@/utils/TranslationUtils';

import RssFeedFilter from './RssFeedFilter';

const TitleCell: React.FC<RowWrapperCellChildProps<string, API.RssEntry>> = ({
  cellData,
  rowDataGetter,
}) => (
  <TableActionMenu
    caption={formatRssTitle(cellData!)}
    actions={RssEntryActionMenu}
    itemData={rowDataGetter!}
  />
);

const AutoSearchCell: React.FC<RowWrapperCellChildProps<boolean, API.RssEntry>> = ({
  cellData,
  t,
}) =>
  cellData ? (
    <span className="plain cell">
      <Icon icon={IconConstants.AUTO_SEARCH} />
      {translate('Added', t!, UI.Modules.RSS)}
    </span>
  ) : null;

interface RssEntriesProps {
  moduleT: UI.ModuleTranslator;
}

const RssEntries: React.FC<RssEntriesProps> = ({ moduleT }) => {
  const { translate } = moduleT;
  const emptyRowsNodeGetter = () => (
    <Message
      title={translate('No entries')}
      description={
        <Link to="/rss/feeds">{translate('Feeds can be added on the Feeds tab')}</Link>
      }
      icon={IconConstants.RSS}
    />
  );

  return (
    <VirtualTable
      store={RssEntryStore}
      moduleId={UI.Modules.RSS}
      customFilter={RssFeedFilter}
      emptyRowsNodeGetter={emptyRowsNodeGetter}
      rowClassNameGetter={({ dupe }: API.RssEntry) => dupeToStringType(dupe)}
    >
      <Column
        name="Title"
        width={200}
        flexGrow={10}
        columnKey="title"
        cell={<TitleCell />}
      />
      <Column name="Feed" width={110} flexGrow={2} columnKey="feed" hideWidth={600} />
      <Column
        name="Auto search"
        width={90}
        flexGrow={1}
        columnKey="auto_search"
        cell={<AutoSearchCell />}
        hideWidth={700}
      />
      <Column
        name="Published"
        width={100}
        flexGrow={1}
        columnKey="time"
        cell={<DurationCell />}
      />
    </VirtualTable>
  );
};

export default RssEntries;
