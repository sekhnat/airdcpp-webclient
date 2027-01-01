import * as React from 'react';
import { useTranslation } from 'react-i18next';

import * as UI from '@/types/ui';

import TabbedPage from '@/components/tabbed-page';
import { getModuleT } from '@/utils/TranslationUtils';

import FinishedUploads from './FinishedUploads';
import WaitingUploads from './WaitingUploads';

const UploadQueue: React.FC = () => {
  const { t } = useTranslation();
  const moduleT = React.useMemo(() => getModuleT(t, UI.Modules.UPLOAD_QUEUE), [t]);
  const { translate } = moduleT;
  return (
    <TabbedPage
      url="/upload-queue"
      tabs={[
        {
          title: translate('Waiting'),
          path: '',
          element: <WaitingUploads moduleT={moduleT} />,
        },
        {
          title: translate('Finished'),
          path: 'finished',
          element: <FinishedUploads moduleT={moduleT} />,
        },
      ]}
    />
  );
};

export default UploadQueue;
