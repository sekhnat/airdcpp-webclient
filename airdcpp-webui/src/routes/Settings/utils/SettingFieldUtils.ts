import { FormFieldSettingHandler } from '@/components/form/Form';
import { toFormI18nKey } from '@/utils/FormUtils';

import * as UI from '@/types/ui';

interface SettingFieldOptions {
  // Help texts to show under the fields
  help?: Record<string, string>;

  // Functions for finding out whether the field has no effect with the current values of other fields
  disabled?: Record<string, (formValue: Partial<UI.FormValueMap>) => boolean>;
}

// Get a field setting handler for setting forms
export const getSettingFieldHandler = (
  moduleT: UI.ModuleTranslator,
  { help, disabled }: SettingFieldOptions,
) => {
  const onFieldSetting: FormFieldSettingHandler = (id, fieldOptions, formValue) => {
    if (help?.[id]) {
      fieldOptions.help = moduleT.t(
        toFormI18nKey(UI.TranslatableFormDefinitionProperties.HELP, id, undefined),
        help[id],
      );
    }

    if (disabled?.[id]?.(formValue)) {
      fieldOptions.disabled = true;
    }
  };

  return onFieldSetting;
};
