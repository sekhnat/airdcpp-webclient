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

#ifndef DCPLUSPLUS_DCPP_AUTOSEARCHUTILS_H
#define DCPLUSPLUS_DCPP_AUTOSEARCHUTILS_H

#ifdef HAVE_CORE_MODULES

#include <api/common/Property.h>

#include <airdcpp/modules/AutoSearch.h>


namespace webserver {
	class AutoSearchUtils {
	public:
		static const PropertyList properties;
		static const PropertyItemHandler<AutoSearchPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,

			// General
			PROP_DISPLAY_NAME,
			PROP_SEARCH_STRING,
			PROP_ENABLED,
			PROP_FILE_TYPE,
			PROP_ACTION,
			PROP_TARGET,
			PROP_REMOVE_AFTER_HIT,
			PROP_EXPIRE_TIME,
			PROP_GROUP,

			// State
			PROP_STATUS,
			PROP_LAST_SEARCH,
			PROP_TIME_ADDED,
			PROP_PRIORITY,
			PROP_LAST_ERROR,
			PROP_BUNDLES,

			// Matching
			PROP_MATCH_METHOD,
			PROP_MATCH_PATTERN,
			PROP_MATCH_FULL_PATH,
			PROP_EXCLUDED,
			PROP_USER_PATTERN,
			PROP_USER_EXCLUDE,
			PROP_CHECK_QUEUED,
			PROP_CHECK_SHARED,

			// Times
			PROP_SEARCH_DAYS,
			PROP_START_TIME,
			PROP_END_TIME,

			// Incrementation
			PROP_USE_PARAMS,
			PROP_CURRENT_NUMBER,
			PROP_MAX_NUMBER,
			PROP_NUMBER_LENGTH,

			PROP_LAST
		};

		static json serializeProperty(const AutoSearchPtr& aItem, int aPropertyName) noexcept;

		static int compareItems(const AutoSearchPtr& a, const AutoSearchPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const AutoSearchPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const AutoSearchPtr& aItem, int aPropertyName) noexcept;

		// Parses the properties that exist in the JSON
		// The returned functions are for setting the new values for an item
		// aItem is the current item (or a new one), it's used only for validation
		using UpdateList = vector<std::function<void(AutoSearch&)>>;
		static UpdateList parseProperties(const json& aJson, const AutoSearch& aItem);

		// IDs of the matching methods, used for RSS filters as well
		static string serializeMatchMethod(StringMatch::Method aMethod) noexcept;
		static StringMatch::Method parseMatchMethod(const string& aFieldName, const string& aId);

		// Throws if the pattern can't be used with the method
		static void validatePattern(const string& aFieldName, const string& aPattern, StringMatch::Method aMethod);

		// Empty paths are allowed
		static string parseTargetDirectory(const string& aFieldName, const string& aPath);

		// Returns nullopt if the field doesn't exist, null is converted to an empty string
		static optional<string> parseOptionalString(const string& aFieldName, const json& aJson);

		static constexpr auto MIN_SEARCH_STRING_LENGTH = 5;
	private:
		static json serializeBundles(const AutoSearchPtr& aItem) noexcept;
	};
}

#endif // HAVE_CORE_MODULES

#endif
