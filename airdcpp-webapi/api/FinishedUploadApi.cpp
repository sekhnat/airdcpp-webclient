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

#ifdef HAVE_CORE_MODULES

#include <api/FinishedUploadApi.h>

#include <api/common/Format.h>
#include <api/common/Serializer.h>

#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/modules/FinishedManager.h>
#include <airdcpp/util/PathUtil.h>


namespace webserver {
	const PropertyList FinishedUploadApi::properties = {
		{ PROP_NAME, "name", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_PATH, "path", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_TYPE, "type", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_USER, "user", TYPE_TEXT, SERIALIZE_CUSTOM, SORT_TEXT },
		{ PROP_HUBS, "hubs", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_SIZE, "size", TYPE_SIZE, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_SPEED, "speed", TYPE_SPEED, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_TIME_FINISHED, "time_finished", TYPE_TIME, SERIALIZE_NUMERIC, SORT_NUMERIC },
	};

	const PropertyItemHandler<FinishedItemPtr> FinishedUploadApi::propertyHandler = {
		properties,
		FinishedUploadApi::getStringInfo, FinishedUploadApi::getNumericInfo, FinishedUploadApi::compareItems, FinishedUploadApi::serializeProperty
	};

	FinishedUploadApi::FinishedUploadApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::TRANSFERS),
		view("finished_upload_view", this, propertyHandler, [] { return FinishedManager::getInstance()->getUploads(); })
	{
		createSubscriptions({
			"finished_upload_added",
			"finished_upload_removed",
			"finished_uploads_cleared"
		});

		METHOD_HANDLER(Access::TRANSFERS, METHOD_GET,		(),				FinishedUploadApi::handleGetItems);
		METHOD_HANDLER(Access::TRANSFERS, METHOD_DELETE,	(),				FinishedUploadApi::handleClear);
		METHOD_HANDLER(Access::TRANSFERS, METHOD_DELETE,	(TOKEN_PARAM),	FinishedUploadApi::handleRemoveItem);

		FinishedManager::getInstance()->addListener(this);
	}

	FinishedUploadApi::~FinishedUploadApi() {
		FinishedManager::getInstance()->removeListener(this);
	}

	api_return FinishedUploadApi::handleGetItems(ApiRequest& aRequest) {
		aRequest.setResponseBody(Serializer::serializeItemList(propertyHandler, FinishedManager::getInstance()->getUploads()));
		return http::status::ok;
	}

	api_return FinishedUploadApi::handleClear(ApiRequest&) {
		FinishedManager::getInstance()->removeAll();
		return http::status::no_content;
	}

	api_return FinishedUploadApi::handleRemoveItem(ApiRequest& aRequest) {
		const auto token = aRequest.getTokenParam();
		const auto item = FinishedManager::getInstance()->getUpload(static_cast<FinishedItemToken>(token));
		if (!item) {
			throw RequestException(http::status::not_found, "Finished upload " + Util::toString(token) + " was not found");
		}

		FinishedManager::getInstance()->remove(item);
		return http::status::no_content;
	}

	json FinishedUploadApi::serializeProperty(const FinishedItemPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_TYPE: return Serializer::serializeFileType(aItem->getTarget());
			case PROP_USER: return Serializer::serializeHintedUser(aItem->getUser());
		}

		dcassert(0);
		return nullptr;
	}

	int FinishedUploadApi::compareItems(const FinishedItemPtr&, const FinishedItemPtr&, int) noexcept {
		dcassert(0);
		return 0;
	}

	std::string FinishedUploadApi::getStringInfo(const FinishedItemPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_NAME: return PathUtil::getFileName(aItem->getTarget());
			case PROP_PATH: return PathUtil::getFilePath(aItem->getTarget());
			case PROP_TYPE: return Util::formatFileType(aItem->getTarget());
			case PROP_USER: return Format::nicksToString(aItem->getUser());
			case PROP_HUBS: return ClientManager::getInstance()->getFormattedHubNames(aItem->getUser());
			default: dcassert(0); return Util::emptyString;
		}
	}

	double FinishedUploadApi::getNumericInfo(const FinishedItemPtr& aItem, int aPropertyName) noexcept {
		switch (aPropertyName) {
			case PROP_SIZE: return (double)aItem->getSize();
			case PROP_SPEED: return (double)aItem->getAvgSpeed();
			case PROP_TIME_FINISHED: return (double)aItem->getTime();
			default: dcassert(0); return 0;
		}
	}

	void FinishedUploadApi::on(FinishedManagerListener::AddedUl, const FinishedItemPtr& aItem) noexcept {
		view.onItemAdded(aItem);
		maybeSend("finished_upload_added", [&] { return Serializer::serializeItem(aItem, propertyHandler); });
	}

	void FinishedUploadApi::on(FinishedManagerListener::RemovedUl, const FinishedItemPtr& aItem) noexcept {
		view.onItemRemoved(aItem);
		maybeSend("finished_upload_removed", [&] { return Serializer::serializeItem(aItem, propertyHandler); });
	}

	void FinishedUploadApi::on(FinishedManagerListener::ClearedUl) noexcept {
		if (view.isActive()) {
			view.resetItems();
		}

		maybeSend("finished_uploads_cleared", [] { return json(nullptr); });
	}
}

#endif // HAVE_CORE_MODULES
