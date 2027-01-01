import { RootSectionType } from '@/routes/Settings/types';

import SettingSection from '../../components/SettingSection';

import NotificationPage from './components/NotificationPage';
import HistoryPage from './components/HistoryPage';
import EventPage from './components/EventPage';
import AppearancePage from './components/AppearancePage';
import HighlightsPage from './components/HighlightsPage';
import MiscellaneousPage from './components/MiscellaneousPage';

const View: RootSectionType = {
  url: 'view',
  title: 'View',
  icon: 'browser',
  component: SettingSection,
  menuItems: [
    {
      title: 'Notifications',
      url: 'notifications',
      local: true,
      component: NotificationPage,
    },
    {
      title: 'Histories',
      url: 'histories',
      component: HistoryPage,
    },
    {
      title: 'Events',
      url: 'events',
      component: EventPage,
    },
    {
      title: 'Appearance',
      url: 'appearance',
      component: AppearancePage,
    },
    {
      title: 'Highlights',
      url: 'highlights',
      component: HighlightsPage,
    },
  ],
  advancedMenuItems: [
    {
      title: 'Miscellaneous',
      url: 'miscellaneous',
      local: true,
      component: MiscellaneousPage,
    },
  ],
};

export default View;
