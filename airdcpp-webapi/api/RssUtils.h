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

#ifndef DCPLUSPLUS_DCPP_RSSUTILS_H
#define DCPLUSPLUS_DCPP_RSSUTILS_H

#ifdef HAVE_CORE_MODULES

#include <api/common/Property.h>

#include <airdcpp/core/types/DupeType.h>
#include <airdcpp/modules/RSSManager.h>


namespace webserver {
	class RssFeedUtils {
	public:
		static const PropertyList properties;
		static const PropertyItemHandler<RSSPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,
			PROP_NAME,
			PROP_URL,
			PROP_ENABLED,
			PROP_UPDATE_INTERVAL,
			PROP_LAST_UPDATE,
			PROP_LAST_ERROR,
			PROP_ENTRY_COUNT,
			PROP_FILTERS,
			PROP_LAST
		};

		static json serializeProperty(const RSSPtr& aItem, int aPropertyName) noexcept;

		static int compareItems(const RSSPtr& a, const RSSPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const RSSPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const RSSPtr& aItem, int aPropertyName) noexcept;

		static json serializeFilter(const RSSFilter& aFilter) noexcept;
		// Groups that don't exist are accepted only if they are used by the current filters
		static RSSFilter parseFilter(const json& aJson, const vector<RSSFilter>& aCurrentFilters);
	};

	class RssEntryUtils {
	public:
		static const PropertyList properties;
		static const PropertyItemHandler<RSSDataPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,
			PROP_TITLE,
			PROP_LINK,
			PROP_TIME,
			PROP_TIME_ADDED,
			PROP_FEED,
			PROP_FEED_ID,
			PROP_DUPE,
			PROP_AUTO_SEARCH,
			PROP_LAST
		};

		static json serializeProperty(const RSSDataPtr& aItem, int aPropertyName) noexcept;

		static int compareItems(const RSSDataPtr& a, const RSSDataPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const RSSDataPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const RSSDataPtr& aItem, int aPropertyName) noexcept;

		// Publishing time, or the time when the entry was added if it's not known
		static time_t getTime(const RSSDataPtr& aItem) noexcept;
	private:
		// Only release names are checked
		static DupeType getDupe(const RSSDataPtr& aItem) noexcept;
	};
}

#endif // HAVE_CORE_MODULES

#endif
