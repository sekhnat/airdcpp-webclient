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

#include <web-server/HighlightRuleManager.h>

#include <web-server/JsonUtil.h>
#include <web-server/WebServerManager.h>
#include <web-server/WebServerSettings.h>

#include <airdcpp/events/LogManager.h>

#include <boost/regex.hpp>

#define CONFIG_NAME "highlight-rules.json"
#define CONFIG_DIR AppUtil::PATH_USER_CONFIG
#define CONFIG_VERSION 1


namespace webserver {

HighlightRuleManager::HighlightRuleManager(WebServerManager* aServer) : wsm(aServer) {
	wsm->addListener(this);
}

HighlightRuleManager::~HighlightRuleManager() {
	wsm->removeListener(this);
}

json HighlightRuleManager::getRules() const noexcept {
	RLock l(cs);
	return rules;
}

json HighlightRuleManager::parseRule(const json& aRule) {
	static const StringList contexts = { "chat", "user", "filelist", "search" };
	static const StringList userProperties = { "nick", "description", "ip" };

	const auto pattern = JsonUtil::getField<string>("pattern", aRule, false);
	if (pattern.length() > MAX_PATTERN_LENGTH) {
		JsonUtil::throwError("pattern", JsonException::ERROR_INVALID, "The pattern is too long");
	}

	const auto ruleContexts = JsonUtil::getField<StringList>("contexts", aRule, false);
	for (const auto& context : ruleContexts) {
		if (ranges::find(contexts, context) == contexts.end()) {
			JsonUtil::throwError("contexts", JsonException::ERROR_INVALID, "Invalid value " + context);
		}
	}

	const auto userProperty = JsonUtil::getOptionalFieldDefault<string>("user_property", aRule, userProperties.front());
	if (ranges::find(userProperties, userProperty) == userProperties.end()) {
		JsonUtil::throwError("user_property", JsonException::ERROR_INVALID, "Invalid value " + userProperty);
	}

	json ret = {
		{ "pattern", pattern },
		{ "contexts", ruleContexts },
		{ "user_property", userProperty },
	};

	// Used in the style sheets of other users
	static const boost::regex colorReg("^#[0-9a-fA-F]{6}$");
	for (const auto& field : { "color", "background_color" }) {
		const auto color = JsonUtil::getOptionalField<string>(field, aRule);
		if (color && !boost::regex_match(*color, colorReg)) {
			JsonUtil::throwError(field, JsonException::ERROR_INVALID, "The color must be in format #rrggbb");
		}

		ret[field] = color ? json(*color) : json(nullptr);
	}

	for (const auto& field : { "regex", "case_sensitive", "whole_word", "whole_line", "notify", "sound", "bold", "italic", "underline", "strikethrough" }) {
		ret[field] = JsonUtil::getOptionalFieldDefault<bool>(field, aRule, false);
	}

	ret["enabled"] = JsonUtil::getOptionalFieldDefault<bool>("enabled", aRule, true);
	return ret;
}

json HighlightRuleManager::parseRules(const json& aRules) {
	if (!aRules.is_array()) {
		JsonUtil::throwError("rules", JsonException::ERROR_INVALID, "Field must be an array");
	}

	if (aRules.size() > MAX_RULES) {
		JsonUtil::throwError("rules", JsonException::ERROR_INVALID, "There are too many rules");
	}

	auto ret = json::array();
	for (const auto& rule : aRules) {
		if (!rule.is_object()) {
			JsonUtil::throwError("rules", JsonException::ERROR_INVALID, "The rules must be objects");
		}

		ret.push_back(parseRule(rule));
	}

	return ret;
}

void HighlightRuleManager::setRules(const json& aRules) {
	auto newRules = parseRules(aRules);

	{
		WLock l(cs);
		rules = std::move(newRules);
	}

	save([](const string& aError) {
		LogManager::getInstance()->message(aError, LogMessage::SEV_ERROR, STRING(WEB_SERVER));
	});

	fire(HighlightRuleManagerListener::RulesUpdated());
}

void HighlightRuleManager::save(const MessageCallback& aErrorF) noexcept {
	WebServerSettings::saveSettingFile(getRules(), CONFIG_DIR, CONFIG_NAME, aErrorF, CONFIG_VERSION);
}

void HighlightRuleManager::on(WebServerManagerListener::LoadSettings, const MessageCallback& aErrorF) noexcept {
	WebServerSettings::loadSettingFile(CONFIG_DIR, CONFIG_NAME, [this](const json& aJson, int) {
		auto loadedRules = parseRules(aJson);

		WLock l(cs);
		rules = std::move(loadedRules);
	}, aErrorF, CONFIG_VERSION);
}

}
