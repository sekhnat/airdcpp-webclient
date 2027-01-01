const MODULE_URL = 'rss';

export default {
  MODULE_URL: MODULE_URL,
  FEEDS_URL: `${MODULE_URL}/feeds`,
  ENTRIES_URL: `${MODULE_URL}/entries`,

  FEED_ADDED: 'rss_feed_added',
  FEED_UPDATED: 'rss_feed_updated',
  FEED_REMOVED: 'rss_feed_removed',

  FEED_VIEW_ID: 'rss_feed',
  ENTRY_VIEW_ID: 'rss_entry',
};
