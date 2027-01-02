import * as React from 'react';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';
import { FormFieldSettingHandler } from '@/components/form/Form';
import { Trans } from 'react-i18next';
import { toFormI18nKey } from '@/utils/FormUtils';
import { useSession } from '@/context/AppStoreContext';

import '../style.css';

const Help = {
  favorite_fast_users_speed: '0 = disabled',
  nmdc_passive_search:
    'Results are received through the hub. Other users in passive mode are unable to send them.',
};

const FieldOptionGetter = (moduleT: UI.ModuleTranslator) => {
  const defaultHandler = getSettingFieldHandler(moduleT, {
    help: Help,
    disabled: {
      disconnect_offline_skip_favorites: ({ disconnect_offline_users }) =>
        !disconnect_offline_users,
    },
  });

  const onFieldSetting: FormFieldSettingHandler = (id, fieldOptions, formValue) => {
    defaultHandler(id, fieldOptions, formValue);

    if (id === 'nmdc_encoding') {
      fieldOptions.help = (
        <Trans
          i18nKey={moduleT.toI18nKey(
            toFormI18nKey(UI.TranslatableFormDefinitionProperties.HELP, id, undefined),
          )}
        >
          <div>
            Encoding setting is only used in NMDC hubs. ADC hubs will always use UTF-8
            encoding.
            <br />
            <br />
            <div>
              Commonly used values:
              <ul>
                <li>Central Europe: cp1250</li>
                <li>Cyrillic: cp1251</li>
                <li>Western Europe: cp1252</li>
                <li>Greek: cp1253</li>
                <li>Turkish: cp1254</li>
                <li>Hebrew: cp1256</li>
              </ul>
            </div>
          </div>
        </Trans>
      );
    }
  };

  return onFieldSetting;
};

const Entry = [
  'auto_follow_redirects',
  'disconnect_offline_users',
  'disconnect_offline_skip_favorites',
  'disconnect_hubs_noreg',
  'favorite_fast_users_speed',
  'min_search_interval',
  'nmdc_passive_search',
];

const EntryWithEncoding = [...Entry, 'nmdc_encoding'];

const MiscPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const { system_info: systemInfo } = useSession();
  // The locale-specific system encoding is used on Windows by default
  // while other system use UTF-8
  const keys =
    systemInfo.platform !== API.PlatformEnum.WINDOWS ? EntryWithEncoding : Entry;

  return (
    <div>
      <RemoteSettingForm keys={keys} onFieldSetting={FieldOptionGetter(moduleT)} />
    </div>
  );
};

export default MiscPage;
