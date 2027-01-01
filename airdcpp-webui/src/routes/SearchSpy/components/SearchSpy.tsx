import * as React from 'react';
import { orderBy } from 'lodash';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Button from '@/components/semantic/Button';
import Checkbox from '@/components/semantic/Checkbox';
import LinkButton from '@/components/semantic/LinkButton';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import { LocalSettings } from '@/constants/LocalSettingConstants';
import SearchConstants from '@/constants/SearchConstants';
import { useAppStore, useAppStoreProperty } from '@/context/AppStoreContext';
import { useFormatter } from '@/context/FormatterContext';
import {
  SocketSubscriptionDecorator,
  SocketSubscriptionDecoratorChildProps,
} from '@/decorators/SocketSubscriptionDecorator';
import { searchStringForeground } from '@/utils/SearchUtils';
import { getModuleT } from '@/utils/TranslationUtils';

import { SearchRow, SearchStatistics } from './SearchStatistics';

import '../style.css';

const UPDATE_INTERVAL_MS = 1000;

type SortProperty = 'pattern' | 'count' | 'hits' | 'time';

interface SortState {
  property: SortProperty;
  ascending: boolean;
}

const Columns: { property: SortProperty; title: string }[] = [
  { property: 'pattern', title: 'Search string' },
  { property: 'count', title: 'Count' },
  { property: 'hits', title: 'Hits' },
  { property: 'time', title: 'Last searched' },
];

const sortRows = (rows: SearchRow[], { property, ascending }: SortState) =>
  orderBy(
    rows,
    [(row) => (property === 'pattern' ? row.pattern.toLowerCase() : row[property]), 'id'],
    [ascending ? 'asc' : 'desc', 'asc'],
  );

const SearchSpy: React.FC<SocketSubscriptionDecoratorChildProps> = ({
  addSocketListener,
}) => {
  const { t } = useTranslation();
  const { translate } = getModuleT(t, UI.Modules.SEARCH_SPY);
  const { formatTimestamp } = useFormatter();
  const navigate = useNavigate();
  const location = useLocation();

  const appStore = useAppStore();
  const ignoreHashes = useAppStoreProperty((state) =>
    state.settings.getValue<boolean>(LocalSettings.SEARCH_SPY_IGNORE_TTH),
  );
  const ignoreHashesRef = React.useRef(ignoreHashes);
  ignoreHashesRef.current = ignoreHashes;

  const [statistics] = React.useState(() => new SearchStatistics());
  const [sort, setSort] = React.useState<SortState>({
    property: 'count',
    ascending: false,
  });
  const [, update] = React.useReducer((x: number) => x + 1, 0);

  React.useEffect(() => {
    addSocketListener<API.IncomingSearch>(
      SearchConstants.MODULE_URL,
      SearchConstants.INCOMING_SEARCH,
      (search) => {
        if (ignoreHashesRef.current && search.query.file_type === 'tth') {
          return;
        }

        statistics.add(search, Math.floor(Date.now() / 1000));
      },
      undefined,
      API.AccessEnum.SEARCH,
    );

    const interval = window.setInterval(() => {
      statistics.tick();
      update();
    }, UPDATE_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, []);

  const onClickColumn = (property: SortProperty) => {
    setSort((prev) => ({
      property,
      ascending: prev.property === property ? !prev.ascending : property === 'pattern',
    }));
  };

  const onClear = () => {
    statistics.clear();
    update();
  };

  const { total, hits, perSecond } = statistics.getTotals();
  const rows = sortRows(
    statistics.getRows().filter(({ isHash }) => !ignoreHashes || !isHash),
    sort,
  );

  const totals = [
    { title: 'Total', value: total },
    { title: 'Searches per second', value: perSecond.toFixed(1) },
    { title: 'Hits', value: hits },
    { title: 'Hit ratio', value: `${(total ? (hits * 100) / total : 0).toFixed(1)} %` },
  ];

  return (
    <div className="search-spy">
      <div className="ui segment options">
        {totals.map(({ title, value }) => (
          <span key={title} className="total">
            {translate(title)}: <strong>{value}</strong>
          </span>
        ))}
        <Checkbox
          id="ignore-tth"
          caption={translate('Ignore TTH searches')}
          checked={ignoreHashes}
          onChange={(checked) =>
            appStore.settings.setValue(LocalSettings.SEARCH_SPY_IGNORE_TTH, checked)
          }
        />
        <Button
          className="small"
          caption={translate('Clear')}
          icon={IconConstants.CLEAR}
          onClick={onClear}
          disabled={!total}
        />
      </div>

      {!rows.length ? (
        <Message
          title={translate('Waiting for incoming searches')}
          description={translate('Searches are collected only when this page is open')}
          icon={IconConstants.SEARCH_SPY}
        />
      ) : (
        <div className="searches">
          <table className="ui striped compact unstackable table">
            <thead>
              <tr>
                {Columns.map(({ property, title }) => (
                  <th
                    key={property}
                    className={property}
                    aria-sort={
                      sort.property !== property
                        ? undefined
                        : sort.ascending
                          ? 'ascending'
                          : 'descending'
                    }
                  >
                    <LinkButton onClick={() => onClickColumn(property)}>
                      {translate(title)}
                      {sort.property === property && (sort.ascending ? ' ↑' : ' ↓')}
                    </LinkButton>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="pattern">
                    <LinkButton
                      onClick={() =>
                        searchStringForeground(row.pattern, location, navigate)
                      }
                    >
                      {row.isHash ? `TTH: ${row.pattern}` : row.pattern}
                    </LinkButton>
                  </td>
                  <td className="count">{row.count}</td>
                  <td className="hits">{row.hits}</td>
                  <td className="time">{formatTimestamp(row.time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default SocketSubscriptionDecorator(SearchSpy);
