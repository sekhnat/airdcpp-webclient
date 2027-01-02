import * as React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router';

import * as UI from '@/types/ui';

import { LoginNewUserIntroSeenAction } from '@/actions/ui/login/LoginActions';
import Button from '@/components/semantic/Button';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import SessionConstants from '@/constants/SessionConstants';
import SettingConstants from '@/constants/SettingConstants';
import { useAppStoreApi, useSession } from '@/context/AppStoreContext';
import { useSocket } from '@/context/SocketContext';
import {
  SettingSaveContext,
  useSettingSaveContext,
} from '@/routes/Settings/effects/useSettingSaveContext';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';
import { getModuleT } from '@/utils/TranslationUtils';

import { SetupSteps } from './SetupSteps';

import '../style.css';

const SETUP_URL = '/setup';

interface SetupPageProps {
  setupT: UI.ModuleTranslator;
}

const SetupPage: React.FC<SetupPageProps> = ({ setupT }) => {
  const { t } = useTranslation();
  const { translate } = setupT;
  const settingsT = React.useMemo(() => getModuleT(t, UI.Modules.SETTINGS), [t]);
  const params = useParams();
  const navigate = useNavigate();
  const socket = useSocket();
  const session = useSession();
  const appStoreApi = useAppStoreApi();

  const index = SetupSteps.findIndex(({ id }) => id === params.step);
  const step = SetupSteps[index];

  // The changes are saved when moving to the next step
  const { saveContext, saveState } = useSettingSaveContext({
    settingsT,
    selectedChildMenuItem: {
      url: params.step!,
      title: step?.title,
      component: () => null,
      noSave: true,
    },
  });
  const [saving, setSaving] = React.useState(false);

  if (!step) {
    return <Navigate to={SETUP_URL} replace={true} />;
  }

  const isLast = index === SetupSteps.length - 1;
  const openStep = (newIndex: number) =>
    navigate(`${SETUP_URL}/${SetupSteps[newIndex].id}`);

  const close = async () => {
    if (session.wizard_pending) {
      appStoreApi.getState().login.onNewUserIntroSeen();
      await runBackgroundSocketAction(
        () =>
          socket.post(SettingConstants.ITEMS_SET_URL, {
            [SessionConstants.WIZARD_PENDING]: false,
          }),
        t,
      );
    }

    await navigate('/home');
  };

  const handleNext = async () => {
    if (saveState.hasChanges) {
      setSaving(true);
      try {
        await saveState.handleSave();
      } catch {
        // The errors are shown in the form
        return;
      } finally {
        setSaving(false);
      }
    }

    await openStep(index + 1);
  };

  const StepComponent = step.component;
  return (
    <div className="ui segment setup-page">
      <h2 className="ui header">{translate('Setup')}</h2>
      <ol className="steps" aria-label={translate('Steps')}>
        {SetupSteps.map(({ id, title }, stepIndex) => (
          <li
            key={id}
            className={classNames({
              active: stepIndex === index,
              completed: stepIndex < index,
            })}
            aria-current={stepIndex === index ? 'step' : undefined}
          >
            {translate(title)}
          </li>
        ))}
      </ol>
      <h3 className="ui header">{translate(step.title)}</h3>
      <div className="step-content">
        <SettingSaveContext.Provider value={saveContext}>
          <StepComponent key={step.id} setupT={setupT} />
        </SettingSaveContext.Provider>
      </div>
      <div className="step-buttons">
        {!isLast && <Button caption={translate('Skip setup')} onClick={close} />}
        <div className="right">
          <Button
            caption={translate('Back')}
            disabled={index === 0 || saving}
            onClick={() => openStep(index - 1)}
          />
          {isLast ? (
            <Button
              className="primary"
              caption={translate('Close')}
              icon={IconConstants.SAVE_PLAIN}
              onClick={close}
            />
          ) : (
            <Button
              className="primary"
              caption={translate('Next')}
              loading={saving}
              onClick={handleNext}
            />
          )}
        </div>
      </div>
    </div>
  );
};

const Setup: React.FC = () => {
  const { t } = useTranslation();
  const session = useSession();
  const setupT = React.useMemo(() => getModuleT(t, UI.Modules.SETUP), [t]);
  if (!hasAccess(session, LoginNewUserIntroSeenAction.access)) {
    return (
      <Message
        isError={true}
        description={setupT.translate('You are not allowed to change the settings')}
      />
    );
  }

  return (
    <Routes>
      <Route path=":step/*" element={<SetupPage setupT={setupT} />} />
      <Route
        path="*"
        element={<Navigate to={`${SETUP_URL}/${SetupSteps[0].id}`} replace={true} />}
      />
    </Routes>
  );
};

export default Setup;
