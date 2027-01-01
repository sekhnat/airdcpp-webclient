import { APISocket } from '@/services/SocketService';
import { FormFieldDefinition } from './form';
import { ModuleActions } from './actions';
import { ModuleTranslator } from './modules';

import * as API from '@/types/api';

export interface WidgetSettings<SettingsT = Record<string, any>> {
  widget: SettingsT;
  name?: string;
}

export interface WidgetProps<SettingsT = object> {
  componentId: string;
  settings: SettingsT;
  widgetT: ModuleTranslator;
  rootWidgetT: ModuleTranslator;
  //toWidgetI18nKey: (key?: string) => string;
}

export interface WidgetSelectOptions {
  options: API.SettingEnumOption[];

  // Caption for the empty value
  emptyCaption: string;
}

export interface Widget {
  typeId: string;
  component: React.ComponentType<WidgetProps>;
  access?: API.AccessEnum;
  alwaysShow?: boolean;
  name: string;
  icon: string;
  size: {
    w: number;
    h: number;
    minH: number;
    minW: number;
  };
  actionMenu?: {
    actions: ModuleActions<void>;
    ids?: string[];
  };
  formSettings?: FormFieldDefinition[];

  // Options for the form fields that depend on data from the API (the keys are field keys)
  selectOptionsGetter?: (
    socket: APISocket,
  ) => Promise<Record<string, WidgetSelectOptions>>;
}
