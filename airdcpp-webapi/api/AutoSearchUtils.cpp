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

#include <api/AutoSearchUtils.h>

#include <api/common/Deserializer.h>
#include <api/common/FileSearchParser.h>
#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/core/io/File.h>
#include <airdcpp/modules/AutoSearchManager.h>
#include <airdcpp/queue/Bundle.h>
#include <airdcpp/search/SearchManager.h>
#include <airdcpp/search/SearchTypes.h>
#include <airdcpp/util/PathUtil.h>

#include <boost/regex.hpp>


namespace webserver {
	const PropertyList AutoSearchUtils::properties = {
		{ PROP_DISPLAY_NAME, "display_name", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_SEARCH_STRING, "search_string", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_ENABLED, "enabled", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_FILE_TYPE, "file_type", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_ACTION, "action", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_TARGET, "target", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_REMOVE_AFTER_HIT, "remove_after_hit", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_EXPIRE_TIME, "expire_time", TYPE_TIME, SERIALIZE_NUMERIC, SORT_CUSTOM },
		{ PROP_GROUP, "group", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },

		{ PROP_STATUS, "status", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_CUSTOM },
		{ PROP_LAST_SEARCH, "last_search", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_TIME_ADDED, "time_added", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_PRIORITY, "priority", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_CUSTOM },
		{ PROP_LAST_ERROR, "last_error", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_BUNDLES, "bundles", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },

		{ PROP_MATCH_METHOD, "match_method", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_MATCH_PATTERN, "match_pattern", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_MATCH_FULL_PATH, "match_full_path", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_EXCLUDED, "excluded", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_USER_PATTERN, "user_pattern", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_USER_EXCLUDE, "user_exclude", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_CHECK_QUEUED, "check_queued", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_CHECK_SHARED, "check_shared", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },

		{ PROP_SEARCH_DAYS, "search_days", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_START_TIME, "start_time", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_END_TIME, "end_time", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },

		{ PROP_USE_PARAMS, "use_params", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_CURRENT_NUMBER, "current_number", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_MAX_NUMBER, "max_number", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_NUMBER_LENGTH, "number_length", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
	};

	const PropertyItemHandler<AutoSearchPtr> AutoSearchUtils::propertyHandler = {
		properties,
		AutoSearchUtils::getStringInfo, AutoSearchUtils::getNumericInfo, AutoSearchUtils::compareItems, AutoSearchUtils::serializeProperty
	};

	static const vector<pair<string, AutoSearch::ActionType>> actionIds = {
		{ "download", AutoSearch::ACTION_DOWNLOAD },
		{ "queue", AutoSearch::ACTION_QUEUE },
		{ "report", AutoSearch::ACTION_REPORT },
	};

	static const vector<pair<string, StringMatch::Method>> methodIds = {
		{ "partial", StringMatch::PARTIAL },
		{ "regex", StringMatch::REGEX },
		{ "wildcard", StringMatch::WILDCARD },
		{ "exact", StringMatch::EXACT },
	};

	template<typename T>
	static string serializeId(const vector<pair<string, T>>& aIds, T aValue) noexcept {
		const auto i = ranges::find_if(aIds, [&](const auto& aItem) { return aItem.second == aValue; });
		return i != aIds.end() ? i->first : aIds.front().first;
	}

	template<typename T>
	static T parseId(const vector<pair<string, T>>& aIds, const string& aFieldName, const string& aId) {
		const auto i = ranges::find_if(aIds, [&](const auto& aItem) { return aItem.first == aId; });
		if (i == aIds.end()) {
			JsonUtil::throwError(aFieldName, JsonException::ERROR_INVALID, "Invalid value " + aId);
		}

		return i->second;
	}

	static string getStatusId(AutoSearch::Status aStatus) noexcept {
		switch (aStatus) {
			case AutoSearch::STATUS_DISABLED: return "disabled";
			case AutoSearch::STATUS_EXPIRED: return "expired";
			case AutoSearch::STATUS_MANUAL: return "manual";
			case AutoSearch::STATUS_SEARCHING: return "searching";
			case AutoSearch::STATUS_COLLECTING: return "collecting";
			case AutoSearch::STATUS_WAITING: return "waiting";
			case AutoSearch::STATUS_POSTSEARCH: return "post_search";
			case AutoSearch::STATUS_QUEUED_OK: return "queued";
			case AutoSearch::STATUS_FAILED_MISSING: return "files_missing";
			case AutoSearch::STATUS_FAILED_EXTRAS: return "sharing_failed";
		}

		dcassert(0);
		return Util::emptyString;
	}

	// The items may be changed by other threads at any time
	static auto lockItems() noexcept {
		return RLock(AutoSearchManager::getInstance()->getCS());
	}

	static string formatTime(const SearchTime& aTime) noexcept {
		const auto time = SearchTime(aTime).toString();
		return time.substr(0, 2) + ":" + time.substr(2);
	}

	// The search string is used by default
	static bool hasCustomPattern(const AutoSearch& aItem) noexcept {
		return !aItem.getMatcherString().empty() && aItem.getMatcherString() != aItem.getSearchString();
	}

	string AutoSearchUtils::serializeMatchMethod(StringMatch::Method aMethod) noexcept {
		return serializeId(methodIds, aMethod);
	}

	StringMatch::Method AutoSearchUtils::parseMatchMethod(const string& aFieldName, const string& aId) {
		return parseId(methodIds, aFieldName, aId);
	}

	json AutoSearchUtils::serializeBundles(const AutoSearchPtr& aItem) noexcept {
		BundleList bundles;
		AutoSearch::FinishedPathMap finishedPaths;
		AutoSearchManager::getInstance()->getMenuInfo(aItem, bundles, finishedPaths);

		auto queued = json::array();
		for (const auto& bundle : bundles) {
			queued.push_back({
				{ "id", bundle->getToken() },
				{ "name", bundle->getName() },
				{ "target", bundle->getTarget() },
			});
		}

		auto finished = json::array();
		for (const auto& [path, time] : finishedPaths) {
			finished.push_back({
				{ "path", path },
				{ "time_finished", time },
			});
		}

		return {
			{ "str", bundles.empty() && finishedPaths.empty() ? Util::emptyString : AutoSearchManager::getInstance()->getBundleStatuses(aItem) },
			{ "queued", queued },
			{ "finished", finished },
		};
	}

	json AutoSearchUtils::serializeProperty(const AutoSearchPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_FILE_TYPE: {
				string typeId;
				{
					auto l = lockItems();
					typeId = aItem->getFileType();
				}

				return {
					{ "id", FileSearchParser::serializeSearchType(typeId) },
					{ "str", getStringInfo(aItem, PROP_FILE_TYPE) },
				};
			}
			case PROP_STATUS: {
				auto l = lockItems();
				return {
					{ "id", getStatusId(aItem->getStatus()) },
					{ "str", aItem->getSearchingStatus() },
				};
			}
			case PROP_PRIORITY: {
				auto l = lockItems();
				return Serializer::serializePriorityId(aItem->getPriority());
			}
			case PROP_BUNDLES: return serializeBundles(aItem);
			case PROP_SEARCH_DAYS: {
				auto ret = json::array();

				auto l = lockItems();
				for (size_t day = 0; day < aItem->searchDays.size(); day++) {
					if (aItem->searchDays[day]) {
						ret.push_back(day);
					}
				}

				return ret;
			}
		}

		dcassert(0);
		return nullptr;
	}

