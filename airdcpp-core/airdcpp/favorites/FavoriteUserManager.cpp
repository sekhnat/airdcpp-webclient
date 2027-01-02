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
#include <airdcpp/favorites/FavoriteUserManager.h>

#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/connection/ConnectionManager.h>
#include <airdcpp/transfer/download/Download.h>
#include <airdcpp/transfer/download/DownloadManager.h>
#include <airdcpp/favorites/FavoriteManager.h>
#include <airdcpp/user/HintedUser.h>
#include <airdcpp/message/Message.h>
#include <airdcpp/favorites/ReservedSlotManager.h>
#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/core/io/xml/SimpleXML.h>
#include <airdcpp/transfer/upload/UploadManager.h>

namespace dcpp {

using ranges::find_if;

#define FAVORITE_USERS_HOOK_ID "favorite_users"
FavoriteUserManager::FavoriteUserManager() : 
	reservedSlots(make_unique<ReservedSlotManager>([this](const UserPtr& aUser) { 
		fire(FavoriteUserManagerListener::SlotsUpdated(), aUser); 
		ClientManager::getInstance()->userUpdated(aUser);
	})) 
{
	ClientManager::getInstance()->addListener(this);
	FavoriteManager::getInstance()->addListener(this);

	ConnectionManager::getInstance()->addListener(this);
	DownloadManager::getInstance()->addListener(this);
	TimerManager::getInstance()->addListener(this);

	ClientManager::getInstance()->incomingPrivateMessageHook.addSubscriber(ActionHookSubscriber(FAVORITE_USERS_HOOK_ID, STRING(FAVORITE_USERS), nullptr), HOOK_CALLBACK(FavoriteUserManager::onPrivateMessage));
	ClientManager::getInstance()->incomingHubMessageHook.addSubscriber(ActionHookSubscriber(FAVORITE_USERS_HOOK_ID, STRING(FAVORITE_USERS), nullptr), HOOK_CALLBACK(FavoriteUserManager::onHubMessage));

	UploadManager::getInstance()->slotTypeHook.addSubscriber(ActionHookSubscriber(FAVORITE_USERS_HOOK_ID, STRING(FAVORITE_USERS), nullptr), HOOK_CALLBACK(FavoriteUserManager::onSlotType));
}

FavoriteUserManager::~FavoriteUserManager() {
	ClientManager::getInstance()->removeListener(this);
	FavoriteManager::getInstance()->removeListener(this);

	ConnectionManager::getInstance()->removeListener(this);
	DownloadManager::getInstance()->removeListener(this);
	TimerManager::getInstance()->removeListener(this);
}

FavoriteUser FavoriteUserManager::createUser(const UserPtr& aUser, const string& aUrl) {
	string nick;
	int64_t seen = 0;
	string hubUrl = aUrl;

	//prefer to use the add nick
	auto ou = ClientManager::getInstance()->findOnlineUser(aUser->getCID(), aUrl);
	if (!ou) {
		//offline
		auto ofu = ClientManager::getInstance()->getOfflineUser(aUser->getCID());
		if (ofu) {
			nick = ofu->getNick();
			seen = ofu->getLastSeen();
			hubUrl = ofu->getUrl();
		}
	} else {
		nick = ou->getIdentity().getNick();
		if (hubUrl.empty()) {
			hubUrl = ou->getHubUrl();
		}
	}

	auto fu = FavoriteUser(aUser, nick, hubUrl, aUser->getCID().toBase32());
	fu.setLastSeen(seen);
	return fu;
}

void FavoriteUserManager::addFavoriteUser(const HintedUser& aUser) noexcept {
	if(aUser.user == ClientManager::getInstance()->getMe()) // we cant allow adding ourself as a favorite user :P
		return;

	{
		RLock l(cs);
		if(users.contains(aUser.user->getCID())) {
			return;
		}
	}

	auto fu = createUser(aUser.user, aUser.hint);
	{
		WLock l (cs);
		users.try_emplace(aUser.user->getCID(), fu);
	}

	aUser.user->setFlag(User::FAVORITE);
	fire(FavoriteUserManagerListener::FavoriteUserAdded(), fu);
	ClientManager::getInstance()->userUpdated(aUser.user);
	setDirty();
}

void FavoriteUserManager::addSavedUser(const UserPtr& aUser) noexcept {
	if (aUser == ClientManager::getInstance()->getMe()) // no reason saving ourself
		return;

	{
		RLock l(cs);
		if (savedUsers.contains(aUser)) {
			return;
		}
	}

	{
		WLock l(cs);
		savedUsers.emplace(aUser);
	}
	setDirty();
}

void FavoriteUserManager::removeFavoriteUser(const UserPtr& aUser) noexcept {
	optional<FavoriteUser> fu;

	{
		WLock l(cs);
		auto i = users.find(aUser->getCID());
		if (i != users.end()) {
			aUser->unsetFlag(User::FAVORITE);
			fu = i->second;
			users.erase(i);
		}
	}

	if (fu) {
		fire(FavoriteUserManagerListener::FavoriteUserRemoved(), *fu);
		ClientManager::getInstance()->userUpdated(aUser);
		setDirty();
	}
}

optional<FavoriteUser> FavoriteUserManager::getFavoriteUser(const UserPtr &aUser) const noexcept {
	RLock l(cs);
	auto i = users.find(aUser->getCID());
	return i == users.end() ? optional<FavoriteUser>() : i->second;
}

UserList FavoriteUserManager::getFavoriteUsers() const noexcept {
	UserList ret;

	RLock l(cs);
	for (const auto& u : users | views::values) {
		ret.push_back(u.getUser());
	}

	return ret;
}


void FavoriteUserManager::updateFavoriteUser(const UserPtr& aUser, const std::function<void(FavoriteUser&)>& aUpdateF) noexcept {
	{
		WLock l(cs);
		auto i = users.find(aUser->getCID());
		if (i == users.end()) {
			return;
		}

		aUpdateF(i->second);
	}

	fire(FavoriteUserManagerListener::FavoriteUserUpdated(), aUser);
	setDirty();
}

void FavoriteUserManager::setLimiterOverride(const UserPtr& aUser, bool aOverride) noexcept {
	updateFavoriteUser(aUser, [aOverride](FavoriteUser& aFavoriteUser) {
		if (aOverride)
			aFavoriteUser.setFlag(FavoriteUser::FLAG_SUPERUSER);
		else
			aFavoriteUser.unsetFlag(FavoriteUser::FLAG_SUPERUSER);
	});
}

void FavoriteUserManager::changeLimiterOverride(const UserPtr& aUser) noexcept {
	auto favoriteUser = getFavoriteUser(aUser);
	if (favoriteUser) {
		setLimiterOverride(aUser, !favoriteUser->isSet(FavoriteUser::FLAG_SUPERUSER));
	}
}

void FavoriteUserManager::saveFavoriteUsers(SimpleXML& aXml) noexcept {
	aXml.addTag("Users");
	aXml.stepIn();

	{
		RLock l(cs);
		for (const auto& [cid, user] : users) {
			aXml.addTag("User");
			aXml.addChildAttrib("LastSeen", user.getLastSeen());
			aXml.addChildAttrib("GrantSlot", user.isSet(FavoriteUser::FLAG_GRANTSLOT));
			aXml.addChildAttrib("SuperUser", user.isSet(FavoriteUser::FLAG_SUPERUSER));
			aXml.addChildAttrib("UserDescription", user.getDescription());
			aXml.addChildAttrib("Nick", user.getNick());
			aXml.addChildAttrib("URL", user.getUrl());
			aXml.addChildAttrib("CID", cid.toBase32());
			aXml.addChildAttrib("Favorite", true);
		}

		for (auto& s : savedUsers) {
			auto u = createUser(s, Util::emptyString);
			aXml.addTag("User");
			aXml.addChildAttrib("LastSeen", u.getLastSeen());
			aXml.addChildAttrib("Nick", u.getNick());
			aXml.addChildAttrib("URL", u.getUrl());
			aXml.addChildAttrib("CID", s->getCID().toBase32());
			aXml.addChildAttrib("Favorite", false);
		}
	}

	aXml.stepOut();
}

void FavoriteUserManager::loadFavoriteUsers(SimpleXML& aXml) {
	if (aXml.findChild("Users")) {
		aXml.stepIn();
		while (aXml.findChild("User")) {
			const string& cid = aXml.getChildAttrib("CID");
			const string& nick = aXml.getChildAttrib("Nick");
			const string& hubUrl = aXml.getChildAttrib("URL");
			bool isFavorite = Util::toBool(Util::toInt(aXml.getChildAttrib("Favorite", "1")));
			auto lastSeen = aXml.getTimeChildAttrib("LastSeen");
			auto u = ClientManager::getInstance()->loadUser(cid, hubUrl, nick, lastSeen);
			if(!u || !isFavorite)
				continue;

			u->setFlag(User::FAVORITE);
			const auto& cidUserPair = users.try_emplace(u->getCID(), u, nick, hubUrl, u->getCID().toBase32()).first;

			if (aXml.getBoolChildAttrib("GrantSlot"))
				cidUserPair->second.setFlag(FavoriteUser::FLAG_GRANTSLOT);
			if (aXml.getBoolChildAttrib("SuperUser"))
				cidUserPair->second.setFlag(FavoriteUser::FLAG_SUPERUSER);

			cidUserPair->second.setLastSeen(lastSeen);
			cidUserPair->second.setDescription(aXml.getChildAttrib("UserDescription"));
			
		}
		aXml.stepOut();
	}

	aXml.resetCurrentChild();
}

bool FavoriteUserManager::hasSlot(const UserPtr& aUser) const noexcept {
	{
		RLock l(cs);
		auto i = users.find(aUser->getCID());
		if (i != users.end() && i->second.isSet(FavoriteUser::FLAG_GRANTSLOT)) {
			return true;
		}
	}

	return reservedSlots->hasReservedSlot(aUser);
}

time_t FavoriteUserManager::getLastSeen(const UserPtr& aUser) const noexcept {
	RLock l(cs);
	auto i = users.find(aUser->getCID());
	if(i == users.end())
		return 0;
	return i->second.getLastSeen();
}

void FavoriteUserManager::setAutoGrant(const UserPtr& aUser, bool grant) noexcept {
	updateFavoriteUser(aUser, [grant](FavoriteUser& aFavoriteUser) {
		if (grant)
			aFavoriteUser.setFlag(FavoriteUser::FLAG_GRANTSLOT);
		else
			aFavoriteUser.unsetFlag(FavoriteUser::FLAG_GRANTSLOT);
	});
}

void FavoriteUserManager::setUserDescription(const UserPtr& aUser, const string& description) noexcept {
	updateFavoriteUser(aUser, [&description](FavoriteUser& aFavoriteUser) {
		aFavoriteUser.setDescription(description);
	});
}

void FavoriteUserManager::on(ClientManagerListener::UserDisconnected, const UserPtr& user, bool wentOffline) noexcept {
	if (!user->isFavorite()) {
		return;
	}

	if (wentOffline) {
		updateFavoriteUser(user, [](FavoriteUser& aFavoriteUser) {
			aFavoriteUser.setLastSeen(GET_TIME());
		});
	} else {
		fire(FavoriteUserManagerListener::FavoriteUserUpdated(), user);
	}
}

void FavoriteUserManager::on(ClientManagerListener::UserConnected, const OnlineUser& aUser, bool /*wasOffline*/) noexcept {
	UserPtr user = aUser.getUser();

	if(user->isSet(User::FAVORITE))
		fire(FavoriteUserManagerListener::FavoriteUserUpdated(), user);
}

void FavoriteUserManager::on(FavoriteManagerListener::Save, SimpleXML& xml) noexcept {
	saveFavoriteUsers(xml);
}

void FavoriteUserManager::on(FavoriteManagerListener::Load, SimpleXML& xml) noexcept {
	loadFavoriteUsers(xml);
}

void FavoriteUserManager::setDirty() noexcept {
	FavoriteManager::getInstance()->setDirty();
}

void FavoriteUserManager::on(ConnectionManagerListener::UserSet, UserConnection* aUserConnection) noexcept {
	const auto& user = aUserConnection->getUser();
	if (user->isSet(User::FAVORITE)) {
		auto favoriteUser = getFavoriteUser(user);
		if (favoriteUser && favoriteUser->isSet(FavoriteUser::FLAG_SUPERUSER)) {
			aUserConnection->setUseLimiter(false);
		}
	}
}

void FavoriteUserManager::on(DownloadManagerListener::Tick, const DownloadList& aDownloads, uint64_t aTick) noexcept {
	if (SETTING(FAV_DL_SPEED) == 0) {
		return;
	}

	for (const auto d : aDownloads) {
		auto fstusr = d->getHintedUser();
		auto speed = d->getAverageSpeed();
		if (speed > Util::convertSize(SETTING(FAV_DL_SPEED), Util::KB) && (aTick - d->getStart()) > 7000 && !fstusr.user->isFavorite()) {
			pendingFastUsers.emplace_back(fstusr, "!fast user! (" + Util::toString(speed / 1000) + "KB/s)");
		}
	}
}

void FavoriteUserManager::on(TimerManagerListener::Second, uint64_t) noexcept {
	for (const auto& [user, description] : std::exchange(pendingFastUsers, {})) {
		// There may be several downloads from the same user
		if (!user.user->isFavorite()) {
			addFavoriteUser(user);
			setUserDescription(user, description);
		}
	}
}

ActionHookResult<MessageHighlightList> FavoriteUserManager::formatFavoriteUsers(const ChatMessagePtr& aMessage, const ActionHookResultGetter<MessageHighlightList>& aResultGetter) noexcept {
	MessageHighlightList highlights;

	{
		RLock l(cs);
		for (const auto& favUser: users | views::values) {
			decltype(auto) nick = favUser.getNick();
			if (nick.empty()) continue;

			size_t start = string::npos;
			size_t pos = 0;
			while ((start = aMessage->getText().find(nick, pos)) != string::npos) {
				auto lMyNickEnd = start + nick.size();
				pos = lMyNickEnd;

				highlights.emplace_back(make_shared<MessageHighlight>(start, nick, MessageHighlight::HighlightType::TYPE_USER, MessageHighlight::TAG_FAVORITE));
			}
		}
	}

	return aResultGetter.getData(highlights);
}

ActionHookResult<MessageHighlightList> FavoriteUserManager::onPrivateMessage(const ChatMessagePtr& aMessage, const ActionHookResultGetter<MessageHighlightList>& aResultGetter) noexcept {
	return formatFavoriteUsers(aMessage, aResultGetter);
}

ActionHookResult<MessageHighlightList> FavoriteUserManager::onHubMessage(const ChatMessagePtr& aMessage, const ActionHookResultGetter<MessageHighlightList>& aResultGetter) noexcept {
	return formatFavoriteUsers(aMessage, aResultGetter);
}

ActionHookResult<OptionalTransferSlot> FavoriteUserManager::onSlotType(const UserConnection& aUserConnection, const ParsedUpload&, const ActionHookResultGetter<OptionalTransferSlot>& aResultGetter) const noexcept {
	auto autoGrant = hasSlot(aUserConnection.getHintedUser());
	if (autoGrant) {
		return aResultGetter.getData(TransferSlot(TransferSlot::Type::USERSLOT, FAVORITE_USERS_HOOK_ID));
	}

	return aResultGetter.getData(nullopt);
}

} // namespace dcpp
