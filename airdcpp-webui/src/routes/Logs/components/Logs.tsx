import * as React from 'react';
import { orderBy } from 'lodash';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Button from '@/components/semantic/Button';
import Input from '@/components/semantic/Input';
import LinkButton from '@/components/semantic/LinkButton';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import LogConstants from '@/constants/LogConstants';
import { useFormatter } from '@/context/FormatterContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import { getModuleT } from '@/utils/TranslationUtils';

import LogViewer from './LogViewer';

import '../style.css';

// Rendering thousands of rows would be slow
const MAX_VISIBLE_FILES = 300;

interface DataProps extends DataProviderDecoratorChildProps {
  files: API.LogFile[];
}

const Logs: React.FC<DataProps> = ({ files, refetchData }) => {
  const { t } = useTranslation();
  const moduleT = React.useMemo(() => getModuleT(t, UI.Modules.LOGS), [t]);
  const { translate } = moduleT;
  const { formatRelativeTime, formatSize } = useFormatter();

  const [filter, setFilter] = React.useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedPath = searchParams.get('file');

  const visibleFiles = React.useMemo(() => {
    const pattern = filter.toLowerCase();
    return orderBy(
      files.filter(({ path }) => path.toLowerCase().includes(pattern)),
      ['time_modified', 'path'],
      ['desc', 'asc'],
    );
  }, [files, filter]);

  return (
    <div className={`ui segment logs-page${selectedPath ? ' file-open' : ''}`}>
      <div className="file-list">
        <div className="list-bar">
          <Input
            icon={IconConstants.FILTER}
            placeholder={translate('Filter...')}
            value={filter}
            onChange={(evt) => setFilter(evt.target.value)}
          />
          <Button
            icon={IconConstants.REFRESH_PLAIN}
            caption=""
            aria-label={translate('Refresh files')}
            onClick={() => refetchData()}
          />
        </div>
        {!files.length && (
          <Message
            title={translate('No log files')}
            description={translate('Logging can be enabled from the system settings')}
          />
        )}
        <ul>
          {visibleFiles
            .slice(0, MAX_VISIBLE_FILES)
            .map(({ path, size, time_modified }) => (
              <li key={path} className={path === selectedPath ? 'active' : undefined}>
                <LinkButton
                  onClick={() => setSearchParams({ file: path })}
                  aria-current={path === selectedPath ? 'true' : undefined}
                >
                  {path}
                </LinkButton>
                <div className="details">
                  {formatSize(size)}, {formatRelativeTime(time_modified)}
                </div>
              </li>
            ))}
        </ul>
        {visibleFiles.length > MAX_VISIBLE_FILES && (
          <div className="details">
            {moduleT.t('moreFiles', {
              defaultValue: '{{total}} more files, use the filter to find them',
              replace: { total: visibleFiles.length - MAX_VISIBLE_FILES },
            })}
          </div>
        )}
      </div>
      <div className="file-content">
        {selectedPath ? (
          <LogViewer
            key={selectedPath}
            path={selectedPath}
            moduleT={moduleT}
            onClose={() => setSearchParams({})}
          />
        ) : (
          <Message
            title={translate('No file selected')}
            icon={IconConstants.LOG}
            description={translate('Select a file from the list to view its content')}
          />
        )}
      </div>
    </div>
  );
};

export default DataProviderDecorator<object, DataProps>(Logs, {
  urls: {
    files: LogConstants.FILES_URL,
  },
});
