import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Route, Routes } from 'react-router';

import * as UI from '@/types/ui';

import { getModuleT } from '@/utils/TranslationUtils';

import RssEntries from './RssEntries';
import RssFeeds from './RssFeeds';

import '../style.css';

const getTabClassName = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'active item' : 'item';

const RSS: React.FC = () => {
  const { t } = useTranslation();
  const moduleT = React.useMemo(() => getModuleT(t, UI.Modules.RSS), [t]);
  return (
    <div className="rss-page">
      <div className="ui secondary pointing menu">
        <NavLink className={getTabClassName} to="/rss" end={true}>
          {moduleT.translate('Entries')}
        </NavLink>
        <NavLink className={getTabClassName} to="/rss/feeds">
          {moduleT.translate('Feeds')}
        </NavLink>
      </div>
      <div className="tab-content">
        <Routes>
          <Route path="feeds/*" element={<RssFeeds moduleT={moduleT} />} />
          <Route path="*" element={<RssEntries moduleT={moduleT} />} />
        </Routes>
      </div>
    </div>
  );
};

export default RSS;
