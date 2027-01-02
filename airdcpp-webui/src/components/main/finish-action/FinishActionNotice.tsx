import * as React from 'react';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Button from '@/components/semantic/Button';
import IconConstants from '@/constants/IconConstants';
import SystemConstants from '@/constants/SystemConstants';
import { useSession } from '@/context/AppStoreContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import { setFinishAction } from '@/services/api/SystemApi';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';
import { usingMobileLayout } from '@/utils/BrowserUtils';
import { getModuleT } from '@/utils/TranslationUtils';

import './style.css';

interface DataProps extends DataProviderDecoratorChildProps {
  state: API.FinishAction;
}

const Captions: Record<API.FinishActionEnum, string> = {
  [API.FinishActionEnum.NONE]: '',
  [API.FinishActionEnum.SHUTDOWN]: 'The application will be closed',
  [API.FinishActionEnum.POWEROFF]:
    'The computer running the application will be powered off',
  [API.FinishActionEnum.COMMAND]: 'The command will be run',
};

const formatTimeLeft = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
};

// Shown for all users, because the action affects everyone
const FinishActionNotice: React.FC<DataProps> = ({ state, socket }) => {
  const { t } = useTranslation();
  const session = useSession();
  const moduleT = getModuleT(t, [UI.Modules.COMMON, 'finishAction']);

  // The notice would cover the buttons of the page on small screens
  const [expanded, setExpanded] = React.useState(() => !usingMobileLayout());

  // The daemon sends the time only when it starts to run
  const end = React.useMemo(
    () => (state.seconds_left === null ? null : Date.now() + state.seconds_left * 1000),
    [state],
  );
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    setNow(Date.now());
    if (end === null || state.action === API.FinishActionEnum.NONE) {
      return;
    }

    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [end]);

  if (state.action === API.FinishActionEnum.NONE) {
    return null;
  }

  const handleCancel = () =>
    runBackgroundSocketAction(
      () => setFinishAction(API.FinishActionEnum.NONE, 0, socket),
      t,
    );

  const timeLeft =
    end === null ? null : formatTimeLeft(Math.max(0, Math.ceil((end - now) / 1000)));
  if (!expanded) {
    return (
      <Button
        className="finish-action-button"
        icon={IconConstants.POWER}
        caption={timeLeft ?? ''}
        aria-label={moduleT.translate('Show the action for finished downloads')}
        onClick={() => setExpanded(true)}
      />
    );
  }

  return (
    <div className="ui info message finish-action-notice" role="status">
      <div>
        <div>{moduleT.translate(Captions[state.action])}</div>
        <div className="time">
          {timeLeft === null
            ? moduleT.translate('Waiting for the downloads to finish')
            : moduleT.t('timeLeft', {
                defaultValue: 'No downloads, time left: {{time}}',
                replace: { time: timeLeft },
              })}
        </div>
      </div>
      {hasAccess(session, API.AccessEnum.ADMIN) && (
        <Button
          icon={IconConstants.CANCEL}
          caption={moduleT.translate('Cancel')}
          onClick={handleCancel}
        />
      )}
      <Button
        icon="angle down"
        caption=""
        aria-label={moduleT.translate('Minimize')}
        onClick={() => setExpanded(false)}
      />
    </div>
  );
};

const FinishActionNoticeProvider = DataProviderDecorator<object, DataProps>(
  FinishActionNotice,
  {
    urls: {
      state: SystemConstants.FINISH_ACTION_URL,
    },
    loaderText: null,
    onSocketConnected: (addSocketListener, { mergeData }) => {
      addSocketListener<API.FinishAction>(
        SystemConstants.MODULE_URL,
        SystemConstants.FINISH_ACTION_UPDATED,
        (state) => mergeData({ state }),
      );
    },
  },
);

// Not available in the Windows application
export default () => {
  const { system_info: systemInfo } = useSession();
  return systemInfo.platform === API.PlatformEnum.WINDOWS ? null : (
    <FinishActionNoticeProvider />
  );
};
