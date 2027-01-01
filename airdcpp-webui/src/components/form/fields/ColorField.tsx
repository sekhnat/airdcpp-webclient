import * as React from 'react';

import * as UI from '@/types/ui';

import Button from '@/components/semantic/Button';
import tcomb from '@/utils/tcomb-form';

interface ColorFieldConfig {
  // Color to show when there is no value
  defaultColor: string;
  resetCaption: string;
}

type TCombTemplate = {
  renderInput: (
    locals: UI.FormLocals<any, string | null, ColorFieldConfig>,
  ) => React.ReactNode;
};

// Color in #rrggbb format, or null for the default one
const ColorTemplate: TCombTemplate = {
  renderInput({ attrs, config, disabled, onChange, value }) {
    return (
      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          {...attrs}
          type="color"
          disabled={disabled}
          value={value || config.defaultColor}
          onChange={(evt) => onChange(evt.target.value)}
          style={{ width: '80px', height: '38px', padding: '4px', cursor: 'pointer' }}
        />
        <Button
          type="button"
          className="basic small"
          caption={config.resetCaption}
          disabled={disabled || !value}
          onClick={(evt) => {
            evt.preventDefault();
            onChange(null);
          }}
        />
      </div>
    );
  },
};

export const ColorField = tcomb.form.Form.templates.textbox.clone(ColorTemplate);
