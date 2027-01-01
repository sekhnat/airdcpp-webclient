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

#ifndef DCPLUSPLUS_DCPP_UPLOADQUEUEUTILS_H
#define DCPLUSPLUS_DCPP_UPLOADQUEUEUTILS_H

#include <api/common/Property.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/transfer/upload/UploadQueueItem.h>


namespace webserver {
	class UploadQueueUtils {
	public:
		static const PropertyList properties;
		static const PropertyItemHandler<UploadQueueItemPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,
			PROP_NAME,
			PROP_PATH,
			PROP_TYPE,
			PROP_USER,
			PROP_SIZE,
			PROP_POSITION,
			PROP_TIME_ADDED,
			PROP_LAST
		};

		static json serializeProperty(const UploadQueueItemPtr& aItem, int aPropertyName) noexcept;

		static int compareItems(const UploadQueueItemPtr& a, const UploadQueueItemPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const UploadQueueItemPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const UploadQueueItemPtr& aItem, int aPropertyName) noexcept;
	};
}

#endif
