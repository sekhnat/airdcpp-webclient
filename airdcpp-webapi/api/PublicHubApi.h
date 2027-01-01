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

#ifndef DCPLUSPLUS_DCPP_PUBLICHUBAPI_H
#define DCPLUSPLUS_DCPP_PUBLICHUBAPI_H

#ifdef HAVE_CORE_MODULES

#include <api/common/ListViewController.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/modules/HublistManager.h>


namespace webserver {
	class PublicHubInfo {
	public:
		PublicHubInfo(const HublistEntry& aEntry, int aListId) : entry(aEntry), listId(aListId), token(tokenCounter++) { }

		const HublistEntry& getEntry() const noexcept { return entry; }
		int getListId() const noexcept { return listId; }
		uint32_t getToken() const noexcept { return token; }
	private:
		const HublistEntry entry;
		const int listId;

		inline static std::atomic<uint32_t> tokenCounter = 1;
		const uint32_t token;
	};

	using PublicHubInfoPtr = std::shared_ptr<PublicHubInfo>;

	class PublicHubApi : public SubscribableApiModule, private HublistManagerListener {
	public:
		explicit PublicHubApi(Session* aSession);
		~PublicHubApi() override;
	private:
		static const PropertyList properties;
		static const PropertyItemHandler<PublicHubInfoPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,
			PROP_NAME,
			PROP_DESCRIPTION,
			PROP_HUB_URL,
			PROP_USERS,
			PROP_COUNTRY,
			PROP_SHARED,
			PROP_MIN_SHARE,
			PROP_MIN_SLOTS,
			PROP_MAX_HUBS,
			PROP_MAX_USERS,
			PROP_RELIABILITY,
			PROP_RATING,
			PROP_LIST_ID,
			PROP_LAST
		};

		static json serializeProperty(const PublicHubInfoPtr& aItem, int aPropertyName) noexcept;
		static int compareItems(const PublicHubInfoPtr& a, const PublicHubInfoPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const PublicHubInfoPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const PublicHubInfoPtr& aItem, int aPropertyName) noexcept;

		static vector<PublicHubInfoPtr> getHubs(int aListId) noexcept;

		// Hubs from all loaded lists
		static vector<PublicHubInfoPtr> getAllHubs() noexcept;

		static json serializeList(const HublistManager::ListInfo& aList) noexcept;
		static json serializeLists() noexcept;

		// Throws if there is no such list
		static HublistManager::ListInfo parseListParam(ApiRequest& aRequest);

		// Use a new list in the setting
		static void saveLists(const vector<HublistManager::ListInfo>& aLists) noexcept;

		api_return handleGetLists(ApiRequest& aRequest);
		api_return handleAddList(ApiRequest& aRequest);
		api_return handleResetLists(ApiRequest& aRequest);
		api_return handleRemoveList(ApiRequest& aRequest);
		api_return handleMoveList(ApiRequest& aRequest);
		api_return handleLoadList(ApiRequest& aRequest);
		api_return handleGetHubs(ApiRequest& aRequest);

		void on(HublistManagerListener::ListUpdated, int aListId, bool aHubsChanged) noexcept override;
		void on(HublistManagerListener::ListsChanged) noexcept override;

		using PublicHubView = ListViewController<PublicHubInfoPtr, PROP_LAST>;
		PublicHubView view;
	};
}

#endif // HAVE_CORE_MODULES

#endif
