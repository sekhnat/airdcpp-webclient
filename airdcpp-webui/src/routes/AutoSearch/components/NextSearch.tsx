import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import AutoSearchConstants from '@/constants/AutoSearchConstants';
import { useFormatter } from '@/context/FormatterContext';
import { useSocket } from '@/context/SocketContext';

const UPDATE_INTERVAL_MS = 10000;

interface NextSearchProps {
  moduleT: UI.ModuleTranslator;
}

const NextSearch: React.FC<NextSearchProps> = ({ moduleT }) => {
  const socket = useSocket();
  const { formatRelativeTime } = useFormatter();
  const [status, setStatus] = React.useState<API.AutoSearchStatus | null>(null);

  React.useEffect(() => {
    let mounted = true;

    const update = async () => {
      try {
        const newStatus = await socket.get<API.AutoSearchStatus>(
          AutoSearchConstants.STATUS_URL,
        );

        if (mounted) {
          setStatus(newStatus);
        }
      } catch {
        // Disconnected, try again later
      }
    };

    update();
    const interval = window.setInterval(update, UPDATE_INTERVAL_MS);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  const getCaption = () => {
    if (!status?.next_search) {
      return null;
    }

    if (!status.has_hubs) {
      return moduleT.translate('No hubs to search from');
    }

    if (status.queue_overflow) {
      return moduleT.translate('The search queue is full');
    }

    return moduleT.t('nextSearch', {
      defaultValue: 'Next search: {{time}}',
      replace: {
        time: formatRelativeTime(status.next_search),
      },
    });
  };

  return <div className="auto-search-next">{getCaption()}</div>;
};

export default NextSearch;
