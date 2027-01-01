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

#ifndef DCPLUSPLUS_DCPP_FAVORITEUSERUTILS_H
#define DCPLUSPLUS_DCPP_FAVORITEUSERUTILS_H

#include <api/common/Property.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/favorites/FavoriteUser.h>
#include <airdcpp/user/User.h>


namespace webserver {
	// Favorite users have no shared pointers in the core that could be used in views
	class FavoriteUserInfo {
	public:
		explicit FavoriteUserInfo(const UserPtr& aUser) : user(aUser) {}

		string getToken() const noexcept {
			return user->getCID().toBase32();
		}

		const UserPtr& getUser() const noexcept {
			return user;
		}
	private:
		const UserPtr user;
	};

	using FavoriteUserInfoPtr = std::shared_ptr<FavoriteUserInfo>;

	class FavoriteUserUtils {
	public:
		static const PropertyList properties;
		static const PropertyItemHandler<FavoriteUserInfoPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,
			PROP_USER,
			PROP_DESCRIPTION,
			PROP_HUBS,
			PROP_LAST_SEEN,
			PROP_AUTO_GRANT_SLOT,
			PROP_IGNORE_SPEED_LIMIT,
			PROP_LAST
		};

		static json serializeProperty(const FavoriteUserInfoPtr& aItem, int aPropertyName) noexcept;

		static int compareItems(const FavoriteUserInfoPtr& a, const FavoriteUserInfoPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const FavoriteUserInfoPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const FavoriteUserInfoPtr& aItem, int aPropertyName) noexcept;
	private:
		// The user may have been removed from favorites already, default information is returned in such case
		static FavoriteUser getFavoriteUser(const FavoriteUserInfoPtr& aItem) noexcept;

		// Uses a hub where the user is online when possible
		static HintedUser getHintedUser(const FavoriteUserInfoPtr& aItem) noexcept;

		// Current hubs, or the last known one for offline users
		static string getHubs(const FavoriteUserInfoPtr& aItem) noexcept;
	};
}

#endif
