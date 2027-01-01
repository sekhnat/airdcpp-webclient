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

#ifndef DCPLUSPLUS_DCPP_AUTOSEARCHAPI_H
#define DCPLUSPLUS_DCPP_AUTOSEARCHAPI_H

#ifdef HAVE_CORE_MODULES

#include <api/AutoSearchUtils.h>

#include <api/common/ListViewController.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/modules/AutoSearchManagerListener.h>


namespace webserver {
	class AutoSearchApi : public SubscribableApiModule, private AutoSearchManagerListener {
	public:
		explicit AutoSearchApi(Session* aSession);
		~AutoSearchApi() override;
	private:
		api_return handleGetItems(ApiRequest& aRequest);
		api_return handleAddItem(ApiRequest& aRequest);
		api_return handleGetItem(ApiRequest& aRequest);
		api_return handleUpdateItem(ApiRequest& aRequest);
		api_return handleRemoveItem(ApiRequest& aRequest);

		api_return handleSearch(ApiRequest& aRequest);
		api_return handleChangeNumber(ApiRequest& aRequest);
		api_return handleClearPaths(ApiRequest& aRequest);
		api_return handleClearError(ApiRequest& aRequest);

		api_return handleGetDefaults(ApiRequest& aRequest);
		api_return handleGetStatus(ApiRequest& aRequest);

		api_return handleGetGroups(ApiRequest& aRequest);
		api_return handleAddGroup(ApiRequest& aRequest);
		api_return handleRenameGroup(ApiRequest& aRequest);
		api_return handleMoveGroup(ApiRequest& aRequest);
		api_return handleRemoveGroup(ApiRequest& aRequest);

		// Throws if there is no such item
		static AutoSearchPtr parseItemParam(ApiRequest& aRequest);

		// Throws if the group doesn't exist
		static string parseExistingGroup(const json& aJson);

		// Throws if the name is invalid or in use
		static string parseNewGroup(const string& aFieldName, const json& aJson);

		// Throws if the search string is used by another item
		static void validateDuplicate(const json& aJson, const AutoSearchPtr& aItem);

		static AutoSearchPtr createDefaultItem(bool aEnabled) noexcept;
		static json serializeItem(const AutoSearchPtr& aItem) noexcept;

		void on(AutoSearchManagerListener::ItemAdded, const AutoSearchPtr& aItem) noexcept override;
		void on(AutoSearchManagerListener::ItemUpdated, const AutoSearchPtr& aItem, bool) noexcept override;
		void on(AutoSearchManagerListener::ItemRemoved, const AutoSearchPtr& aItem) noexcept override;

		void on(AutoSearchManagerListener::GroupsUpdated) noexcept override;

		using AutoSearchView = ListViewController<AutoSearchPtr, AutoSearchUtils::PROP_LAST>;
		AutoSearchView view;
	};
}

#endif // HAVE_CORE_MODULES

#endif
