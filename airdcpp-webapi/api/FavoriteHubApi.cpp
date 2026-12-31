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

#include <api/FavoriteHubApi.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/favorites/FavoriteManager.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/util/LinkUtil.h>
#include <airdcpp/util/ValueGenerator.h>
#include <airdcpp/share/ShareManager.h>


namespace webserver {
	FavoriteHubApi::FavoriteHubApi(Session* aSession) : 
		SubscribableApiModule(aSession, Access::FAVORITE_HUBS_VIEW),
		view("favorite_hub_view", this, FavoriteHubUtils::propertyHandler, getEntryList) {

		createSubscriptions({ "favorite_hub_created", "favorite_hub_updated", "favorite_hub_removed", "favorite_hub_groups_updated" });

		METHOD_HANDLER(Access::FAVORITE_HUBS_VIEW, METHOD_GET,		(RANGE_START_PARAM, RANGE_MAX_PARAM),	FavoriteHubApi::handleGetHubs);
		METHOD_HANDLER(Access::FAVORITE_HUBS_EDIT, METHOD_POST,		(),										FavoriteHubApi::handleAddHub);
		METHOD_HANDLER(Access::FAVORITE_HUBS_EDIT, METHOD_DELETE,	(TOKEN_PARAM),							FavoriteHubApi::handleRemoveHub);
		METHOD_HANDLER(Access::FAVORITE_HUBS_EDIT, METHOD_PATCH,	(TOKEN_PARAM),							FavoriteHubApi::handleUpdateHub);
		METHOD_HANDLER(Access::FAVORITE_HUBS_VIEW, METHOD_GET,		(TOKEN_PARAM),							FavoriteHubApi::handleGetHub);

		METHOD_HANDLER(Access::FAVORITE_HUBS_VIEW, METHOD_GET,		(EXACT_PARAM("groups")),				FavoriteHubApi::handleGetGroups);
		METHOD_HANDLER(Access::FAVORITE_HUBS_EDIT, METHOD_POST,		(EXACT_PARAM("groups")),				FavoriteHubApi::handleAddGroup);
		METHOD_HANDLER(Access::FAVORITE_HUBS_VIEW, METHOD_GET,		(EXACT_PARAM("groups"), TTH_PARAM),		FavoriteHubApi::handleGetGroup);
		METHOD_HANDLER(Access::FAVORITE_HUBS_EDIT, METHOD_PATCH,	(EXACT_PARAM("groups"), TTH_PARAM),		FavoriteHubApi::handleUpdateGroup);
		METHOD_HANDLER(Access::FAVORITE_HUBS_EDIT, METHOD_DELETE,	(EXACT_PARAM("groups"), TTH_PARAM),		FavoriteHubApi::handleRemoveGroup);

		FavoriteManager::getInstance()->addListener(this);
	}

	FavoriteHubApi::~FavoriteHubApi() {
		FavoriteManager::getInstance()->removeListener(this);
	}

	FavoriteHubEntryList FavoriteHubApi::getEntryList() noexcept {
		return FavoriteManager::getInstance()->getFavoriteHubs();
	}

	api_return FavoriteHubApi::handleGetHubs(ApiRequest& aRequest) {
		auto j = Serializer::serializeItemList(aRequest.getRangeParam(START_POS), aRequest.getRangeParam(MAX_COUNT), FavoriteHubUtils::propertyHandler, getEntryList());
		aRequest.setResponseBody(j);

		return http::status::ok;
	}

