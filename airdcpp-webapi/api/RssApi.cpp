/*
* Copyright (C) 2011-2024 AirDC++ Project
*
* This program is free software; you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation; either version 3 of the License, or
* (at your option) any later version.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program; if not, write to the Free Software
* Foundation, Inc., 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA.
*/

#include "stdinc.h"

#ifdef HAVE_CORE_MODULES

#include <api/RssApi.h>

#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/modules/AutoSearchManager.h>
#include <airdcpp/queue/Bundle.h>
#include <airdcpp/queue/QueueManager.h>


namespace webserver {
	constexpr auto MIN_UPDATE_INTERVAL = 10;
	constexpr auto DEFAULT_UPDATE_INTERVAL = 60;

	RssApi::RssApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::RSS_VIEW),
		feedView("rss_feed_view", this, RssFeedUtils::propertyHandler, [] { return RSSManager::getInstance()->getFeeds(); }),
		entryView("rss_entry_view", this, RssEntryUtils::propertyHandler, getEntries)
	{
		createSubscriptions({
			"rss_feed_added",
			"rss_feed_updated",
			"rss_feed_removed",
			"rss_entry_added"
		});

		METHOD_HANDLER(Access::RSS_VIEW, METHOD_GET,	(EXACT_PARAM("feeds")),													RssApi::handleGetFeeds);
		METHOD_HANDLER(Access::RSS_EDIT, METHOD_POST,	(EXACT_PARAM("feeds")),													RssApi::handleAddFeed);
		METHOD_HANDLER(Access::RSS_VIEW, METHOD_GET,	(EXACT_PARAM("feeds"), TOKEN_PARAM),									RssApi::handleGetFeed);
		METHOD_HANDLER(Access::RSS_EDIT, METHOD_PATCH,	(EXACT_PARAM("feeds"), TOKEN_PARAM),									RssApi::handleUpdateFeed);
		METHOD_HANDLER(Access::RSS_EDIT, METHOD_DELETE,	(EXACT_PARAM("feeds"), TOKEN_PARAM),									RssApi::handleRemoveFeed);

		METHOD_HANDLER(Access::RSS_EDIT, METHOD_POST,	(EXACT_PARAM("feeds"), TOKEN_PARAM, EXACT_PARAM("refresh")),			RssApi::handleRefreshFeed);
		METHOD_HANDLER(Access::RSS_EDIT, METHOD_POST,	(EXACT_PARAM("feeds"), TOKEN_PARAM, EXACT_PARAM("match_filters")),		RssApi::handleMatchFilters);
		METHOD_HANDLER(Access::RSS_EDIT, METHOD_DELETE,	(EXACT_PARAM("feeds"), TOKEN_PARAM, EXACT_PARAM("entries")),			RssApi::handleClearEntries);

		METHOD_HANDLER(Access::RSS_VIEW, METHOD_GET,	(EXACT_PARAM("entries"), RANGE_MAX_PARAM),								RssApi::handleGetEntries);
		METHOD_HANDLER(Access::RSS_VIEW, METHOD_GET,	(EXACT_PARAM("feeds"), TOKEN_PARAM, EXACT_PARAM("entries"), RANGE_MAX_PARAM),	RssApi::handleGetFeedEntries);

		RSSManager::getInstance()->addListener(this);
		AutoSearchManager::getInstance()->addListener(this);
		QueueManager::getInstance()->addListener(this);
	}

	RssApi::~RssApi() {
		QueueManager::getInstance()->removeListener(this);
		AutoSearchManager::getInstance()->removeListener(this);
		RSSManager::getInstance()->removeListener(this);
	}

	json RssApi::serializeFeed(const RSSPtr& aFeed) noexcept {
		return Serializer::serializeItem(aFeed, RssFeedUtils::propertyHandler);
	}

	vector<RSSDataPtr> RssApi::getEntries() noexcept {
		vector<RSSDataPtr> ret;
		for (const auto& feed : RSSManager::getInstance()->getFeeds()) {
			ranges::copy(RSSManager::getInstance()->getFeedEntries(feed), back_inserter(ret));
		}

		return ret;
	}

	json RssApi::serializeEntries(vector<RSSDataPtr>&& aEntries, int aMaxCount) noexcept {
		ranges::sort(aEntries, [](const RSSDataPtr& a, const RSSDataPtr& b) {
			return RssEntryUtils::getTime(a) > RssEntryUtils::getTime(b);
		});

		if (static_cast<int>(aEntries.size()) > aMaxCount) {
			aEntries.resize(aMaxCount);
		}

		return Serializer::serializeItemList(RssEntryUtils::propertyHandler, aEntries);
	}

	RSSPtr RssApi::parseFeedParam(ApiRequest& aRequest) {
		const auto token = aRequest.getTokenParam();
		auto feed = RSSManager::getInstance()->getFeedByToken(static_cast<int>(token));
		if (!feed) {
			throw RequestException(http::status::not_found, "RSS feed " + Util::toString(token) + " was not found");
		}

		return feed;
	}

	void RssApi::updateFeed(RSSPtr& aFeed, const json& aJson, bool aIsNew) {
		auto manager = RSSManager::getInstance();

		// Validate everything first
		const auto oldUrl = RssFeedUtils::getStringInfo(aFeed, RssFeedUtils::PROP_URL);

		const auto name = aIsNew || aJson.contains("name") ? JsonUtil::getField<string>("name", aJson, false) : RssFeedUtils::getStringInfo(aFeed, RssFeedUtils::PROP_NAME);
		if (const auto feed = manager->getFeedByName(name); feed && feed != aFeed) {
			JsonUtil::throwError("name", JsonException::ERROR_EXISTS, STRING(ITEM_NAME_EXISTS));
		}

		const auto url = aIsNew || aJson.contains("url") ? JsonUtil::getField<string>("url", aJson, false) : oldUrl;
		if (!url.starts_with("http://") && !url.starts_with("https://")) {
			JsonUtil::throwError("url", JsonException::ERROR_INVALID, "The address must start with http:// or https://");
		}

		if (const auto feed = manager->getFeedByUrl(url); feed && feed != aFeed) {
			JsonUtil::throwError("url", JsonException::ERROR_EXISTS, STRING(ITEM_URL_EXISTS));
		}

		const auto updateInterval = JsonUtil::getRangeFieldDefault<int>(
			"update_interval", aJson,
			aIsNew ? DEFAULT_UPDATE_INTERVAL : static_cast<int>(RssFeedUtils::getNumericInfo(aFeed, RssFeedUtils::PROP_UPDATE_INTERVAL)),
			MIN_UPDATE_INTERVAL
		);

		const auto enabled = JsonUtil::getOptionalFieldDefault<bool>("enabled", aJson, aIsNew || RssFeedUtils::getNumericInfo(aFeed, RssFeedUtils::PROP_ENABLED) > 0);

		if (const auto& filtersJson = JsonUtil::getOptionalArrayField("filters", aJson); !filtersJson.is_null()) {
			const auto currentFilters = [&] {
				Lock l(manager->getCS());
				return aFeed->getRssFilterList();
			}();

			vector<RSSFilter> filters;
			for (const auto& filterJson : filtersJson) {
				try {
					filters.push_back(RssFeedUtils::parseFilter(filterJson, currentFilters));
				} catch (const JsonException& e) {
					const auto position = Util::toString(filters.size() + 1);
					JsonUtil::throwError("filters", e.getType(), "Filter " + position + " (" + e.getField() + "): " + e.what());
				}
			}

			manager->updateFilterList(aFeed, filters);
		}

		manager->updateFeedItem(aFeed, url, name, updateInterval, enabled);
		manager->save();

		if (enabled && url != oldUrl) {
			manager->downloadFeed(aFeed);
		}
	}

	api_return RssApi::handleGetFeeds(ApiRequest& aRequest) {
		aRequest.setResponseBody(Serializer::serializeItemList(RssFeedUtils::propertyHandler, RSSManager::getInstance()->getFeeds()));
		return http::status::ok;
	}

	api_return RssApi::handleAddFeed(ApiRequest& aRequest) {
		auto feed = std::make_shared<RSS>();
		updateFeed(feed, aRequest.getRequestBody(), true);

		aRequest.setResponseBody(serializeFeed(feed));
		return http::status::ok;
	}

	api_return RssApi::handleGetFeed(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeFeed(parseFeedParam(aRequest)));
		return http::status::ok;
	}

	api_return RssApi::handleUpdateFeed(ApiRequest& aRequest) {
		auto feed = parseFeedParam(aRequest);
		updateFeed(feed, aRequest.getRequestBody(), false);

		aRequest.setResponseBody(serializeFeed(feed));
		return http::status::ok;
	}

	api_return RssApi::handleRemoveFeed(ApiRequest& aRequest) {
		RSSManager::getInstance()->removeFeedItem(parseFeedParam(aRequest));
		RSSManager::getInstance()->save();
		return http::status::no_content;
	}

	api_return RssApi::handleRefreshFeed(ApiRequest& aRequest) {
		RSSManager::getInstance()->downloadFeed(parseFeedParam(aRequest), true);
		return http::status::no_content;
	}

	api_return RssApi::handleMatchFilters(ApiRequest& aRequest) {
		RSSManager::getInstance()->matchFilters(parseFeedParam(aRequest));
		return http::status::no_content;
	}

	api_return RssApi::handleClearEntries(ApiRequest& aRequest) {
		RSSManager::getInstance()->clearRSSData(parseFeedParam(aRequest));
		return http::status::no_content;
	}

	api_return RssApi::handleGetEntries(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeEntries(getEntries(), aRequest.getRangeParam(MAX_COUNT)));
		return http::status::ok;
	}

	api_return RssApi::handleGetFeedEntries(ApiRequest& aRequest) {
		const auto feed = parseFeedParam(aRequest);
		aRequest.setResponseBody(serializeEntries(RSSManager::getInstance()->getFeedEntries(feed), aRequest.getRangeParam(MAX_COUNT)));
		return http::status::ok;
	}

	void RssApi::onFeedUpdated(const RSSPtr& aFeed) noexcept {
		feedView.onItemUpdated(aFeed, toPropertyIdSet(RssFeedUtils::properties));
		maybeSend("rss_feed_updated", [&] { return serializeFeed(aFeed); });
	}

	void RssApi::onTitleUpdated(const string& aTitle, const PropertyIdSet& aUpdatedProperties) noexcept {
		if (!entryView.isActive()) {
			return;
		}

		for (const auto& entry : RSSManager::getInstance()->getEntriesByTitle(aTitle)) {
			entryView.onItemUpdated(entry, aUpdatedProperties);
		}
	}

	void RssApi::on(RSSManagerListener::RSSDataAdded, const RSSDataPtr& aData) noexcept {
		entryView.onItemAdded(aData);
		maybeSend("rss_entry_added", [&] {
			return Serializer::serializeItem(aData, RssEntryUtils::propertyHandler);
		});
	}

	void RssApi::on(RSSManagerListener::RSSDataRemoved, const RSSDataPtr& aData) noexcept {
		entryView.onItemRemoved(aData);
	}

	void RssApi::on(RSSManagerListener::RSSDataCleared, const RSSPtr& aFeed) noexcept {
		if (entryView.isActive()) {
			entryView.resetItems();
		}

		onFeedUpdated(aFeed);
	}

	void RssApi::on(RSSManagerListener::RSSFeedAdded, const RSSPtr& aFeed) noexcept {
		feedView.onItemAdded(aFeed);
		maybeSend("rss_feed_added", [&] { return serializeFeed(aFeed); });
	}

	void RssApi::on(RSSManagerListener::RSSFeedRemoved, const RSSPtr& aFeed) noexcept {
		feedView.onItemRemoved(aFeed);
		for (const auto& entry : RSSManager::getInstance()->getFeedEntries(aFeed)) {
			entryView.onItemRemoved(entry);
		}

		maybeSend("rss_feed_removed", [&] { return serializeFeed(aFeed); });
	}

	void RssApi::on(RSSManagerListener::RSSFeedChanged, const RSSPtr& aFeed) noexcept {
		onFeedUpdated(aFeed);

		// The name may have been changed
		if (entryView.isActive()) {
			entryView.onItemsUpdated(RSSManager::getInstance()->getFeedEntries(aFeed), { RssEntryUtils::PROP_FEED });
		}
	}

	void RssApi::on(RSSManagerListener::RSSFeedUpdated, const RSSPtr& aFeed) noexcept {
		onFeedUpdated(aFeed);
	}

	void RssApi::on(AutoSearchManagerListener::ItemAdded, const AutoSearchPtr& aItem) noexcept {
		onTitleUpdated(AutoSearchUtils::getStringInfo(aItem, AutoSearchUtils::PROP_SEARCH_STRING), { RssEntryUtils::PROP_AUTO_SEARCH });
	}

	void RssApi::on(AutoSearchManagerListener::ItemRemoved, const AutoSearchPtr& aItem) noexcept {
		onTitleUpdated(AutoSearchUtils::getStringInfo(aItem, AutoSearchUtils::PROP_SEARCH_STRING), { RssEntryUtils::PROP_AUTO_SEARCH });
	}

	void RssApi::on(QueueManagerListener::BundleAdded, const BundlePtr& aBundle) noexcept {
		onTitleUpdated(aBundle->getName(), { RssEntryUtils::PROP_DUPE });
	}

	void RssApi::on(QueueManagerListener::BundleRemoved, const BundlePtr& aBundle) noexcept {
		onTitleUpdated(aBundle->getName(), { RssEntryUtils::PROP_DUPE });
	}

	void RssApi::on(QueueManagerListener::BundleStatusChanged, const BundlePtr& aBundle) noexcept {
		onTitleUpdated(aBundle->getName(), { RssEntryUtils::PROP_DUPE });
	}
}

#endif // HAVE_CORE_MODULES
