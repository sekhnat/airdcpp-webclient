import * as React from 'react';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  PublicHubListActionModule,
  PublicHubListManageAction,
  PublicHubListRefreshAction,
} from '@/actions/ui/public-hub';
import ActionButton from '@/components/ActionButton';
import Loader from '@/components/semantic/Loader';
import PublicHubConstants from '@/constants/PublicHubConstants';
import { useFormatter } from '@/context/FormatterContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import { loadPublicHubList } from '@/services/api/PublicHubApi';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { getModuleT } from '@/utils/TranslationUtils';

import PublicHubListsDialog from './PublicHubListsDialog';
import PublicHubTable from './PublicHubTable';

import '../style.css';

interface ListStateProps {
  list: API.PublicHubList;
  moduleT: UI.ModuleTranslator;
}

const ListState: React.FC<ListStateProps> = ({ list, moduleT }) => {
  const { formatRelativeTime } = useFormatter();
  const { t, translate } = moduleT;
  const { state, error, last_update } = list;
  switch (state) {
    case API.PublicHubListStateEnum.DOWNLOADING:
      return <Loader inline={true} size="small" text={translate('Downloading list')} />;
    case API.PublicHubListStateEnum.FAILED:
      return (
        <span className="list-state error">
          {t('downloadFailed', {
            defaultValue: 'Downloading the list failed: {{error}}',
            replace: { error },
          })}
        </span>
      );
    default:
      return !last_update ? null : (
        <span className="list-state">
          {t('listUpdated', {
            defaultValue: 'Updated {{time}}',
            replace: { time: formatRelativeTime(last_update) },
          })}
        </span>
      );
  }
};

interface DataProps extends DataProviderDecoratorChildProps {
  lists: API.PublicHubList[];
}

const PublicHubs: React.FC<DataProps> = ({ lists, socket }) => {
  const { t } = useTranslation();
  const moduleT = React.useMemo(() => getModuleT(t, UI.Modules.PUBLIC_HUBS), [t]);
  const [selectedId, setSelectedId] = React.useState<number | null>(null);

  // The selected list may have been removed
  const list = lists.find(({ id }) => id === selectedId) ?? lists[0];
  React.useEffect(() => {
    if (list) {
      runBackgroundSocketAction(() => loadPublicHubList(list, false, socket), t);
    }
  }, [list?.id]);

  return (
    <div className="public-hubs-page">
      {!!list && (
        <>
          <div className="list-bar">
            <select
              className="ui dropdown"
              aria-label={moduleT.translate('Hub list')}
              value={list.id}
              onChange={(evt) => setSelectedId(Number(evt.target.value))}
            >
              {lists.map(({ id, url }) => (
                <option key={id} value={id}>
                  {url}
                </option>
              ))}
            </select>
            <ActionButton
              action={PublicHubListRefreshAction}
              moduleData={PublicHubListActionModule}
              itemData={list}
              disabled={list.state === API.PublicHubListStateEnum.DOWNLOADING}
            />
            <ActionButton
              action={PublicHubListManageAction}
              moduleData={PublicHubListActionModule}
            />
            <ListState list={list} moduleT={moduleT} />
          </div>
          {/* The source filter can't be changed for an existing table */}
          <PublicHubTable key={list.id} list={list} moduleT={moduleT} />
        </>
      )}
      <PublicHubListsDialog lists={lists} moduleT={moduleT} />
    </div>
  );
};

export default DataProviderDecorator<object, DataProps>(PublicHubs, {
  urls: {
    lists: PublicHubConstants.LISTS_URL,
  },
  onSocketConnected: (addSocketListener, { refetchData }) => {
    const { MODULE_URL, LIST_UPDATED, LISTS_CHANGED } = PublicHubConstants;
    for (const event of [LIST_UPDATED, LISTS_CHANGED]) {
      addSocketListener(MODULE_URL, event, () => refetchData(['lists']));
    }
  },
});