	int AutoSearchUtils::compareItems(const AutoSearchPtr& a, const AutoSearchPtr& b, int aPropertyName) noexcept {
		auto l = lockItems();
		switch (aPropertyName) {
			case PROP_STATUS: return compare(a->getStatus(), b->getStatus());
			case PROP_PRIORITY: return compare(a->getPriority(), b->getPriority());
			case PROP_EXPIRE_TIME: {
				// Items that never expire are the last ones
				if ((a->getExpireTime() > 0) != (b->getExpireTime() > 0)) {
					return a->getExpireTime() > 0 ? -1 : 1;
				}

				return compare(a->getExpireTime(), b->getExpireTime());
			}
		}

		dcassert(0);
		return 0;
	}

	std::string AutoSearchUtils::getStringInfo(const AutoSearchPtr& aItem, int aPropertyName) noexcept {
		// Uses the lock itself
		if (aPropertyName == PROP_BUNDLES) {
			return AutoSearchManager::getInstance()->getBundleStatuses(aItem);
		}

		auto l = lockItems();
		switch (aPropertyName) {
			case PROP_DISPLAY_NAME: return aItem->getDisplayName();
			case PROP_SEARCH_STRING: return aItem->getSearchString();
			case PROP_FILE_TYPE: return aItem->getDisplayType();
			case PROP_ACTION: return serializeId(actionIds, aItem->getAction());
			case PROP_TARGET: return aItem->getTarget();
			case PROP_GROUP: return aItem->getGroup();
			case PROP_STATUS: return aItem->getSearchingStatus();
			case PROP_PRIORITY: return Util::formatPriority(aItem->getPriority());
			case PROP_LAST_ERROR: return aItem->getLastError();
			case PROP_MATCH_METHOD: return serializeMatchMethod(aItem->getMethod());
			case PROP_MATCH_PATTERN: return hasCustomPattern(*aItem) ? aItem->getMatcherString() : Util::emptyString;
			case PROP_EXCLUDED: return aItem->getExcludedString();
			case PROP_USER_PATTERN: return aItem->getNickPattern();
			case PROP_SEARCH_DAYS: return aItem->searchDays.to_string();
			case PROP_START_TIME: return formatTime(aItem->startTime);
			case PROP_END_TIME: return formatTime(aItem->endTime);
			default: dcassert(0); return Util::emptyString;
		}
	}

