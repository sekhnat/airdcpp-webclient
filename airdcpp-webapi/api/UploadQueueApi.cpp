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

#include <api/UploadQueueApi.h>

#include <api/common/Deserializer.h>

#include <airdcpp/transfer/upload/UploadManager.h>
#include <airdcpp/transfer/upload/UploadQueueManager.h>


namespace webserver {
	UploadQueueApi::UploadQueueApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::TRANSFERS),
		view("upload_queue_view", this, UploadQueueUtils::propertyHandler, getItems)
	{
		createSubscriptions({
			"upload_queue_item_added",
			"upload_queue_item_updated",
			"upload_queue_item_removed"
		});

		METHOD_HANDLER(Access::TRANSFERS, METHOD_GET,		(),										UploadQueueApi::handleGetItems);
		METHOD_HANDLER(Access::TRANSFERS, METHOD_DELETE,	(EXACT_PARAM("users"), CID_PARAM),		UploadQueueApi::handleRemoveUser);

		UploadManager::getInstance()->getQueue().addListener(this);
	}

	UploadQueueApi::~UploadQueueApi() {
		UploadManager::getInstance()->getQueue().removeListener(this);
	}

	vector<UploadQueueItemPtr> UploadQueueApi::getItems() noexcept {
		vector<UploadQueueItemPtr> ret;
		for (const auto& user : UploadManager::getInstance()->getQueue().getUploadQueue()) {
			ranges::copy(user.files, back_inserter(ret));
		}

		return ret;
	}

	api_return UploadQueueApi::handleGetItems(ApiRequest& aRequest) {
		aRequest.setResponseBody(Serializer::serializeItemList(UploadQueueUtils::propertyHandler, getItems()));
		return http::status::ok;
	}

	api_return UploadQueueApi::handleRemoveUser(ApiRequest& aRequest) {
		auto user = Deserializer::getUser(aRequest.getCIDParam(), false);
		UploadManager::getInstance()->getQueue().clearUserFiles(user);
		return http::status::no_content;
	}

	void UploadQueueApi::on(UploadQueueManagerListener::QueueAdd, const UploadQueueItemPtr& aItem) noexcept {
		view.onItemAdded(aItem);

		maybeSend("upload_queue_item_added", [&] {
			return Serializer::serializeItem(aItem, UploadQueueUtils::propertyHandler);
		});
	}

	void UploadQueueApi::on(UploadQueueManagerListener::QueueItemRemove, const UploadQueueItemPtr& aItem) noexcept {
		view.onItemRemoved(aItem);

		maybeSend("upload_queue_item_removed", [&] {
			return Serializer::serializeItem(aItem, UploadQueueUtils::propertyHandler);
		});
	}

	void UploadQueueApi::on(UploadQueueManagerListener::QueueItemUpdate, const UploadQueueItemPtr& aItem) noexcept {
		view.onItemUpdated(aItem, { UploadQueueUtils::PROP_POSITION });

		maybeSend("upload_queue_item_updated", [&] {
			return Serializer::serializeItem(aItem, UploadQueueUtils::propertyHandler);
		});
	}
}
