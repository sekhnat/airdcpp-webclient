/* 
 * Copyright (C) 2001-2024 Jacek Sieka, arnetheduck on gmail point com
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

#include "UploadQueueManager.h"

#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/connection/UserConnection.h>


namespace dcpp {

IncrementingIdCounter<UploadQueueItemToken> UploadQueueItem::idCounter;

UploadQueueItem::UploadQueueItem(const HintedUser& _user, const string& _file, int64_t _pos, int64_t _size) :
	pos(_pos), token(idCounter.next()), user(_user), file(_file), size(_size), time(GET_TIME()) {
}


using ranges::find_if;

UploadQueueManager::UploadQueueManager(FreeSlotF&& aFreeSlotF) noexcept : freeSlotF(std::move(aFreeSlotF)) {
	ClientManager::getInstance()->addListener(this);
	TimerManager::getInstance()->addListener(this);
}

UploadQueueManager::~UploadQueueManager() {
	TimerManager::getInstance()->removeListener(this);
	ClientManager::getInstance()->removeListener(this);
	{
		WLock l(cs);
		uploadQueue.clear();
	}
}

UserConnectResult UploadQueueManager::connectUser(const HintedUser& aUser, const string& aToken) noexcept {
	return ClientManager::getInstance()->connect(aUser, aToken, true);
}

optional<UserConnectResult> UploadQueueManager::connectUser(const HintedUser& aUser) noexcept {
	if (!aUser.user->isOnline()) {
		return nullopt;
	}

	bool connect = false;
	string token;

	optional<UserConnectResult> result;

	// find user in upload queue to connect with correct token
	{
		RLock l(cs);
		auto it = ranges::find_if(uploadQueue, [&](const UserPtr& u) { return u == aUser.user; });
		if (it != uploadQueue.cend()) {
			token = it->token;
			connect = true;
		}
	}

	if (connect) {
		result = connectUser(aUser, token);
	}

	return result;
}

size_t UploadQueueManager::addFailedUpload(const UserConnection& aSource, const string& aFile, int64_t aPos, int64_t aSize) noexcept {
	size_t queue_position = 0;
	UploadQueueItemPtr addedItem = nullptr, updatedItem = nullptr;

	Lock updateLock(updateCS);

	{
		WLock l(cs);
		auto it = ranges::find_if(uploadQueue, [&](const UserPtr& u) { ++queue_position; return u == aSource.getUser(); });
		if (it != uploadQueue.end()) {
			it->token = aSource.getConnectToken();

			auto fileIter = ranges::find_if(it->files, [&aFile](const auto& f) { return f->getFile() == aFile; });
			if (fileIter != it->files.end()) {
				if ((*fileIter)->getPos() == aPos) {
					return queue_position;
				}

				(*fileIter)->setPos(aPos);
				updatedItem = *fileIter;
			}
		}

		if (!updatedItem) {
			addedItem = std::make_shared<UploadQueueItem>(aSource.getHintedUser(), aFile, aPos, aSize);
			if (it == uploadQueue.end()) {
				++queue_position;

				WaitingUser wu(aSource.getHintedUser(), aSource.getConnectToken());
				wu.files.insert(addedItem);
				uploadQueue.push_back(wu);
			} else {
				it->files.insert(addedItem);
			}
		}
	}

	if (addedItem) {
		fire(UploadQueueManagerListener::QueueAdd(), addedItem);
	} else {
		fire(UploadQueueManagerListener::QueueItemUpdate(), updatedItem);
	}

	return queue_position;
}

optional<WaitingUser> UploadQueueManager::removeUserUnsafe(const UserPtr& aUser) noexcept {
	auto it = ranges::find_if(uploadQueue, [&](const UserPtr& u) { return u == aUser; });
	if (it == uploadQueue.end()) {
		return nullopt;
	}

	auto removed = *it;
	uploadQueue.erase(it);
	return removed;
}

void UploadQueueManager::fireRemoved(const optional<WaitingUser>& aRemovedUser) noexcept {
	if (!aRemovedUser) {
		return;
	}

	for (const auto& f: aRemovedUser->files) {
		fire(UploadQueueManagerListener::QueueItemRemove(), f);
	}

	fire(UploadQueueManagerListener::QueueUserRemove(), aRemovedUser->user.user);
}

void UploadQueueManager::clearUserFiles(const UserPtr& aUser) noexcept {
	Lock updateLock(updateCS);

	optional<WaitingUser> removed;
	{
		WLock l(cs);
		removed = removeUserUnsafe(aUser);
	}

	fireRemoved(removed);
}

void UploadQueueManager::removeQueue(const UserPtr& aUser) noexcept {
	Lock updateLock(updateCS);

	optional<WaitingUser> removed;
	{
		WLock l(cs);

		// remove file from upload queue
		removed = removeUserUnsafe(aUser);

		// remove user from notified list
		notifiedUsers.erase(aUser);
	}

	fireRemoved(removed);
}

bool UploadQueueManager::allowUser(const UserPtr& aUser) const noexcept {
	RLock l(cs);
	return (uploadQueue.empty() && notifiedUsers.empty()) || isNotifiedUserUnsafe(aUser);
}

void UploadQueueManager::notifyQueuedUsers(uint8_t aFreeSlots) noexcept {
	vector<WaitingUser> notifyList;

	{
		Lock updateLock(updateCS);
		vector<WaitingUser> removedUsers;

		{
			WLock l(cs);

			// Some of the free slots may be reserved for users who have been notified already
			auto freeSlots = static_cast<int>(aFreeSlots) - static_cast<int>(notifiedUsers.size());
			while (!uploadQueue.empty() && freeSlots > 0) {
				// let's keep him in the connectingList until he asks for a file
				auto wu = uploadQueue.front();
				uploadQueue.erase(uploadQueue.begin());
				removedUsers.push_back(wu);
				if (wu.user.user->isOnline()) {
					notifiedUsers[wu.user] = GET_TICK();
					notifyList.push_back(wu);
					freeSlots--;
				}
			}
		}

		for (const auto& wu: removedUsers) {
			fireRemoved(wu);
		}
	}

	for(const auto& wu: notifyList)
		connectUser(wu.user, wu.token);
}

void UploadQueueManager::on(TimerManagerListener::Minute, uint64_t aTick) noexcept {
	Lock updateLock(updateCS);
	vector<optional<WaitingUser>> removedUsers;

	{
		WLock l(cs);
		for (auto i = notifiedUsers.begin(); i != notifiedUsers.end();) {
			if ((i->second + (90 * 1000)) < aTick) {
				removedUsers.push_back(removeUserUnsafe(i->first));
				i = notifiedUsers.erase(i);
			} else
				++i;
		}
	}

	for (const auto& wu: removedUsers) {
		fireRemoved(wu);
	}
}

bool UploadQueueManager::isNotifiedUserUnsafe(const UserPtr& aUser) const noexcept {
	return notifiedUsers.contains(aUser); 
}

UploadQueueManager::SlotQueue UploadQueueManager::getUploadQueue() const noexcept {
	RLock l(cs); 
	return uploadQueue; 
}

void UploadQueueManager::on(TimerManagerListener::Second, uint64_t /*aTick*/) noexcept {
	notifyQueuedUsers(freeSlotF());
	fire(UploadQueueManagerListener::QueueUpdate());
}

void UploadQueueManager::on(ClientManagerListener::UserDisconnected, const UserPtr& aUser, bool aWentOffline) noexcept {
	if (aWentOffline) {
		clearUserFiles(aUser);
	}
}

} // namespace dcpp