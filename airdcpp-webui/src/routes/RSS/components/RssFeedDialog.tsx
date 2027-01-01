import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { NewRssFeedState } from '@/actions/ui/rss';
import Form, { FormSaveHandler } from '@/components/form/Form';
import RouteModal from '@/components/semantic/RouteModal';
import IconConstants from '@/constants/IconConstants';
import RssConstants from '@/constants/RssConstants';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import { createRssFeed, updateRssFeed } from '@/services/api/RssApi';
import { translateForm } from '@/utils/FormUtils';

const Fields: UI.FormFieldDefinition[] = [
  {
    key: 'name',
    title: 'Name',
    type: API.SettingTypeEnum.STRING,
  },
  {
    key: 'url',
    title: 'Address',
    type: API.SettingTypeEnum.URL,
    help: 'RSS and Atom feeds are supported',
  },
  {
    key: 'update_interval',
    title: 'Update interval (minutes)',
    type: API.SettingTypeEnum.NUMBER,
    default_value: 60,
    min: 10,
  },
  {
    key: 'enabled',
    title: 'Update automatically',
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
  },
];

interface RssFeedDialogProps {
  moduleT: UI.ModuleTranslator;
}

interface DataProps extends DataProviderDecoratorChildProps {
  feed?: API.RssFeed;
}

interface Entry
  extends
    Pick<API.RssFeedBase, 'name' | 'url' | 'update_interval' | 'enabled'>,
    UI.FormValueMap {}

type Props = RssFeedDialogProps & ModalRouteDecoratorChildProps;

const RssFeedDialog: React.FC<Props & DataProps> = ({
  feed,
  moduleT,
  location,
  socket,
}) => {
  const formRef = React.useRef<Form<Entry>>(null);
  const definitions = React.useMemo(() => translateForm(Fields, moduleT), []);

  const sourceValue = React.useMemo<Entry | undefined>(() => {
    if (feed) {
      const { name, url, update_interval, enabled } = feed;
      return { name, url, update_interval, enabled };
    }

    const source = (location.state as NewRssFeedState | null)?.source;
    return !source
      ? undefined
      : { name: '', url: '', update_interval: 60, enabled: true, ...source };
  }, []);

  const onSave: FormSaveHandler<Entry> = async (changedFields, allFields) => {
    if (feed) {
      await updateRssFeed(feed, changedFields, socket);
    } else {
      // Default values aren't included in the changed fields
      await createRssFeed(allFields, socket);
    }
  };

  return (
    <RouteModal
      className="rss-feed"
      title={moduleT.translate(feed ? 'Edit feed' : 'Add feed')}
      onApprove={() => formRef.current!.save()}
      closable={false}
      icon={IconConstants.RSS}
    >
      <Form<Entry>
        ref={formRef}
        onSave={onSave}
        fieldDefinitions={definitions}
        sourceValue={sourceValue}
      />
    </RouteModal>
  );
};

export default ModalRouteDecorator<RssFeedDialogProps>(
  DataProviderDecorator<Props, DataProps>(RssFeedDialog, {
    urls: {
      feed: ({ params }, socket) => {
        if (!params.feedId) {
          return Promise.resolve(undefined);
        }

        return socket.get(`${RssConstants.FEEDS_URL}/${params.feedId}`);
      },
    },
  }),
  'edit/:feedId?',
);