	void FavoriteHubApi::updateProperties(FavoriteHubEntryPtr& aEntry, const json& j, bool aNewHub) {
		{
			// Required values
			auto name = JsonUtil::getOptionalField<string>("name", j, aNewHub);

			auto server = JsonUtil::getOptionalField<string>("hub_url", j, aNewHub);
			if (server) {
				if (!FavoriteManager::getInstance()->isUnique(*server, aEntry->getToken())) {
					JsonUtil::throwError("hub_url", JsonException::ERROR_EXISTS, STRING(FAVORITE_HUB_ALREADY_EXISTS));
				}
			}

			// We have valid values
			if (name) {
				aEntry->setName(*name);
			}

			if (server) {
				aEntry->setServer(*server);
			}
		}

		// Optional values
		for (const auto& i : j.items()) {
			const auto& key = i.key();
			if (key == "share_profile") {
				auto shareProfileToken = JsonUtil::getOptionalFieldDefault("share_profile", j, HUB_SETTING_DEFAULT_INT);
				if (shareProfileToken != HUB_SETTING_DEFAULT_INT) {
					if (!LinkUtil::isAdcHub(aEntry->getServer()) && shareProfileToken != SETTING(DEFAULT_SP) && shareProfileToken != SP_HIDDEN) {
						JsonUtil::throwError("share_profile", JsonException::ERROR_INVALID, "Share profiles can't be changed for NMDC hubs");
					}

					auto shareProfilePtr = ShareManager::getInstance()->getShareProfile(shareProfileToken, false);
					if (!shareProfilePtr) {
						JsonUtil::throwError("share_profile", JsonException::ERROR_INVALID, "Invalid share profile");
					}
				}

				aEntry->get(HubSettings::ShareProfile) = shareProfileToken;
			} else if (key == "auto_connect") {
				aEntry->setAutoConnect(JsonUtil::parseValue<bool>("auto_connect", i.value()));
			} else if (key == "hub_description") {
				aEntry->setDescription(JsonUtil::parseValue<string>("hub_description", i.value()));
			} else if (key == "password") {
				aEntry->setPassword(JsonUtil::parseValue<string>("password", i.value()));
			} else if (key == "group") {
				auto group = JsonUtil::parseValue<string>("group", i.value());
				if (!group.empty() && !getGroups().contains(group)) {
					JsonUtil::throwError("group", JsonException::ERROR_INVALID, "Favorite hub group " + group + " was not found");
				}

				aEntry->setGroup(group);
			} else {
				FavoriteHubUtils::updateHubSetting(*aEntry, key, i.value());
			}
		}
	}

	// GROUPS

	// Groups have no tokens in the core and they can only be replaced all at once
	static CriticalSection groupUpdateCS;

	FavHubGroups FavoriteHubApi::getGroups() noexcept {
		auto fm = FavoriteManager::getInstance();

		RLock l(fm->getCS());
		return fm->getFavHubGroupsUnsafe();
	}

	void FavoriteHubApi::saveGroups(const FavHubGroups& aGroups) noexcept {
		auto fm = FavoriteManager::getInstance();
		fm->setFavHubGroups(aGroups);
		fm->setDirty();
		fm->fire(FavoriteManagerListener::FavoriteHubsUpdated());

		ClientManager::getInstance()->myInfoUpdated();
	}

	void FavoriteHubApi::moveGroupHubs(const string& aOldGroup, const string& aNewGroup) noexcept {
		for (const auto& hub : FavoriteManager::getInstance()->getFavoriteHubs(aOldGroup)) {
			hub->setGroup(aNewGroup);
			FavoriteManager::getInstance()->onFavoriteHubUpdated(hub);
		}
	}

	json FavoriteHubApi::serializeGroup(const FavHubGroup& aGroup) noexcept {
		auto ret = FavoriteHubUtils::serializeHubSettings(aGroup.second);
		ret["id"] = ValueGenerator::generatePathId(aGroup.first).toBase32();
		ret["name"] = aGroup.first;
		return ret;
	}

	json FavoriteHubApi::serializeGroups() noexcept {
		return Serializer::serializeList(getGroups(), serializeGroup);
	}

	string FavoriteHubApi::parseGroupParam(ApiRequest& aRequest, const FavHubGroups& aGroups) {
		const auto id = aRequest.getTTHParam();
		for (const auto& name : aGroups | views::keys) {
			if (ValueGenerator::generatePathId(name) == id) {
				return name;
			}
		}

		throw RequestException(http::status::not_found, "Favorite hub group " + id.toBase32() + " was not found");
	}

	string FavoriteHubApi::parseGroupName(const json& aJson, const FavHubGroups& aGroups, const string& aCurrentName) {
		auto name = JsonUtil::getField<string>("name", aJson, false);
		for (const auto& existing : aGroups | views::keys) {
			// Hubs are matched to groups case-insensitively
			if (existing != aCurrentName && Util::stricmp(existing, name) == 0) {
				JsonUtil::throwError("name", JsonException::ERROR_EXISTS, "Group with the same name exists already");
			}
		}

		return name;
	}