	double AutoSearchUtils::getNumericInfo(const AutoSearchPtr& aItem, int aPropertyName) noexcept {
		auto l = lockItems();
		switch (aPropertyName) {
			case PROP_ENABLED: return (double)aItem->getEnabled();
			case PROP_REMOVE_AFTER_HIT: return (double)aItem->getRemove();
			case PROP_EXPIRE_TIME: return (double)aItem->getExpireTime();
			case PROP_LAST_SEARCH: return (double)aItem->getLastSearch();
			case PROP_TIME_ADDED: return (double)aItem->getTimeAdded();
			case PROP_MATCH_FULL_PATH: return (double)aItem->getMatchFullPath();
			case PROP_USER_EXCLUDE: return (double)aItem->getUserMatcherExclude();
			case PROP_CHECK_QUEUED: return (double)aItem->getCheckAlreadyQueued();
			case PROP_CHECK_SHARED: return (double)aItem->getCheckAlreadyShared();
			case PROP_USE_PARAMS: return (double)aItem->getUseParams();
			case PROP_CURRENT_NUMBER: return (double)aItem->getCurNumber();
			case PROP_MAX_NUMBER: return (double)aItem->getMaxNumber();
			case PROP_NUMBER_LENGTH: return (double)aItem->getNumberLen();
			default: dcassert(0); return 0;
		}
	}

	optional<string> AutoSearchUtils::parseOptionalString(const string& aFieldName, const json& aJson) {
		const auto i = aJson.find(aFieldName);
		if (i == aJson.end()) {
			return nullopt;
		}

		return i->is_null() ? Util::emptyString : JsonUtil::parseValue<string>(aFieldName, *i);
	}

	string AutoSearchUtils::parseTargetDirectory(const string& aFieldName, const string& aPath) {
		const auto path = PathUtil::validateDirectoryPath(aPath);
		if (!path.empty() && !File::isAbsolutePath(path)) {
			JsonUtil::throwError(aFieldName, JsonException::ERROR_INVALID, "The path must be absolute");
		}

		return path;
	}

	void AutoSearchUtils::validatePattern(const string& aFieldName, const string& aPattern, StringMatch::Method aMethod) {
		StringMatch matcher(false);
		matcher.pattern = aPattern;
		matcher.setMethod(aMethod);
		if (!matcher.prepare()) {
			JsonUtil::throwError(aFieldName, JsonException::ERROR_INVALID, "Invalid pattern");
		}
	}

	static SearchTime parseTime(const string& aFieldName, const string& aTime) {
		static const boost::regex timeReg(R"(^([01]\d|2[0-3]):([0-5]\d)$)");

		boost::smatch match;
		if (!boost::regex_match(aTime, match, timeReg)) {
			JsonUtil::throwError(aFieldName, JsonException::ERROR_INVALID, "The time must be in format HH:MM");
		}

		return SearchTime(static_cast<uint16_t>(Util::toUInt(match[1].str())), static_cast<uint16_t>(Util::toUInt(match[2].str())));
	}

