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

#include <api/FavoriteUserUtils.h>

#include <api/common/Format.h>
#include <api/common/Serializer.h>

#include <airdcpp/favorites/FavoriteManager.h>
#include <airdcpp/favorites/FavoriteUserManager.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/user/HintedUser.h>


namespace webserver {
	const PropertyList FavoriteUserUtils::properties = {
		{ PROP_USER, "user", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_CUSTOM },
		{ PROP_DESCRIPTION, "description", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_HUBS, "hubs", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_LAST_SEEN, "last_seen", TYPE_TIME, SERIALIZE_NUMERIC, SORT_CUSTOM },
		{ PROP_AUTO_GRANT_SLOT, "auto_grant_slot", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
		{ PROP_IGNORE_SPEED_LIMIT, "ignore_speed_limit", TYPE_NUMERIC_OTHER, SERIALIZE_BOOL, SORT_NUMERIC },
	};

	const PropertyItemHandler<FavoriteUserInfoPtr> FavoriteUserUtils::propertyHandler = {
		properties,
		FavoriteUserUtils::getStringInfo, FavoriteUserUtils::getNumericInfo, FavoriteUserUtils::compareItems, FavoriteUserUtils::serializeProperty
	};

	FavoriteUser FavoriteUserUtils::getFavoriteUser(const FavoriteUserInfoPtr& aItem) noexcept {
		auto favoriteUser = FavoriteUserManager::getInstance()->getFavoriteUser(aItem->getUser());
		return favoriteUser ? *favoriteUser : FavoriteUser(aItem->getUser(), Util::emptyString, Util::emptyString, aItem->getToken());
	}

	HintedUser FavoriteUserUtils::getHintedUser(const FavoriteUserInfoPtr& aItem) noexcept {
		auto url = getFavoriteUser(aItem).getUrl();
		auto onlineUser = ClientManager::getInstance()->findOnlineUser(aItem->getUser()->getCID(), url);
		return HintedUser(aItem->getUser(), onlineUser ? onlineUser->getHubUrl() : url);
	}

	string FavoriteUserUtils::getHubs(const FavoriteUserInfoPtr& aItem) noexcept {
		if (aItem->getUser()->isOnline()) {
			return ClientManager::getInstance()->getFormattedHubNames(getHintedUser(aItem));
		}

		// Last hub
		const auto url = getFavoriteUser(aItem).getUrl();
		auto favoriteHub = FavoriteManager::getInstance()->getFavoriteHubEntry(url);
		return favoriteHub ? favoriteHub->getName() : url;
	}

	json FavoriteUserUtils::serializeProperty(const FavoriteUserInfoPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_USER: return Serializer::serializeHintedUser(getHintedUser(aItem));
		}

		dcassert(0);
		return nullptr;
	}

	int FavoriteUserUtils::compareItems(const FavoriteUserInfoPtr& a, const FavoriteUserInfoPtr& b, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_USER: return Util::DefaultSort(getStringInfo(a, PROP_USER), getStringInfo(b, PROP_USER));
			case PROP_LAST_SEEN: {
				// Online users have been seen most recently
				if (a->getUser()->isOnline() != b->getUser()->isOnline()) {
					return a->getUser()->isOnline() ? 1 : -1;
				}

				return compare(getNumericInfo(a, PROP_LAST_SEEN), getNumericInfo(b, PROP_LAST_SEEN));
			}
		}

		dcassert(0);
		return 0;
	}

	std::string FavoriteUserUtils::getStringInfo(const FavoriteUserInfoPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_USER: return ClientManager::getInstance()->getFormattedNicks(getHintedUser(aItem));
			case PROP_DESCRIPTION: return getFavoriteUser(aItem).getDescription();
			case PROP_HUBS: return getHubs(aItem);
			default: dcassert(0); return Util::emptyString;
		}
	}

	double FavoriteUserUtils::getNumericInfo(const FavoriteUserInfoPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_LAST_SEEN: return (double)getFavoriteUser(aItem).getLastSeen();
			case PROP_AUTO_GRANT_SLOT: return (double)getFavoriteUser(aItem).isSet(FavoriteUser::FLAG_GRANTSLOT);
			case PROP_IGNORE_SPEED_LIMIT: return (double)getFavoriteUser(aItem).isSet(FavoriteUser::FLAG_SUPERUSER);
			default: dcassert(0); return 0;
		}
	}
}
