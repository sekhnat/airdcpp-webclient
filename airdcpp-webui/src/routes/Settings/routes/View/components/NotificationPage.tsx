import * as React from 'react';

import LocalSettingForm from '@/routes/Settings/components/LocalSettingForm';
import Button from '@/components/semantic/Button';
import Message from '@/components/semantic/Message';
import { FormFieldChangeHandler } from '@/components/form/Form';

import IconConstants from '@/constants/IconConstants';
import { SettingPageProps } from '@/routes/Settings/types';
import { LocalSettings } from '@/constants/LocalSettingConstants';
import { useAppStoreApi } from '@/context/AppStoreContext';
import { playSound, SoundEnum } from '@/utils/SoundUtils';

import '../style.css';

const PopupEntry = [
  LocalSettings.NOTIFY_MENTION,
  LocalSettings.NOTIFY_PM_USER,
  LocalSettings.NOTIFY_PM_BOT,
  LocalSettings.NOTIFY_HUB_MESSAGE,

  LocalSettings.NOTIFY_BUNDLE_STATUS,
  LocalSettings.NOTIFY_FAVORITE_USERS,
  LocalSettings.NOTIFY_HUB_CONNECTION,

  LocalSettings.NOTIFY_EVENTS_INFO,
  LocalSettings.NOTIFY_EVENTS_WARNING,
  LocalSettings.NOTIFY_EVENTS_ERROR,
];

const SoundEntry = [
  LocalSettings.SOUND_VOLUME,

  LocalSettings.SOUND_MENTION,
  LocalSettings.SOUND_PM,
  LocalSettings.SOUND_HIGHLIGHT,

  LocalSettings.SOUND_BUNDLE_FINISHED,
  LocalSettings.SOUND_BUNDLE_ERROR,
  LocalSettings.SOUND_FAVORITE_USER,

  LocalSettings.SOUND_HUB_CONNECTED,
  LocalSettings.SOUND_HUB_DISCONNECTED,
];

const NotificationPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const appStoreApi = useAppStoreApi();
  const { translate, t } = moduleT;

  // Used by the test button, as the changes may not have been saved
  const lastSound = React.useRef<string>(SoundEnum.CHIME);
  const lastVolume = React.useRef<number>(
    appStoreApi.getState().settings.getValue<number>(LocalSettings.SOUND_VOLUME),
  );

  const testSound = () => {
    void playSound(lastSound.current, lastVolume.current);
  };

  // Play the sounds when selecting them
  const onSoundChanged: FormFieldChangeHandler = (id, formValue) => {
    lastVolume.current = Number(
      formValue[LocalSettings.SOUND_VOLUME] ?? lastVolume.current,
    );

    if (id !== LocalSettings.SOUND_VOLUME) {
      lastSound.current = String(formValue[id]);
    }

    testSound();
  };

  return (
    <div>
      <LocalSettingForm
        title={translate('Popup notifications')}
        moduleT={moduleT}
        keys={PopupEntry}
      />
      <LocalSettingForm
        title={translate('Sounds')}
        moduleT={moduleT}
        keys={SoundEntry}
        onFieldChanged={onSoundChanged}
      />
      <Button
        icon={IconConstants.PLAY}
        caption={translate('Test sound')}
        onClick={testSound}
      />
      <Message
        description={t(
          'soundNote',
          'The sounds are played when you select them. Browsers allow playing sounds only after \
you have clicked the page at least once after opening it.',
        )}
        icon={IconConstants.INFO}
      />
    </div>
  );
};

export default NotificationPage;
