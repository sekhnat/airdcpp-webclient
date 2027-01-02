import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorResponse } from 'airdcpp-apisocket';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Input from '@/components/semantic/Input';
import Message from '@/components/semantic/Message';
import RouteModal from '@/components/semantic/RouteModal';
import IconConstants from '@/constants/IconConstants';
import SystemConstants from '@/constants/SystemConstants';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import { setFinishAction } from '@/services/api/SystemApi';
import { errorResponseToString } from '@/utils/TypeConvert';
import { getModuleT } from '@/utils/TranslationUtils';

const DEFAULT_DELAY_MINUTES = 5;
const MAX_DELAY_MINUTES = 24 * 60;

const Captions: Record<API.FinishActionEnum, string> = {
  [API.FinishActionEnum.NONE]: 'Do nothing',
  [API.FinishActionEnum.SHUTDOWN]: 'Close the application',
  [API.FinishActionEnum.POWEROFF]: 'Power off the computer running the application',
  [API.FinishActionEnum.COMMAND]: 'Run a command',
};

const COMMAND_HELP =
  'Create an executable file {{path}} (for example a shell script) on the computer \
running the application. It must belong to the same user, and it may not be writable \
by others. For security reasons, it can not be created from here.';

interface DataProps extends DataProviderDecoratorChildProps {
  state: API.FinishAction;
  options: API.FinishActionOptions;
}

const FinishActionDialog: React.FC<DataProps & ModalRouteDecoratorChildProps> = ({
  state,
  options: { options, command_path },
  socket,
}) => {
  const { t } = useTranslation();
  const moduleT = getModuleT(t, [UI.Modules.QUEUE, 'finishAction']);
  const { translate } = moduleT;

  const [action, setAction] = React.useState(state.action);
  const [delay, setDelay] = React.useState(
    String(state.delay_minutes || DEFAULT_DELAY_MINUTES),
  );
  const [error, setError] = React.useState<string | null>(null);

  const delayMinutes = Number(delay);
  const delayValid =
    Number.isInteger(delayMinutes) &&
    delayMinutes >= 1 &&
    delayMinutes <= MAX_DELAY_MINUTES;

  const onSave = async () => {
    setError(null);
    try {
      await setFinishAction(action, delayMinutes, socket);
    } catch (e) {
      // Keep the dialog open
      setError(errorResponseToString(e as ErrorResponse));
      throw e;
    }
  };

  return (
    <RouteModal
      className="finish-action-dialog"
      title={translate('When downloads finish')}
      icon={IconConstants.POWER}
      closable={false}
      onApprove={onSave}
      approveDisabled={action !== API.FinishActionEnum.NONE && !delayValid}
    >
      {!!error && <Message isError={true} description={error} />}
      <p>
        {moduleT.t(
          'finishActionHelp',
          'The action is run once when nothing has been downloaded for the given time. \
It is cancelled if the application is restarted.',
        )}
      </p>
      <div className="options" role="radiogroup">
        {[{ id: API.FinishActionEnum.NONE, unavailable_reason: null }, ...options].map(
          ({ id, unavailable_reason }) => (
            <label key={id} className={unavailable_reason ? 'disabled' : undefined}>
              <input
                type="radio"
                name="finish-action"
                checked={action === id}
                disabled={!!unavailable_reason}
                onChange={() => setAction(id)}
              />
              <span>
                {translate(Captions[id])}
                {!!unavailable_reason && (
                  <span className="reason">{unavailable_reason}</span>
                )}
                {id === API.FinishActionEnum.COMMAND && (
                  <span className="reason">
                    {moduleT.t('commandHelp', {
                      defaultValue: COMMAND_HELP,
                      replace: { path: command_path },
                    })}
                  </span>
                )}
              </span>
            </label>
          ),
        )}
      </div>
      <label className="delay">
        {translate('Waiting time (minutes)')}
        <Input
          type="number"
          min={1}
          max={MAX_DELAY_MINUTES}
          value={delay}
          disabled={action === API.FinishActionEnum.NONE}
          onChange={(evt) => setDelay(evt.target.value)}
        />
      </label>
    </RouteModal>
  );
};

export default ModalRouteDecorator<object>(
  DataProviderDecorator<ModalRouteDecoratorChildProps, DataProps>(FinishActionDialog, {
    urls: {
      state: SystemConstants.FINISH_ACTION_URL,
      options: `${SystemConstants.FINISH_ACTION_URL}/options`,
    },
  }),
  'finish-action',
);
