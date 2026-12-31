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

#include <api/FavoriteHubUtils.h>

#include <api/common/Format.h>
#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/settings/SettingsManager.h>
#include <airdcpp/util/Util.h>


namespace webserver {
	const PropertyList FavoriteHubUtils::properties = {
		{ PROP_NAME, "name", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_HUB_URL, "hub_url", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_HUB_DESCRIPTION, "hub_description", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_AUTO_CONNECT, "auto_connect", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_SHARE_PROFILE, "share_profile", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_CONNECT_STATE, "connect_state", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },

		{ PROP_NICK, "nick", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_HAS_PASSWORD, "has_password", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_USER_DESCRIPTION, "user_description", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_NMDC_ENCODING, "nmdc_encoding", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_AWAY_MESSAGE, "away_message", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },

		{ PROP_CONN_MODE4, "connection_mode_v4", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_CONN_MODE6, "connection_mode_v6", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_IP4, "connection_ip_v4", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_IP6, "connection_ip_v6", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },

		{ PROP_SHOW_JOINS, "show_joins", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_FAV_SHOW_JOINS, "fav_show_joins", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_CHAT_NOTIFY, "use_main_chat_notify", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_LOG_HUB_CHAT, "log_main", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },

		{ PROP_EMAIL, "email", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_SEARCH_INTERVAL, "search_interval", TYPE_NUMERIC_OTHER, SERIALIZE_CUSTOM, SORT_NUMERIC },
		{ PROP_GROUP, "group", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
	};

	const PropertyItemHandler<FavoriteHubEntryPtr> FavoriteHubUtils::propertyHandler = {
		properties,
		FavoriteHubUtils::getStringInfo, FavoriteHubUtils::getNumericInfo, FavoriteHubUtils::compareEntries, FavoriteHubUtils::serializeHub
	};

	string FavoriteHubUtils::getConnectStateStr(const FavoriteHubEntryPtr& aEntry) noexcept {
		switch (aEntry->getConnectState()) {
			case FavoriteHubEntry::STATE_DISCONNECTED: return STRING(DISCONNECTED);
			case FavoriteHubEntry::STATE_CONNECTING: return STRING(CONNECTING);
			case FavoriteHubEntry::STATE_CONNECTED: return STRING(CONNECTED);
		}

		dcassert(0);
		return Util::emptyString;
	}

	string FavoriteHubUtils::getConnectStateId(const FavoriteHubEntryPtr& aEntry) noexcept {
		switch (aEntry->getConnectState()) {
			case FavoriteHubEntry::STATE_DISCONNECTED: return "disconnected";
			case FavoriteHubEntry::STATE_CONNECTING: return "connecting";
			case FavoriteHubEntry::STATE_CONNECTED: return "connected";
		}

		dcassert(0);
		return Util::emptyString;
	}

	json FavoriteHubUtils::serializeHub(const FavoriteHubEntryPtr& aEntry, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_SHARE_PROFILE:
			{
				auto defined = HubSettings::defined(aEntry->get(HubSettings::ShareProfile));
				return {
					{ "id", Serializer::serializeHubSetting(aEntry->get(HubSettings::ShareProfile)) },
					{ "str", defined ? aEntry->getShareProfileName() : Util::emptyString }
				};
			}
			case PROP_CONNECT_STATE:
			{
				return {
					{ "id", aEntry->getConnectState() },
					//{ "id", getConnectStateId(aEntry) },
					{ "str", getConnectStateStr(aEntry) },
					{ "current_hub_id", aEntry->getCurrentHubToken() }
				};
			}
			case PROP_CONN_MODE4: return Serializer::serializeHubSetting(aEntry->get(HubSettings::Connection));
			case PROP_CONN_MODE6: return Serializer::serializeHubSetting(aEntry->get(HubSettings::Connection6));
			case PROP_SHOW_JOINS: return Serializer::serializeHubSetting(aEntry->get(HubSettings::ShowJoins));
			case PROP_FAV_SHOW_JOINS: return Serializer::serializeHubSetting(aEntry->get(HubSettings::FavShowJoins));
			case PROP_CHAT_NOTIFY: return Serializer::serializeHubSetting(aEntry->get(HubSettings::ChatNotify));
			case PROP_LOG_HUB_CHAT: return Serializer::serializeHubSetting(aEntry->get(HubSettings::LogMainChat));
			case PROP_SEARCH_INTERVAL: return Serializer::serializeHubSetting(aEntry->get(HubSettings::SearchInterval));
		}

		dcassert(0);
		return nullptr;
	}

	int FavoriteHubUtils::compareEntries(const FavoriteHubEntryPtr&, const FavoriteHubEntryPtr&, int) noexcept {
		return 0;
	}

