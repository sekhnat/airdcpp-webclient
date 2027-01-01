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

#include <api/UploadQueueUtils.h>

#include <api/common/Format.h>
#include <api/common/Serializer.h>

#include <airdcpp/util/PathUtil.h>
#include <airdcpp/util/Util.h>


namespace webserver {
	const PropertyList UploadQueueUtils::properties = {
		{ PROP_NAME, "name", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_PATH, "path", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_TYPE, "type", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_USER, "user", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_SIZE, "size", TYPE_SIZE, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_POSITION, "position", TYPE_SIZE, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_TIME_ADDED, "time_added", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
	};

	const PropertyItemHandler<UploadQueueItemPtr> UploadQueueUtils::propertyHandler = {
		properties,
		UploadQueueUtils::getStringInfo, UploadQueueUtils::getNumericInfo, UploadQueueUtils::compareItems, UploadQueueUtils::serializeProperty
	};

	json UploadQueueUtils::serializeProperty(const UploadQueueItemPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_TYPE: return Serializer::serializeFileType(aItem->getFile());
			case PROP_USER: return Serializer::serializeHintedUser(aItem->getHintedUser());
		}

		dcassert(0);
		return nullptr;
	}

	int UploadQueueUtils::compareItems(const UploadQueueItemPtr&, const UploadQueueItemPtr&, int) noexcept {
		dcassert(0);
		return 0;
	}

	std::string UploadQueueUtils::getStringInfo(const UploadQueueItemPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_NAME: return PathUtil::getFileName(aItem->getFile());
			case PROP_PATH: return PathUtil::getFilePath(aItem->getFile());
			case PROP_TYPE: return Util::formatFileType(aItem->getFile());
			case PROP_USER: return Format::nicksToString(aItem->getHintedUser());
			default: dcassert(0); return Util::emptyString;
		}
	}

	double UploadQueueUtils::getNumericInfo(const UploadQueueItemPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_SIZE: return (double)aItem->getSize();
			case PROP_POSITION: return (double)aItem->getPos();
			case PROP_TIME_ADDED: return (double)aItem->getTime();
			default: dcassert(0); return 0;
		}
	}
}
