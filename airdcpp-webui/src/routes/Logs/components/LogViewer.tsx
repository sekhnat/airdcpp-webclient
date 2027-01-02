import * as React from 'react';
import { ErrorResponse } from 'airdcpp-apisocket';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Button from '@/components/semantic/Button';
import Input from '@/components/semantic/Input';
import LinkButton from '@/components/semantic/LinkButton';
import Loader from '@/components/semantic/Loader';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import { useFormatter } from '@/context/FormatterContext';
import { useSocket } from '@/context/SocketContext';
import { readLog, searchLog } from '@/services/api/LogApi';
import { errorResponseToString } from '@/utils/TypeConvert';

interface LogViewerProps {
  path: string;
  moduleT: UI.ModuleTranslator;
  onClose: () => void;
}

const LogViewer: React.FC<LogViewerProps> = ({ path, moduleT, onClose }) => {
  const { t, translate } = moduleT;
  const { formatSize } = useFormatter();
  const socket = useSocket();

  // Loaded parts in the order of their position
  const [parts, setParts] = React.useState<API.LogContent[]>([]);
  const [results, setResults] = React.useState<API.LogSearchResult | null>(null);
  const [searchText, setSearchText] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const scrollRef = React.useRef<HTMLDivElement>(null);
  // Height of the content before older content was added on top of it
  const previousHeight = React.useRef<number | null>(null);

  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async <DataT,>(
    request: () => Promise<DataT>,
    onSuccess: (data: DataT) => void,
  ) => {
    setLoading(true);
    setError(null);
    try {
      const data = await request();
      if (mounted.current) {
        onSuccess(data);
      }
    } catch (e) {
      if (mounted.current) {
        setError(errorResponseToString(e as ErrorResponse));
      }
    } finally {
      if (mounted.current) {
        setLoading(false);
      }
    }
  };

  // Load content before the given position (or the newest content)
  const load = (end?: number) =>
    run(
      () => readLog(path, end, socket),
      (content) => {
        previousHeight.current = null;
        setResults(null);
        setParts([content]);
      },
    );

  const loadOlder = () =>
    run(
      () => readLog(path, parts[0].start, socket),
      (content) => {
        previousHeight.current = scrollRef.current?.scrollHeight ?? null;
        setParts([content, ...parts]);
      },
    );

  const onSubmitSearch = (evt: React.FormEvent) => {
    evt.preventDefault();
    if (searchText) {
      void run(() => searchLog(path, searchText, socket), setResults);
    }
  };

  React.useEffect(() => {
    void load();
  }, []);

  React.useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node) {
      return;
    }

    if (previousHeight.current !== null) {
      // Keep showing the same lines
      node.scrollTop += node.scrollHeight - previousHeight.current;
      previousHeight.current = null;
    } else {
      node.scrollTop = node.scrollHeight;
    }
  }, [parts, results]);

  const first = parts[0];
  const last = parts[parts.length - 1];
  const hasNewer = !!last && last.end < last.size;
  return (
    <>
      <div className="viewer-header">
        <Button
          className="back-button"
          icon="arrow left"
          caption=""
          aria-label={translate('Back to files')}
          onClick={onClose}
        />
        <div className="file-name">
          {path}
          {!!last && <span className="details">{formatSize(last.size)}</span>}
        </div>
        <form onSubmit={onSubmitSearch}>
          <Input
            type="text"
            placeholder={translate('Search from the file')}
            value={searchText}
            onChange={(evt) => setSearchText(evt.target.value)}
          >
            <Button
              type="submit"
              caption={translate('Search')}
              icon={IconConstants.SEARCH}
              disabled={!searchText}
            />
          </Input>
        </form>
        <Button
          icon={IconConstants.REFRESH_PLAIN}
          caption={translate(hasNewer ? 'Show newest' : 'Refresh')}
          onClick={() => load()}
        />
      </div>
      {!!error && <Message isError={true} description={error} />}
      <div className="log-content" ref={scrollRef} tabIndex={0}>
        {results ? (
          <div className="search-results">
            <div className="details">
              {results.incomplete
                ? t('newestResults', {
                    defaultValue: 'Showing the newest {{total}} matching lines',
                    replace: { total: results.lines.length },
                  })
                : t('allResults', {
                    defaultValue: '{{total}} matching lines',
                    replace: { total: results.lines.length },
                  })}
              <LinkButton onClick={() => setResults(null)}>
                {translate('Close results')}
              </LinkButton>
            </div>
            <ul>
              {results.lines.map((line) => (
                <li key={line.end}>
                  <LinkButton onClick={() => load(line.end)}>{line.text}</LinkButton>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            {!!first && first.start > 0 && (
              <Button
                caption={translate('Load older')}
                icon="arrow up"
                loading={loading}
                onClick={loadOlder}
              />
            )}
            {!!last && !last.size && <span>{translate('The file is empty')}</span>}
            {parts.map(({ start, text }) => (
              <pre key={start}>{text}</pre>
            ))}
          </>
        )}
        {loading && !parts.length && <Loader inline={true} text="" />}
      </div>
    </>
  );
};

export default LogViewer;
