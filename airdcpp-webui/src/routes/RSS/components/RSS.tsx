import * as React from 'react';
import { useTranslation } from 'react-i18next';

import * as UI from '@/types/ui';

import TabbedPage from '@/components/tabbed-page';
import { getModuleT } from '@/utils/TranslationUtils';

import RssEntries from './RssEntries';
import RssFeeds from './RssFeeds';

import '../style.css';

const RSS: React.FC = () => {
  const { t } = useTranslation();
  const moduleT = React.useMemo(() => getModuleT(t, UI.Modules.RSS), [t]);
  const { translate } = moduleT;
  return (
    <TabbedPage
      url="/rss"
      tabs={[
        {
          title: translate('Entries'),
          path: '',
          element: <RssEntries moduleT={moduleT} />,
        },
        {
          title: translate('Feeds'),
          path: 'feeds',
          element: <RssFeeds moduleT={moduleT} />,
        },
      ]}
    />
  );
};

export default RSS;