	api_return FavoriteHubApi::handleGetGroups(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeGroups());
		return http::status::ok;
	}

	api_return FavoriteHubApi::handleGetGroup(ApiRequest& aRequest) {
		const auto groups = getGroups();
		aRequest.setResponseBody(serializeGroup(*groups.find(parseGroupParam(aRequest, groups))));
		return http::status::ok;
	}

	api_return FavoriteHubApi::handleAddGroup(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		Lock l(groupUpdateCS);
		auto groups = getGroups();
		const auto name = parseGroupName(reqJson, groups, Util::emptyString);

		HubSettings settings;
		for (const auto& i : reqJson.items()) {
			FavoriteHubUtils::updateHubSetting(settings, i.key(), i.value());
		}

		groups[name] = settings;
		saveGroups(groups);

		aRequest.setResponseBody(serializeGroup({ name, settings }));
		return http::status::ok;
	}

	api_return FavoriteHubApi::handleUpdateGroup(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		Lock l(groupUpdateCS);
		auto groups = getGroups();
		const auto oldName = parseGroupParam(aRequest, groups);
		const auto newName = reqJson.contains("name") ? parseGroupName(reqJson, groups, oldName) : oldName;

		auto settings = groups[oldName];
		for (const auto& i : reqJson.items()) {
			FavoriteHubUtils::updateHubSetting(settings, i.key(), i.value());
		}

		groups.erase(oldName);
		groups[newName] = settings;

		if (newName != oldName) {
			moveGroupHubs(oldName, newName);
		}

		saveGroups(groups);

		aRequest.setResponseBody(serializeGroup({ newName, settings }));
		return http::status::ok;
	}

	api_return FavoriteHubApi::handleRemoveGroup(ApiRequest& aRequest) {
		Lock l(groupUpdateCS);
		auto groups = getGroups();
		const auto name = parseGroupParam(aRequest, groups);

		groups.erase(name);
		moveGroupHubs(name, Util::emptyString);
		saveGroups(groups);
		return http::status::no_content;
	}


	// HUBS
	api_return FavoriteHubApi::handleAddHub(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		auto e = std::make_shared<FavoriteHubEntry>();
		updateProperties(e, reqJson, true);

		FavoriteManager::getInstance()->addFavoriteHub(e);

		aRequest.setResponseBody(Serializer::serializeItem(e, FavoriteHubUtils::propertyHandler));
		return http::status::ok;
	}

	FavoriteHubEntryPtr FavoriteHubApi::parseFavoriteHubParam(ApiRequest& aRequest) {
		auto token = aRequest.getTokenParam();
		auto entry = FavoriteManager::getInstance()->getFavoriteHubEntry(token);
		if (!entry) {
			throw RequestException(http::status::not_found, "Favorite hub " + Util::toString(token) + " was not found");
		}

		return entry;
	}

	api_return FavoriteHubApi::handleRemoveHub(ApiRequest& aRequest) {
		auto entry = parseFavoriteHubParam(aRequest);
		FavoriteManager::getInstance()->removeFavoriteHub(entry->getToken());
		return http::status::no_content;
	}

	api_return FavoriteHubApi::handleGetHub(ApiRequest& aRequest) {
		auto entry = parseFavoriteHubParam(aRequest);
		aRequest.setResponseBody(Serializer::serializeItem(entry, FavoriteHubUtils::propertyHandler));
		return http::status::ok;
	}

	api_return FavoriteHubApi::handleUpdateHub(ApiRequest& aRequest) {
		auto entry = parseFavoriteHubParam(aRequest);

		updateProperties(entry, aRequest.getRequestBody(), false);
		FavoriteManager::getInstance()->onFavoriteHubUpdated(entry);

		aRequest.setResponseBody(Serializer::serializeItem(entry, FavoriteHubUtils::propertyHandler));
		return http::status::ok;
	}

	void FavoriteHubApi::on(FavoriteManagerListener::FavoriteHubAdded, const FavoriteHubEntryPtr& e)  noexcept {
		view.onItemAdded(e);

		maybeSend("favorite_hub_created", [&] {
			return Serializer::serializeItem(e, FavoriteHubUtils::propertyHandler);
		});
	}
	void FavoriteHubApi::on(FavoriteManagerListener::FavoriteHubRemoved, const FavoriteHubEntryPtr& e) noexcept {
		view.onItemRemoved(e);

		maybeSend("favorite_hub_removed", [&] {
			return Serializer::serializeItem(e, FavoriteHubUtils::propertyHandler);
		});
	}
	void FavoriteHubApi::on(FavoriteManagerListener::FavoriteHubUpdated, const FavoriteHubEntryPtr& e) noexcept {
		view.onItemUpdated(e, toPropertyIdSet(FavoriteHubUtils::properties));

		maybeSend("favorite_hub_updated", [&] {
			return Serializer::serializeItem(e, FavoriteHubUtils::propertyHandler);
		});
	}

	void FavoriteHubApi::on(FavoriteManagerListener::FavoriteHubsUpdated) noexcept {
		maybeSend("favorite_hub_groups_updated", [&] { return serializeGroups(); });
	}
}
