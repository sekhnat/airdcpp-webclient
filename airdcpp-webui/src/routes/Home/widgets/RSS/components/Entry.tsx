import * as React from 'react';

import { formatRssTitle, RssEntryActionMenu } from '@/actions/ui/rss';
import { ActionMenu } from '@/components/action-menu';
import { useFormatter } from '@/context/FormatterContext';

import * as API from '@/types/api';

export interface EntryProps {
  entry: API.RssEntry;
  showFeed: boolean;
}

const Entry: React.FC<EntryProps> = ({ entry, showFeed }) => {
  const { formatRelativeTime } = useFormatter();
  return (
    <div className="item" role="listitem">
      <div className="header">
        <ActionMenu
          leftIcon={true}
          caption={formatRssTitle(entry.title)}
          actions={RssEntryActionMenu}
          itemData={entry}
        />
      </div>

      <div className="description">
        {formatRelativeTime(entry.time)}
        {showFeed && ` (${entry.feed})`}
      </div>
    </div>
  );
};

export default Entry;
