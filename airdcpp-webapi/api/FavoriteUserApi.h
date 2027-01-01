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

#ifndef DCPLUSPLUS_DCPP_FAVORITEUSERAPI_H
#define DCPLUSPLUS_DCPP_FAVORITEUSERAPI_H

#include <api/FavoriteUserUtils.h>

#include <api/common/ListViewController.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/favorites/FavoriteUserManagerListener.h>
#include <airdcpp/hub/ClientManagerListener.h>


namespace webserver {
	class FavoriteUserApi : public SubscribableApiModule, private FavoriteUserManagerListener, private ClientManagerListener {
	public:
		explicit FavoriteUserApi(Session* aSession);
		~FavoriteUserApi() override;
	private:
		api_return handleGetUsers(ApiRequest& aRequest);
		api_return handleAddUser(ApiRequest& aRequest);
		api_return handleGetUser(ApiRequest& aRequest);
		api_return handleUpdateUser(ApiRequest& aRequest);
		api_return handleRemoveUser(ApiRequest& aRequest);

		static void updateProperties(const UserPtr& aUser, const json& aJson);

		// Throws if the user isn't a favorite one
		UserPtr parseFavoriteUserParam(ApiRequest& aRequest) const;

		// Views require the same item object to be used for the user until it's removed
		FavoriteUserInfoPtr getInfo(const UserPtr& aUser) noexcept;
		vector<FavoriteUserInfoPtr> getInfoList() noexcept;

		json serializeUser(const UserPtr& aUser) noexcept;

		void on(FavoriteUserManagerListener::FavoriteUserAdded, const FavoriteUser& aUser) noexcept override;
		void on(FavoriteUserManagerListener::FavoriteUserRemoved, const FavoriteUser& aUser) noexcept override;
		void on(FavoriteUserManagerListener::FavoriteUserUpdated, const UserPtr& aUser) noexcept override;
		void on(FavoriteUserManagerListener::SlotsUpdated, const UserPtr& aUser) noexcept override;

		void on(ClientManagerListener::UserConnected, const OnlineUser& aUser, bool aWasOffline) noexcept override;

		mutable SharedMutex cs;
		unordered_map<CID, FavoriteUserInfoPtr> infos;

		using FavoriteUserView = ListViewController<FavoriteUserInfoPtr, FavoriteUserUtils::PROP_LAST>;
		FavoriteUserView view;
	};
}

#endif