	AutoSearchUtils::UpdateList AutoSearchUtils::parseProperties(const json& aJson, const AutoSearch& aItem) {
		UpdateList updates;

		// Strings
		if (const auto value = parseOptionalString("search_string", aJson); value) {
			if (value->length() < MIN_SEARCH_STRING_LENGTH) {
				JsonUtil::throwError("search_string", JsonException::ERROR_INVALID, "The search string must have at least " + Util::toString(MIN_SEARCH_STRING_LENGTH) + " characters");
			}

			updates.emplace_back([value = *value](AutoSearch& aTarget) {
				if (!hasCustomPattern(aTarget)) {
					aTarget.setMatcherString(Util::emptyString);
				}

				aTarget.setSearchString(value);
			});
		}

		if (const auto value = parseOptionalString("file_type", aJson); value) {
			const auto typeId = value->empty() ? SEARCH_TYPE_ANY : FileSearchParser::parseSearchType(*value);
			try {
				StringList extensions;
				Search::TypeModes mode;
				string name;
				SearchManager::getInstance()->getSearchTypes().getSearchType(typeId, mode, extensions, name);
			} catch (const SearchTypeException&) {
				JsonUtil::throwError("file_type", JsonException::ERROR_INVALID, "Invalid file type");
			}

			updates.emplace_back([typeId](AutoSearch& aTarget) { aTarget.setFileType(typeId); });
		}

		if (const auto value = JsonUtil::getOptionalField<string>("action", aJson); value) {
			const auto action = parseId(actionIds, "action", *value);
			updates.emplace_back([action](AutoSearch& aTarget) { aTarget.setAction(action); });
		}

		if (const auto value = parseOptionalString("target", aJson); value) {
			auto target = parseTargetDirectory("target", *value);
			if (target.empty()) {
				target = SETTING(DOWNLOAD_DIRECTORY);
			}

			updates.emplace_back([target](AutoSearch& aTarget) { aTarget.setTarget(target); });
		}

		if (const auto value = parseOptionalString("group", aJson); value) {
			if (!value->empty() && !AutoSearchManager::getInstance()->hasGroup(*value)) {
				JsonUtil::throwError("group", JsonException::ERROR_INVALID, "The group doesn't exist");
			}

			updates.emplace_back([value = *value](AutoSearch& aTarget) { aTarget.setGroup(value); });
		}

		if (const auto i = aJson.find("expire_time"); i != aJson.end()) {
			const auto time = i->is_null() ? 0 : JsonUtil::parseValue<time_t>("expire_time", *i);
			if (time != 0 && time <= GET_TIME()) {
				JsonUtil::throwError("expire_time", JsonException::ERROR_INVALID, "The time must be in the future");
			}

			updates.emplace_back([time](AutoSearch& aTarget) { aTarget.setExpireTime(time); });
		}

		if (const auto value = JsonUtil::getOptionalField<string>("match_method", aJson); value) {
			const auto method = parseMatchMethod("match_method", *value);
			updates.emplace_back([method](AutoSearch& aTarget) { aTarget.setMethod(method); });
		}

		if (const auto value = parseOptionalString("match_pattern", aJson); value) {
			updates.emplace_back([value = *value](AutoSearch& aTarget) { aTarget.setMatcherString(value); });
		}

		if (const auto value = parseOptionalString("excluded", aJson); value) {
			updates.emplace_back([value = *value](AutoSearch& aTarget) { aTarget.setExcludedString(value); });
		}

		if (const auto value = parseOptionalString("user_pattern", aJson); value) {
			updates.emplace_back([value = *value](AutoSearch& aTarget) { aTarget.setUserMatcher(value); });
		}

		// Booleans
		static const vector<pair<string, std::function<void(AutoSearch&, bool)>>> boolProperties = {
			{ "remove_after_hit", [](AutoSearch& aTarget, bool aValue) { aTarget.setRemove(aValue); } },
			{ "match_full_path", [](AutoSearch& aTarget, bool aValue) { aTarget.setMatchFullPath(aValue); } },
			{ "user_exclude", [](AutoSearch& aTarget, bool aValue) { aTarget.setUserMatcherExclude(aValue); } },
			{ "check_queued", [](AutoSearch& aTarget, bool aValue) { aTarget.setCheckAlreadyQueued(aValue); } },
			{ "check_shared", [](AutoSearch& aTarget, bool aValue) { aTarget.setCheckAlreadyShared(aValue); } },
			{ "use_params", [](AutoSearch& aTarget, bool aValue) { aTarget.setUseParams(aValue); } },
		};

		for (const auto& [field, setter] : boolProperties) {
			if (const auto value = JsonUtil::getOptionalField<bool>(field, aJson); value) {
				updates.emplace_back([setter = setter, value = *value](AutoSearch& aTarget) { setter(aTarget, value); });
			}
		}

		// Times
		if (const auto i = aJson.find("search_days"); i != aJson.end()) {
			bitset<7> days;
			for (const auto day : JsonUtil::parseValue<vector<int>>("search_days", *i, false)) {
				if (day < 0 || day > 6) {
					JsonUtil::throwError("search_days", JsonException::ERROR_INVALID, "The days must be between 0 (Sunday) and 6 (Saturday)");
				}

				days.set(day);
			}

			updates.emplace_back([days](AutoSearch& aTarget) { aTarget.searchDays = days; });
		}

		if (const auto value = JsonUtil::getOptionalField<string>("start_time", aJson); value) {
			const auto time = parseTime("start_time", *value);
			updates.emplace_back([time](AutoSearch& aTarget) { aTarget.startTime = time; });
		}

		if (const auto value = JsonUtil::getOptionalField<string>("end_time", aJson); value) {
			const auto time = parseTime("end_time", *value);
			updates.emplace_back([time](AutoSearch& aTarget) { aTarget.endTime = time; });
		}

		// Numbers
		if (const auto value = JsonUtil::getOptionalRangeField<int>("current_number", aJson, false, 0); value) {
			updates.emplace_back([value = *value](AutoSearch& aTarget) {
				if (aTarget.getCurNumber() != value) {
					aTarget.setLastIncFinish(0);
				}

				aTarget.setCurNumber(value);
			});
		}

		if (const auto value = JsonUtil::getOptionalRangeField<int>("max_number", aJson, false, 0); value) {
			updates.emplace_back([value = *value](AutoSearch& aTarget) { aTarget.setMaxNumber(value); });
		}

		if (const auto value = JsonUtil::getOptionalRangeField<int>("number_length", aJson, false, 1, 10); value) {
			updates.emplace_back([value = *value](AutoSearch& aTarget) { aTarget.setNumberLen(value); });
		}

		// Validate the combination of the old and new values
		auto updated = aItem;
		updated.setVerbosePatternErrors(false);
		for (const auto& update : updates) {
			update(updated);
		}

		if (updated.getSearchString().empty()) {
			JsonUtil::throwError("search_string", JsonException::ERROR_MISSING, "The search string is missing");
		}

		if (updated.getFileType() == SEARCH_TYPE_TTH && !(updated.getSearchString().length() == 39 && Encoder::isBase32(updated.getSearchString().c_str()))) {
			JsonUtil::throwError("search_string", JsonException::ERROR_INVALID, "Invalid TTH");
		}

		if (updated.searchDays.none()) {
			JsonUtil::throwError("search_days", JsonException::ERROR_INVALID, "At least one day must be selected");
		}

		if (formatTime(updated.endTime) <= formatTime(updated.startTime)) {
			JsonUtil::throwError("end_time", JsonException::ERROR_INVALID, STRING(AS_END_GREATER));
		}

		// The current number of expired items is above the maximum
		const auto numbersChanged = aJson.contains("current_number") || aJson.contains("max_number");
		if (numbersChanged && updated.getUseParams() && updated.getMaxNumber() > 0 && updated.getCurNumber() > updated.getMaxNumber()) {
			JsonUtil::throwError("current_number", JsonException::ERROR_INVALID, STRING(AS_OVER_MAX_NUMBER));
		}

		updated.updatePattern();
		validatePattern("match_pattern", updated.pattern, updated.getMethod());
		return updates;
	}
}

#endif // HAVE_CORE_MODULES
