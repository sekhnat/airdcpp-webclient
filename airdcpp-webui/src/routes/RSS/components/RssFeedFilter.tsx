import * as React from 'react';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import ValueFilter from '@/components/table/ValueFilter';
import RssConstants from '@/constants/RssConstants';
import DataProviderDecorator from '@/decorators/DataProviderDecorator';
import TableFilterDecorator, {
  TableFilterDecoratorChildProps,
} from '@/decorators/TableFilterDecorator';
import { translate } from '@/utils/TranslationUtils';

interface DataProps {
  feeds: API.RssFeed[];
}

const RssFeedFilter: React.FC<DataProps & TableFilterDecoratorChildProps> = ({
  feeds,
  onFilterUpdated,
}) => {
  const { t } = useTranslation();
  const names = React.useMemo(
    () => feeds.map(({ name }) => name).sort((a, b) => a.localeCompare(b)),
    [feeds],
  );

  return (
    <ValueFilter
      values={names}
      allCaption={translate('All feeds', t, UI.Modules.RSS)}
      title={translate('Filter by feed', t, UI.Modules.RSS)}
      onFilterUpdated={onFilterUpdated}
    />
  );
};

const RssFeedFilterDecorated = DataProviderDecorator<
  TableFilterDecoratorChildProps,
  DataProps
>(RssFeedFilter, {
  urls: {
    feeds: RssConstants.FEEDS_URL,
  },
  onSocketConnected: (addSocketListener, { refetchData }) => {
    const { MODULE_URL, FEED_ADDED, FEED_UPDATED, FEED_REMOVED } = RssConstants;
    for (const event of [FEED_ADDED, FEED_UPDATED, FEED_REMOVED]) {
      addSocketListener(MODULE_URL, event, () => refetchData());
    }
  },
  loaderText: null,
});

export default TableFilterDecorator<object>(
  ({ onFilterUpdated }) => <RssFeedFilterDecorated onFilterUpdated={onFilterUpdated} />,
  'feed',
);