	std::string FavoriteHubUtils::getStringInfo(const FavoriteHubEntryPtr& aEntry, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_NAME: return aEntry->getName();
			case PROP_HUB_URL: return aEntry->getServer();
			case PROP_HUB_DESCRIPTION: return aEntry->getDescription();
			case PROP_NICK: return Serializer::serializeHubSetting(aEntry->get(HubSettings::Nick));
			case PROP_USER_DESCRIPTION: return Serializer::serializeHubSetting(aEntry->get(HubSettings::Description));
			case PROP_SHARE_PROFILE: return HubSettings::defined(aEntry->get(HubSettings::ShareProfile)) ? aEntry->getShareProfileName() : Util::emptyString;
			case PROP_NMDC_ENCODING: return Serializer::serializeHubSetting(aEntry->get(HubSettings::NmdcEncoding));
			case PROP_IP4: return Serializer::serializeHubSetting(aEntry->get(HubSettings::UserIp4));
			case PROP_IP6: return Serializer::serializeHubSetting(aEntry->get(HubSettings::UserIp6));
			case PROP_AWAY_MESSAGE: return Serializer::serializeHubSetting(aEntry->get(HubSettings::AwayMsg));
			case PROP_EMAIL: return Serializer::serializeHubSetting(aEntry->get(HubSettings::Email));
			case PROP_GROUP: return aEntry->getGroup();
			default: dcassert(0); return Util::emptyString;
		}
	}

	double FavoriteHubUtils::getNumericInfo(const FavoriteHubEntryPtr& aEntry, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_AUTO_CONNECT: return (double)aEntry->getAutoConnect();
			case PROP_HAS_PASSWORD: return (double)!aEntry->getPassword().empty();
			case PROP_CONN_MODE4: return (double)aEntry->get(HubSettings::Connection);
			case PROP_CONN_MODE6: return (double)aEntry->get(HubSettings::Connection6);
			case PROP_SHOW_JOINS: return (double)toInt(aEntry->get(HubSettings::ShowJoins));
			case PROP_FAV_SHOW_JOINS: return (double)toInt(aEntry->get(HubSettings::FavShowJoins));
			case PROP_CHAT_NOTIFY: return (double)toInt(aEntry->get(HubSettings::ChatNotify));
			case PROP_LOG_HUB_CHAT: return (double)toInt(aEntry->get(HubSettings::LogMainChat));
			case PROP_SEARCH_INTERVAL: return (double)aEntry->get(HubSettings::SearchInterval);
			default: dcassert(0); return 0;
		}
	}

	tribool FavoriteHubUtils::deserializeTribool(const string& aFieldName, const json& aJson) {
		auto value = JsonUtil::parseOptionalValue<bool>(aFieldName, aJson);
		if (!value) {
			return tribool(indeterminate);
		}

		return *value;
	}

	bool FavoriteHubUtils::updateHubSetting(HubSettings& settings_, const string& aKey, const json& aValue) {
		if (aKey == "nick") {
			settings_.get(HubSettings::Nick) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "user_description") {
			settings_.get(HubSettings::Description) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "email") {
			settings_.get(HubSettings::Email) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "nmdc_encoding") {
			settings_.get(HubSettings::NmdcEncoding) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "connection_mode_v4") {
			settings_.get(HubSettings::Connection) = JsonUtil::parseRangeValueDefault<int>(aKey, aValue, HUB_SETTING_DEFAULT_INT, SettingsManager::INCOMING_DISABLED, SettingsManager::INCOMING_PASSIVE);
		} else if (aKey == "connection_mode_v6") {
			settings_.get(HubSettings::Connection6) = JsonUtil::parseRangeValueDefault<int>(aKey, aValue, HUB_SETTING_DEFAULT_INT, SettingsManager::INCOMING_DISABLED, SettingsManager::INCOMING_PASSIVE);
		} else if (aKey == "connection_ip_v4") {
			settings_.get(HubSettings::UserIp4) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "connection_ip_v6") {
			settings_.get(HubSettings::UserIp6) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "show_joins") {
			settings_.get(HubSettings::ShowJoins) = deserializeTribool(aKey, aValue);
		} else if (aKey == "fav_show_joins") {
			settings_.get(HubSettings::FavShowJoins) = deserializeTribool(aKey, aValue);
		} else if (aKey == "use_main_chat_notify") {
			settings_.get(HubSettings::ChatNotify) = deserializeTribool(aKey, aValue);
		} else if (aKey == "log_main") {
			settings_.get(HubSettings::LogMainChat) = deserializeTribool(aKey, aValue);
		} else if (aKey == "away_message") {
			settings_.get(HubSettings::AwayMsg) = JsonUtil::parseValue<string>(aKey, aValue);
		} else if (aKey == "search_interval") {
			// Same limits as in the global setting
			settings_.get(HubSettings::SearchInterval) = JsonUtil::parseRangeValueDefault<int>(aKey, aValue, HUB_SETTING_DEFAULT_INT, 5, 1000);
		} else {
			return false;
		}

		return true;
	}

	json FavoriteHubUtils::serializeHubSettings(const HubSettings& aSettings) noexcept {
		return {
			{ "nick", Serializer::serializeHubSetting(aSettings.get(HubSettings::Nick)) },
			{ "user_description", Serializer::serializeHubSetting(aSettings.get(HubSettings::Description)) },
			{ "email", Serializer::serializeHubSetting(aSettings.get(HubSettings::Email)) },
			{ "nmdc_encoding", Serializer::serializeHubSetting(aSettings.get(HubSettings::NmdcEncoding)) },
			{ "connection_mode_v4", Serializer::serializeHubSetting(aSettings.get(HubSettings::Connection)) },
			{ "connection_mode_v6", Serializer::serializeHubSetting(aSettings.get(HubSettings::Connection6)) },
			{ "connection_ip_v4", Serializer::serializeHubSetting(aSettings.get(HubSettings::UserIp4)) },
			{ "connection_ip_v6", Serializer::serializeHubSetting(aSettings.get(HubSettings::UserIp6)) },
			{ "show_joins", Serializer::serializeHubSetting(aSettings.get(HubSettings::ShowJoins)) },
			{ "fav_show_joins", Serializer::serializeHubSetting(aSettings.get(HubSettings::FavShowJoins)) },
			{ "use_main_chat_notify", Serializer::serializeHubSetting(aSettings.get(HubSettings::ChatNotify)) },
			{ "log_main", Serializer::serializeHubSetting(aSettings.get(HubSettings::LogMainChat)) },
			{ "away_message", Serializer::serializeHubSetting(aSettings.get(HubSettings::AwayMsg)) },
			{ "search_interval", Serializer::serializeHubSetting(aSettings.get(HubSettings::SearchInterval)) },
		};
	}
}
