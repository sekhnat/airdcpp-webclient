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

#include <api/FilelistRuleApi.h>

#include <api/AutoSearchUtils.h>
#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>
#include <web-server/Session.h>
#include <web-server/WebUser.h>


namespace webserver {
	static const vector<pair<string, ADLSearch::SourceType>> matchTypeIds = {
		{ "file_name", ADLSearch::OnlyFile },
		{ "directory", ADLSearch::OnlyDirectory },
		{ "full_path", ADLSearch::FullPath },
	};

	// Used by the core for rules without a comment
	constexpr auto NO_COMMENT = "none";

	FilelistRuleApi::FilelistRuleApi(Session* aSession) : ApiModule(aSession) {
		METHOD_HANDLER(Access::SETTINGS_VIEW, METHOD_GET,		(),									FilelistRuleApi::handleGetRules);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_POST,		(),									FilelistRuleApi::handleAddRule);
		METHOD_HANDLER(Access::SETTINGS_VIEW, METHOD_GET,		(TOKEN_PARAM),						FilelistRuleApi::handleGetRule);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_PATCH,		(TOKEN_PARAM),						FilelistRuleApi::handleUpdateRule);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_DELETE,	(TOKEN_PARAM),						FilelistRuleApi::handleRemoveRule);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_POST,		(TOKEN_PARAM, EXACT_PARAM("move")),	FilelistRuleApi::handleMoveRule);
	}

	json FilelistRuleApi::serializeRule(const ADLSearch& aRule) noexcept {
		auto rule = aRule;
		const auto i = ranges::find_if(matchTypeIds, [&rule](const auto& aItem) { return aItem.second == rule.sourceType; });
		const auto toBytes = [&rule](int64_t aSize) {
			return aSize > 0 ? aSize * rule.GetSizeBase() : 0;
		};

		return {
			{ "id", rule.getToken() },
			{ "pattern", rule.getPattern() },
			{ "regex", rule.isRegEx() },
			{ "match_type", i != matchTypeIds.end() ? i->first : matchTypeIds.front().first },
			{ "min_size", toBytes(rule.minFileSize) },
			{ "max_size", toBytes(rule.maxFileSize) },
			{ "destination", rule.getDestDir() },
			{ "comment", rule.adlsComment == NO_COMMENT ? Util::emptyString : rule.adlsComment },
			{ "enabled", rule.isActive },
			{ "auto_queue", rule.isAutoQueue },
		};
	}

	ADLSearch FilelistRuleApi::parseRuleParam(ApiRequest& aRequest) {
		const auto id = aRequest.getTokenParam();
		auto rule = ADLSearchManager::getInstance()->getSearch(static_cast<int>(id));
		if (!rule) {
			throw RequestException(http::status::not_found, "Filelist rule " + Util::toString(id) + " was not found");
		}

		return *rule;
	}

	void FilelistRuleApi::updateProperties(ADLSearch& aRule, ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		const auto pattern = AutoSearchUtils::parseOptionalString("pattern", reqJson).value_or(aRule.getPattern());
		if (pattern.empty()) {
			JsonUtil::throwError("pattern", JsonException::ERROR_MISSING, "Pattern is missing");
		}

		const auto regex = JsonUtil::getOptionalFieldDefault<bool>("regex", reqJson, aRule.isRegEx());
		AutoSearchUtils::validatePattern("pattern", pattern, regex ? StringMatch::REGEX : StringMatch::PARTIAL);
		aRule.setRegEx(regex);
		aRule.setPattern(pattern);

		if (const auto matchType = JsonUtil::getOptionalField<string>("match_type", reqJson); matchType) {
			const auto i = ranges::find_if(matchTypeIds, [&matchType](const auto& aItem) { return aItem.first == *matchType; });
			if (i == matchTypeIds.end()) {
				JsonUtil::throwError("match_type", JsonException::ERROR_INVALID, "Invalid value " + *matchType);
			}

			aRule.sourceType = i->second;
		}

		// Sizes are always set in bytes (0 = no limit)
		const auto parseSize = [&](const string& aFieldName, int64_t aCurrentSize) -> int64_t {
			const auto i = reqJson.find(aFieldName);
			if (i == reqJson.end()) {
				return aCurrentSize > 0 ? aCurrentSize * aRule.GetSizeBase() : -1;
			}

			const auto size = i->is_null() ? 0 : JsonUtil::parseValue<int64_t>(aFieldName, *i);
			if (size < 0) {
				JsonUtil::throwError(aFieldName, JsonException::ERROR_INVALID, "The size can't be negative");
			}

			return size > 0 ? size : -1;
		};

		const auto minSize = parseSize("min_size", aRule.minFileSize);
		const auto maxSize = parseSize("max_size", aRule.maxFileSize);
		if (maxSize > 0 && minSize > maxSize) {
			JsonUtil::throwError("max_size", JsonException::ERROR_INVALID, "The maximum size can't be smaller than the minimum size");
		}

		aRule.minFileSize = minSize;
		aRule.maxFileSize = maxSize;
		aRule.typeFileSize = ADLSearch::SizeBytes;

		if (const auto destination = AutoSearchUtils::parseOptionalString("destination", reqJson); destination) {
			aRule.setDestDir(destination->empty() ? ADLSearch().getDestDir() : *destination);
		}

		if (const auto comment = AutoSearchUtils::parseOptionalString("comment", reqJson); comment) {
			aRule.adlsComment = comment->empty() ? NO_COMMENT : *comment;
		}

		aRule.isActive = JsonUtil::getOptionalFieldDefault<bool>("enabled", reqJson, aRule.isActive);
		aRule.isAutoQueue = JsonUtil::getOptionalFieldDefault<bool>("auto_queue", reqJson, aRule.isAutoQueue);

		// Changing any other property would change the files that are being downloaded
		if (aRule.isAutoQueue && !aRequest.getSession()->getUser()->hasPermission(Access::DOWNLOAD)) {
			JsonUtil::throwError("auto_queue", JsonException::ERROR_INVALID, "You aren't allowed to edit rules that download files");
		}
	}

	api_return FilelistRuleApi::handleGetRules(ApiRequest& aRequest) {
		aRequest.setResponseBody(Serializer::serializeList(ADLSearchManager::getInstance()->getSearches(), serializeRule));
		return http::status::ok;
	}

	api_return FilelistRuleApi::handleAddRule(ApiRequest& aRequest) {
		// Must be specified for new rules
		JsonUtil::getField<string>("pattern", aRequest.getRequestBody(), false);

		ADLSearch rule;
		updateProperties(rule, aRequest);

		auto manager = ADLSearchManager::getInstance();
		manager->addCollection(rule, static_cast<int>(manager->getSearches().size()));
		manager->save(true);

		aRequest.setResponseBody(serializeRule(rule));
		return http::status::ok;
	}

	api_return FilelistRuleApi::handleGetRule(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeRule(parseRuleParam(aRequest)));
		return http::status::ok;
	}

	api_return FilelistRuleApi::handleUpdateRule(ApiRequest& aRequest) {
		auto rule = parseRuleParam(aRequest);
		updateProperties(rule, aRequest);

		ADLSearchManager::getInstance()->updateSearch(rule);
		ADLSearchManager::getInstance()->save(true);

		aRequest.setResponseBody(serializeRule(rule));
		return http::status::ok;
	}

	api_return FilelistRuleApi::handleRemoveRule(ApiRequest& aRequest) {
		ADLSearchManager::getInstance()->removeSearch(parseRuleParam(aRequest).getToken());
		ADLSearchManager::getInstance()->save(true);
		return http::status::no_content;
	}

	api_return FilelistRuleApi::handleMoveRule(ApiRequest& aRequest) {
		const auto rule = parseRuleParam(aRequest);
		const auto direction = JsonUtil::getField<string>("direction", aRequest.getRequestBody(), false);
		if (direction != "up" && direction != "down") {
			JsonUtil::throwError("direction", JsonException::ERROR_INVALID, "Direction must be either up or down");
		}

		// Nothing is done if the rule is the first/last one
		ADLSearchManager::getInstance()->moveSearch(rule.getToken(), direction == "up");
		ADLSearchManager::getInstance()->save(true);
		return http::status::no_content;
	}
}

#endif // HAVE_CORE_MODULES
