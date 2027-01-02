import * as React from 'react';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

const Entry = [
  'allow_slow_overlap',
  'finished_remove_exit',
  'use_partial_sharing',
  'recent_bundle_hours',
  'keep_filelists',
];

const SegmentsEntry = [
  'segmented_downloads',
  'min_segment_size',
  'segments_manual',
  'segments_max',
];

const BufferEntry = ['socket_read_buffer', 'socket_write_buffer', 'buffer_size'];

const CompressionEntry = ['compress_transfers', 'max_compression'];

const Help = {
  recent_bundle_hours:
    'Sources for recent bundles are searched for more often (0 = disabled)',
  keep_filelists:
    'The downloaded filelists of other users are deleted only when the application is closed',
  segments_manual: 'The number of segments is based on the file size by default',
  segments_max: 'Only used for files that are added in the queue later',
};

const DownloadOptionsPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const { translate } = moduleT;
  const onFieldSetting = getSettingFieldHandler(moduleT, {
    help: Help,
    disabled: {
      min_segment_size: ({ segmented_downloads }) => !segmented_downloads,
      segments_manual: ({ segmented_downloads }) => !segmented_downloads,
      segments_max: ({ segmented_downloads, segments_manual }) =>
        !segmented_downloads || !segments_manual,
    },
  });

  return (
    <div>
      <RemoteSettingForm keys={Entry} onFieldSetting={onFieldSetting} />
      <RemoteSettingForm
        keys={SegmentsEntry}
        onFieldSetting={onFieldSetting}
        title={translate('Segments')}
      />
      <RemoteSettingForm keys={CompressionEntry} title={translate('Compression')} />
      <RemoteSettingForm keys={BufferEntry} title={translate('Buffers')} />
    </div>
  );
};

export default DownloadOptionsPage;
