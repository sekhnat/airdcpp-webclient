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

#include <api/RssUtils.h>

#include <api/AutoSearchUtils.h>
#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/modules/AutoSearchManager.h>
#include <airdcpp/util/DupeUtil.h>


namespace webserver {
	// FEEDS
	const PropertyList RssFeedUtils::properties = {
		{ PROP_NAME, "name", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_URL, "url", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_ENABLED, "enabled", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_UPDATE_INTERVAL, "update_interval", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_LAST_UPDATE, "last_update", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_LAST_ERROR, "last_error", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_ENTRY_COUNT, "entry_count", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_FILTERS, "filters", TYPE_LIST_NUMERIC, SERIALIZE_CUSTOM, SORT_CUSTOM },
	};

	const PropertyItemHandler<RSSPtr> RssFeedUtils::propertyHandler = {
		properties,
		RssFeedUtils::getStringInfo, RssFeedUtils::getNumericInfo, RssFeedUtils::compareItems, RssFeedUtils::serializeProperty
	};

	constexpr auto FILTER_DOWNLOAD = "download";
	constexpr auto FILTER_REMOVE = "remove";
	constexpr auto FILTER_ADD_AUTO_SEARCH = "add_auto_search";

	json RssFeedUtils::serializeFilter(const RSSFilter& aFilter) noexcept {
		const auto action = aFilter.getFilterAction();
		return {
			{ "pattern", aFilter.getFilterPattern() },
			{ "match_method", AutoSearchUtils::serializeMatchMethod(aFilter.getMethod()) },
			{ "action", action == RSSFilter::REMOVE ? FILTER_REMOVE : action == RSSFilter::ADD_AUTOSEARCH ? FILTER_ADD_AUTO_SEARCH : FILTER_DOWNLOAD },
			{ "target", aFilter.getDownloadTarget() },
			{ "group", aFilter.getAutosearchGroup() },
			{ "expire_days", aFilter.getExpireDays() },
			{ "skip_dupes", aFilter.skipDupes },
			{ "exact_match", aFilter.getAsExactMatch() },
			{ "format_time", aFilter.getFormatTimeParams() },
		};
	}

	RSSFilter RssFeedUtils::parseFilter(const json& aJson, const vector<RSSFilter>& aCurrentFilters) {
		const auto pattern = JsonUtil::getField<string>("pattern", aJson, false);
		const auto method = AutoSearchUtils::parseMatchMethod("match_method", JsonUtil::getOptionalFieldDefault<string>("match_method", aJson, "partial"));
		AutoSearchUtils::validatePattern("pattern", pattern, method);

		auto action = RSSFilter::DOWNLOAD;
		const auto actionId = JsonUtil::getOptionalFieldDefault<string>("action", aJson, FILTER_DOWNLOAD);
		if (actionId == FILTER_REMOVE) {
			action = RSSFilter::REMOVE;
		} else if (actionId == FILTER_ADD_AUTO_SEARCH) {
			action = RSSFilter::ADD_AUTOSEARCH;
		} else if (actionId != FILTER_DOWNLOAD) {
			JsonUtil::throwError("action", JsonException::ERROR_INVALID, "Invalid value " + actionId);
		}

		const auto group = AutoSearchUtils::parseOptionalString("group", aJson).value_or(Util::emptyString);
		const auto isCurrentGroup = ranges::any_of(aCurrentFilters, [&](const RSSFilter& aFilter) { return aFilter.getAutosearchGroup() == group; });
		if (!group.empty() && !isCurrentGroup && !AutoSearchManager::getInstance()->hasGroup(group)) {
			JsonUtil::throwError("group", JsonException::ERROR_INVALID, "The group doesn't exist");
		}

		return RSSFilter(
			pattern,
			AutoSearchUtils::parseTargetDirectory("target", AutoSearchUtils::parseOptionalString("target", aJson).value_or(Util::emptyString)),
			method,
			group,
			JsonUtil::getOptionalFieldDefault<bool>("skip_dupes", aJson, true),
			action,
			JsonUtil::getRangeFieldDefault<int>("expire_days", aJson, 3, 0, 10000),
			JsonUtil::getOptionalFieldDefault<bool>("format_time", aJson, false),
			JsonUtil::getOptionalFieldDefault<bool>("exact_match", aJson, true)
		);
	}

