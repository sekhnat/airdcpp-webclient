import * as React from 'react';
import { NavLink, Route, Routes } from 'react-router';

import './style.css';

export interface PageTab {
  title: string;
  // Relative to the page, leave empty for the main tab
  path: string;
  element: React.ReactNode;
}

interface TabbedPageProps {
  url: string;
  tabs: PageTab[];
}

const getTabClassName = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'active item' : 'item';

// Main layout page with a separate route for each tab
const TabbedPage: React.FC<TabbedPageProps> = ({ url, tabs }) => (
  <div className="tabbed-page">
    <div className="ui secondary pointing menu">
      {tabs.map(({ title, path }) => (
        <NavLink
          key={path}
          className={getTabClassName}
          to={path ? `${url}/${path}` : url}
          end={!path}
        >
          {title}
        </NavLink>
      ))}
    </div>
    <div className="tab-content">
      <Routes>
        {tabs.map(({ path, element }) => (
          <Route key={path} path={path ? `${path}/*` : '*'} element={element} />
        ))}
      </Routes>
    </div>
  </div>
);

export default TabbedPage;
