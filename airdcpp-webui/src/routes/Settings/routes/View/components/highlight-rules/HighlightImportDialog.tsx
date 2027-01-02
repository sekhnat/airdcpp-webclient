import * as React from 'react';
import { isEqual } from 'lodash';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { HighlightRuleAPIActions } from '@/actions/store/HighlightRuleActions';
import Message from '@/components/semantic/Message';
import RouteModal from '@/components/semantic/RouteModal';
import { HighlightRuleText } from '@/components/text/HighlightRuleText';
import IconConstants from '@/constants/IconConstants';
import { useSessionStoreApi } from '@/context/SessionStoreContext';
import { useSocket } from '@/context/SocketContext';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import {
  ImportedHighlightRule,
  parseDesktopHighlightRules,
} from '@/utils/HighlightImportUtils';

import { ContextCaptions } from './HighlightRuleDialog';

interface HighlightImportDialogProps {
  moduleT: UI.ModuleTranslator;
}

type Props = HighlightImportDialogProps & ModalRouteDecoratorChildProps;

interface Item extends ImportedHighlightRule {
  id: number;
  selected: boolean;
}

const MAX_RULES = 200;

const HighlightImportDialog: React.FC<Props> = ({ moduleT }) => {
  const { t, translate } = moduleT;
  const socket = useSocket();
  const sessionStoreApi = useSessionStoreApi();
  const fileInputId = React.useId();
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const getCurrentRules = () => sessionStoreApi.getState().highlightRules.rules;

  // The file contains private settings, it's only read by the browser
  const onFileSelected = async (evt: React.ChangeEvent<HTMLInputElement>) => {
    const file = evt.target.files?.[0];
    setItems(null);
    setError(null);
    if (!file) {
      return;
    }

    try {
      const importedRules = parseDesktopHighlightRules(await file.text());
      const addedRules = [...getCurrentRules()];
      setItems(
        importedRules.map((item, index) => {
          const { rule } = item;
          const exists = !!rule && addedRules.some((added) => isEqual(added, rule));
          if (rule && !exists) {
            addedRules.push(rule);
          }

          return {
            ...item,
            id: index,
            rule: exists ? null : rule,
            error: exists ? 'The rule exists already' : item.error,
            selected: !!rule && !exists,
          };
        }),
      );
    } catch (e) {
      setError(translate((e as Error).message));
    }
  };

  const onSelect = (id: number, selected: boolean) => {
    setItems(items!.map((item) => (item.id === id ? { ...item, selected } : item)));
  };

  const selectedRules = (items ?? []).flatMap(({ rule, selected }) =>
    rule && selected ? [rule] : [],
  );

  const onApprove = async () => {
    try {
      const rules = [...getCurrentRules(), ...selectedRules];
      if (rules.length > MAX_RULES) {
        throw new Error(
          t('tooManyRules', {
            defaultValue: 'There can be at most {{max}} rules',
            replace: { max: MAX_RULES },
          }),
        );
      }

      await HighlightRuleAPIActions.saveRules(rules, socket);
    } catch (e) {
      // Keep the dialog open
      setError((e as Error).message);
      throw e;
    }
  };

  const formatItem = ({ id, pattern, rule, error: itemError, selected }: Item) => (
    <tr key={id} className={rule ? undefined : 'disabled'}>
      <td className="collapsing">
        {!!rule && (
          <input
            type="checkbox"
            checked={selected}
            onChange={(evt) => onSelect(id, evt.target.checked)}
            aria-label={pattern}
          />
        )}
      </td>
      <td style={{ wordBreak: 'break-word' }}>
        {rule ? <HighlightRuleText rule={rule}>{pattern}</HighlightRuleText> : pattern}
      </td>
      <td>
        {rule
          ? rule.contexts
              .map((context: API.HighlightRuleContextEnum) =>
                translate(ContextCaptions[context]),
              )
              .join(', ')
          : translate(itemError!)}
      </td>
    </tr>
  );

  return (
    <RouteModal
      className="highlight-import-dialog"
      title={translate('Import rules')}
      onApprove={onApprove}
      approveCaption={translate('Import')}
      approveDisabled={!selectedRules.length}
      closable={false}
      icon={IconConstants.DOWNLOAD}
      dynamicHeight={true}
    >
      <div className="ui form">
        <div className="field">
          <label htmlFor={fileInputId}>
            {translate('Settings file of the desktop client (DCPlusPlus.xml)')}
          </label>
          <input
            id={fileInputId}
            type="file"
            accept=".xml"
            onChange={(evt) => {
              void onFileSelected(evt);
            }}
          />
        </div>
      </div>
      <p>
        {t(
          'importHelp',
          // eslint-disable-next-line max-len
          'The file is only read by your browser, and nothing else than the selected rules is saved. The rules are added after the existing ones.',
        )}
      </p>
      {!!error && <Message isError={true} title={error} />}
      {!!items &&
        (items.length ? (
          <table className="ui striped unstackable table">
            <tbody>{items.map(formatItem)}</tbody>
          </table>
        ) : (
          <Message title={translate('There are no highlight rules in the file')} />
        ))}
    </RouteModal>
  );
};

export default ModalRouteDecorator<HighlightImportDialogProps>(
  HighlightImportDialog,
  'import',
);
