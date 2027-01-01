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

#include <api/FavoriteUserApi.h>

#include <api/common/Deserializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/favorites/FavoriteUserManager.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/user/HintedUser.h>


namespace webserver {
	FavoriteUserApi::FavoriteUserApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::SETTINGS_VIEW),
		view("favorite_user_view", this, FavoriteUserUtils::propertyHandler, [this] { return getInfoList(); })
	{
		createSubscriptions({
			"favorite_user_added",
			"favorite_user_updated",
			"favorite_user_removed",
			"favorite_user_connected"
		});

		METHOD_HANDLER(Access::SETTINGS_VIEW, METHOD_GET,		(),				FavoriteUserApi::handleGetUsers);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_POST,		(),				FavoriteUserApi::handleAddUser);
		METHOD_HANDLER(Access::SETTINGS_VIEW, METHOD_GET,		(CID_PARAM),	FavoriteUserApi::handleGetUser);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_PATCH,		(CID_PARAM),	FavoriteUserApi::handleUpdateUser);
		METHOD_HANDLER(Access::SETTINGS_EDIT, METHOD_DELETE,	(CID_PARAM),	FavoriteUserApi::handleRemoveUser);

		FavoriteUserManager::getInstance()->addListener(this);
		ClientManager::getInstance()->addListener(this);
	}

	FavoriteUserApi::~FavoriteUserApi() {
		ClientManager::getInstance()->removeListener(this);
		FavoriteUserManager::getInstance()->removeListener(this);
	}

	FavoriteUserInfoPtr FavoriteUserApi::getInfo(const UserPtr& aUser) noexcept {
		WLock l(cs);
		auto& info = infos[aUser->getCID()];
		if (!info) {
			info = std::make_shared<FavoriteUserInfo>(aUser);
		}

		return info;
	}

	vector<FavoriteUserInfoPtr> FavoriteUserApi::getInfoList() noexcept {
		vector<FavoriteUserInfoPtr> ret;
		for (const auto& user : FavoriteUserManager::getInstance()->getFavoriteUsers()) {
			ret.push_back(getInfo(user));
		}

		return ret;
	}

	json FavoriteUserApi::serializeUser(const UserPtr& aUser) noexcept {
		return Serializer::serializeItem(std::make_shared<FavoriteUserInfo>(aUser), FavoriteUserUtils::propertyHandler);
	}

	UserPtr FavoriteUserApi::parseFavoriteUserParam(ApiRequest& aRequest) const {
		const auto cid = aRequest.getCIDParam();
		auto user = ClientManager::getInstance()->findUser(cid);
		if (!user || !FavoriteUserManager::getInstance()->getFavoriteUser(user)) {
			throw RequestException(http::status::not_found, "Favorite user " + cid.toBase32() + " was not found");
		}

		return user;
	}

	void FavoriteUserApi::updateProperties(const UserPtr& aUser, const json& aJson) {
		// Validate everything first
		const auto description = JsonUtil::getOptionalField<string>("description", aJson);
		const auto autoGrant = JsonUtil::getOptionalField<bool>("auto_grant_slot", aJson);
		const auto ignoreLimit = JsonUtil::getOptionalField<bool>("ignore_speed_limit", aJson);

		auto fum = FavoriteUserManager::getInstance();
		if (description) {
			fum->setUserDescription(aUser, *description);
		}

		if (autoGrant) {
			fum->setAutoGrant(aUser, *autoGrant);
		}

		if (ignoreLimit) {
			fum->setLimiterOverride(aUser, *ignoreLimit);
		}
	}

	api_return FavoriteUserApi::handleGetUsers(ApiRequest& aRequest) {
		aRequest.setResponseBody(Serializer::serializeItemList(FavoriteUserUtils::propertyHandler, getInfoList()));
		return http::status::ok;
	}

	api_return FavoriteUserApi::handleAddUser(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();
		const auto user = Deserializer::deserializeHintedUser(reqJson);

		if (FavoriteUserManager::getInstance()->getFavoriteUser(user.user)) {
			JsonUtil::throwError("user", JsonException::ERROR_EXISTS, "The user is in favorites already");
		}

		FavoriteUserManager::getInstance()->addFavoriteUser(user);
		updateProperties(user.user, reqJson);

		aRequest.setResponseBody(serializeUser(user.user));
		return http::status::ok;
	}

	api_return FavoriteUserApi::handleGetUser(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeUser(parseFavoriteUserParam(aRequest)));
		return http::status::ok;
	}

	api_return FavoriteUserApi::handleUpdateUser(ApiRequest& aRequest) {
		const auto user = parseFavoriteUserParam(aRequest);
		updateProperties(user, aRequest.getRequestBody());

		aRequest.setResponseBody(serializeUser(user));
		return http::status::ok;
	}

	api_return FavoriteUserApi::handleRemoveUser(ApiRequest& aRequest) {
		FavoriteUserManager::getInstance()->removeFavoriteUser(parseFavoriteUserParam(aRequest));
		return http::status::no_content;
	}

	void FavoriteUserApi::on(FavoriteUserManagerListener::FavoriteUserAdded, const FavoriteUser& aUser) noexcept {
		view.onItemAdded(getInfo(aUser.getUser()));

		maybeSend("favorite_user_added", [&] {
			return serializeUser(aUser.getUser());
		});
	}

	void FavoriteUserApi::on(FavoriteUserManagerListener::FavoriteUserRemoved, const FavoriteUser& aUser) noexcept {
		view.onItemRemoved(getInfo(aUser.getUser()));

		{
			WLock l(cs);
			infos.erase(aUser.getUser()->getCID());
		}

		maybeSend("favorite_user_removed", [&] {
			return Serializer::serializeHintedUser(HintedUser(aUser.getUser(), aUser.getUrl()));
		});
	}

	void FavoriteUserApi::on(FavoriteUserManagerListener::FavoriteUserUpdated, const UserPtr& aUser) noexcept {
		view.onItemUpdated(getInfo(aUser), toPropertyIdSet(FavoriteUserUtils::properties));

		maybeSend("favorite_user_updated", [&] {
			return serializeUser(aUser);
		});
	}

	void FavoriteUserApi::on(FavoriteUserManagerListener::SlotsUpdated, const UserPtr& aUser) noexcept {
		// The flags are sent with the user
		if (aUser->isFavorite()) {
			view.onItemUpdated(getInfo(aUser), { FavoriteUserUtils::PROP_USER });
		}
	}

	void FavoriteUserApi::on(ClientManagerListener::UserConnected, const OnlineUser& aUser, bool aWasOffline) noexcept {
		if (!aWasOffline || !aUser.getUser()->isFavorite()) {
			return;
		}

		maybeSend("favorite_user_connected", [&] {
			return serializeUser(aUser.getUser());
		});
	}
}