	json RssFeedUtils::serializeProperty(const RSSPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_FILTERS: {
				Lock l(RSSManager::getInstance()->getCS());
				return Serializer::serializeList(aItem->getRssFilterList(), serializeFilter);
			}
		}

		dcassert(0);
		return nullptr;
	}

	int RssFeedUtils::compareItems(const RSSPtr& a, const RSSPtr& b, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_FILTERS: {
				Lock l(RSSManager::getInstance()->getCS());
				return compare(a->getRssFilterList().size(), b->getRssFilterList().size());
			}
		}

		dcassert(0);
		return 0;
	}

	std::string RssFeedUtils::getStringInfo(const RSSPtr& aItem, int aPropertyName) noexcept {
		Lock l(RSSManager::getInstance()->getCS());
		switch (aPropertyName) {
			case PROP_NAME: return aItem->getFeedName();
			case PROP_URL: return aItem->getUrl();
			case PROP_LAST_ERROR: return aItem->getLastError();
			default: dcassert(0); return Util::emptyString;
		}
	}

	double RssFeedUtils::getNumericInfo(const RSSPtr& aItem, int aPropertyName) noexcept {
		Lock l(RSSManager::getInstance()->getCS());
		switch (aPropertyName) {
			case PROP_ENABLED: return (double)aItem->getEnable();
			case PROP_UPDATE_INTERVAL: return (double)aItem->getUpdateInterval();
			case PROP_LAST_UPDATE: return (double)aItem->getLastUpdate();
			case PROP_ENTRY_COUNT: return (double)aItem->getFeedData().size();
			case PROP_FILTERS: return (double)aItem->getRssFilterList().size();
			default: dcassert(0); return 0;
		}
	}


	// ENTRIES
	const PropertyList RssEntryUtils::properties = {
		{ PROP_TITLE, "title", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_LINK, "link", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_TIME, "time", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_TIME_ADDED, "time_added", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_FEED, "feed", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_FEED_ID, "feed_id", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_DUPE, "dupe", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_AUTO_SEARCH, "auto_search", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
	};

	const PropertyItemHandler<RSSDataPtr> RssEntryUtils::propertyHandler = {
		properties,
		RssEntryUtils::getStringInfo, RssEntryUtils::getNumericInfo, RssEntryUtils::compareItems, RssEntryUtils::serializeProperty
	};

	DupeType RssEntryUtils::getDupe(const RSSDataPtr& aItem) noexcept {
		if (!DupeUtil::isRelease(aItem->getTitle())) {
			return DUPE_NONE;
		}

		return DupeUtil::checkAdcDirectoryDupe(aItem->getTitle(), 0);
	}

	time_t RssEntryUtils::getTime(const RSSDataPtr& aItem) noexcept {
		return aItem->getPubTime() > 0 ? aItem->getPubTime() : aItem->getDateAdded();
	}

	json RssEntryUtils::serializeProperty(const RSSDataPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_DUPE: return Serializer::serializeDirectoryDupe(getDupe(aItem), aItem->getTitle());
		}

		dcassert(0);
		return nullptr;
	}

	int RssEntryUtils::compareItems(const RSSDataPtr&, const RSSDataPtr&, int) noexcept {
		dcassert(0);
		return 0;
	}

	std::string RssEntryUtils::getStringInfo(const RSSDataPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_TITLE: return aItem->getTitle();
			case PROP_LINK: return aItem->getLink();
			case PROP_FEED: return RssFeedUtils::getStringInfo(aItem->getFeed(), RssFeedUtils::PROP_NAME);
			default: dcassert(0); return Util::emptyString;
		}
	}

	double RssEntryUtils::getNumericInfo(const RSSDataPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_TIME: return (double)getTime(aItem);
			case PROP_TIME_ADDED: return (double)aItem->getDateAdded();
			case PROP_FEED_ID: return (double)aItem->getFeed()->getToken();
			case PROP_DUPE: return (double)getDupe(aItem);
			case PROP_AUTO_SEARCH: return (double)!AutoSearchManager::getInstance()->getSearchesByString(aItem->getTitle()).empty();
			default: dcassert(0); return 0;
		}
	}
}

#endif // HAVE_CORE_MODULES
