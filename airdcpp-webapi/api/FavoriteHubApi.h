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

#ifndef DCPLUSPLUS_DCPP_FAVORITEHUBAPI_H
#define DCPLUSPLUS_DCPP_FAVORITEHUBAPI_H

#include <api/FavoriteHubUtils.h>

#include <api/common/ListViewController.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/favorites/FavHubGroup.h>
#include <airdcpp/favorites/FavoriteManagerListener.h>


namespace webserver {
	class FavoriteHubApi : public SubscribableApiModule, private FavoriteManagerListener {
	public:
		FavoriteHubApi(Session* aSession);
		~FavoriteHubApi();
	private:
		api_return handleAddHub(ApiRequest& aRequest);
		api_return handleRemoveHub(ApiRequest& aRequest);
		api_return handleUpdateHub(ApiRequest& aRequest);

		api_return handleGetHubs(ApiRequest& aRequest);
		api_return handleGetHub(ApiRequest& aRequest);

		api_return handleGetGroups(ApiRequest& aRequest);
		api_return handleAddGroup(ApiRequest& aRequest);
		api_return handleGetGroup(ApiRequest& aRequest);
		api_return handleUpdateGroup(ApiRequest& aRequest);
		api_return handleRemoveGroup(ApiRequest& aRequest);

		void updateProperties(FavoriteHubEntryPtr& aEntry, const json& j, bool aNewHub);

		static json serializeGroup(const FavHubGroup& aGroup) noexcept;
		static json serializeGroups() noexcept;
		static FavHubGroups getGroups() noexcept;

		// Save the groups and apply the settings for connected hubs
		static void saveGroups(const FavHubGroups& aGroups) noexcept;

		// Change group of all hubs in the old group
		static void moveGroupHubs(const string& aOldGroup, const string& aNewGroup) noexcept;

		// Throws if the group doesn't exist
		static string parseGroupParam(ApiRequest& aRequest, const FavHubGroups& aGroups);

		// Throws if the name is in use, a possible existing name of the group being updated can be provided
		static string parseGroupName(const json& aJson, const FavHubGroups& aGroups, const string& aCurrentName);

		void on(FavoriteManagerListener::FavoriteHubAdded, const FavoriteHubEntryPtr& /*e*/)  noexcept override;
		void on(FavoriteManagerListener::FavoriteHubRemoved, const FavoriteHubEntryPtr& e) noexcept override;
		void on(FavoriteManagerListener::FavoriteHubUpdated, const FavoriteHubEntryPtr& e) noexcept override;
		void on(FavoriteManagerListener::FavoriteHubsUpdated) noexcept override;

		typedef ListViewController<FavoriteHubEntryPtr, FavoriteHubUtils::PROP_LAST> HubView;
		HubView view;

		static FavoriteHubEntryList getEntryList() noexcept;

		FavoriteHubEntryPtr parseFavoriteHubParam(ApiRequest& aRequest);
	};
}

#endif