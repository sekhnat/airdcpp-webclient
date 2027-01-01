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

#include <api/PublicHubApi.h>

#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/core/localization/ResourceManager.h>


namespace webserver {
	// The saved lists are used for a day unless refreshing is requested
	constexpr time_t MAX_LIST_AGE_SECONDS = 24 * 60 * 60;

	const PropertyList PublicHubApi::properties = {
		{ PROP_NAME, "name", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_DESCRIPTION, "description", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_HUB_URL, "hub_url", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_USERS, "users", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_COUNTRY, "country", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_SHARED, "shared", TYPE_SIZE, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_MIN_SHARE, "min_share", TYPE_SIZE, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_MIN_SLOTS, "min_slots", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_MAX_HUBS, "max_hubs", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_MAX_USERS, "max_users", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_RELIABILITY, "reliability", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
		{ PROP_RATING, "rating", TYPE_TEXT, SERIALIZE_TEXT, SORT_TEXT },
		{ PROP_LIST_ID, "list_id", TYPE_NUMERIC_OTHER, SERIALIZE_NUMERIC, SORT_NUMERIC },
	};

	const PropertyItemHandler<PublicHubInfoPtr> PublicHubApi::propertyHandler = {
		properties,
		PublicHubApi::getStringInfo, PublicHubApi::getNumericInfo, PublicHubApi::compareItems, PublicHubApi::serializeProperty
	};

	PublicHubApi::PublicHubApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::HUBS_VIEW),
		view("public_hub_view", this, propertyHandler, getAllHubs)
	{
		createSubscriptions({
			"public_hub_list_updated",
			"public_hub_lists_changed"
		});

		METHOD_HANDLER(Access::HUBS_VIEW,		METHOD_GET,		(EXACT_PARAM("lists")),														PublicHubApi::handleGetLists);
		METHOD_HANDLER(Access::SETTINGS_EDIT,	METHOD_POST,	(EXACT_PARAM("lists")),														PublicHubApi::handleAddList);
		METHOD_HANDLER(Access::SETTINGS_EDIT,	METHOD_POST,	(EXACT_PARAM("lists"), EXACT_PARAM("reset")),								PublicHubApi::handleResetLists);
		METHOD_HANDLER(Access::SETTINGS_EDIT,	METHOD_DELETE,	(EXACT_PARAM("lists"), TOKEN_PARAM),										PublicHubApi::handleRemoveList);
		METHOD_HANDLER(Access::SETTINGS_EDIT,	METHOD_POST,	(EXACT_PARAM("lists"), TOKEN_PARAM, EXACT_PARAM("move")),					PublicHubApi::handleMoveList);

		METHOD_HANDLER(Access::HUBS_VIEW,		METHOD_POST,	(EXACT_PARAM("lists"), TOKEN_PARAM, EXACT_PARAM("load")),					PublicHubApi::handleLoadList);
		METHOD_HANDLER(Access::HUBS_VIEW,		METHOD_GET,		(EXACT_PARAM("lists"), TOKEN_PARAM, EXACT_PARAM("hubs"), RANGE_START_PARAM, RANGE_MAX_PARAM),	PublicHubApi::handleGetHubs);

		HublistManager::getInstance()->addListener(this);
	}

	PublicHubApi::~PublicHubApi() {
		HublistManager::getInstance()->removeListener(this);
	}

	vector<PublicHubInfoPtr> PublicHubApi::getHubs(int aListId) noexcept {
		vector<PublicHubInfoPtr> ret;
		for (const auto& hub : HublistManager::getInstance()->getHubs(aListId)) {
			ret.push_back(std::make_shared<PublicHubInfo>(hub, aListId));
		}

		return ret;
	}

	vector<PublicHubInfoPtr> PublicHubApi::getAllHubs() noexcept {
		vector<PublicHubInfoPtr> ret;
		for (const auto& list : HublistManager::getInstance()->getLists()) {
			ranges::move(getHubs(list.id), back_inserter(ret));
		}

		return ret;
	}

	static string getStateId(HublistManager::State aState) noexcept {
		switch (aState) {
			case HublistManager::State::IDLE: return "idle";
			case HublistManager::State::DOWNLOADING: return "downloading";
			case HublistManager::State::FAILED: return "failed";
		}

		dcassert(0);
		return Util::emptyString;
	}

	json PublicHubApi::serializeList(const HublistManager::ListInfo& aList) noexcept {
		return {
			{ "id", aList.id },
			{ "url", aList.url },
			{ "state", getStateId(aList.state) },
			{ "error", aList.error },
			{ "last_update", aList.lastUpdate },
			{ "hub_count", aList.hubCount },
		};
	}

	json PublicHubApi::serializeLists() noexcept {
		return Serializer::serializeList(HublistManager::getInstance()->getLists(), serializeList);
	}

	HublistManager::ListInfo PublicHubApi::parseListParam(ApiRequest& aRequest) {
		const auto id = aRequest.getTokenParam();
		const auto list = HublistManager::getInstance()->getList(static_cast<int>(id));
		if (!list) {
			throw RequestException(http::status::not_found, "Hub list " + Util::toString(id) + " was not found");
		}

		return *list;
	}

	void PublicHubApi::saveLists(const vector<HublistManager::ListInfo>& aLists) noexcept {
		StringList urls;
		for (const auto& list : aLists) {
			urls.push_back(list.url);
		}

		HublistManager::getInstance()->setHubLists(urls);
	}

	api_return PublicHubApi::handleGetLists(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeLists());
		return http::status::ok;
	}

	api_return PublicHubApi::handleAddList(ApiRequest& aRequest) {
		const auto url = JsonUtil::getField<string>("url", aRequest.getRequestBody(), false);

		// The lists are separated with semicolons in the setting
		if (!HublistManager::isValidUrl(url) || url.find(';') != string::npos) {
			JsonUtil::throwError("url", JsonException::ERROR_INVALID, "The address must start with http:// or https://");
		}

		auto lists = HublistManager::getInstance()->getLists();
		if (ranges::any_of(lists, [&url](const auto& aList) { return aList.url == url; })) {
			JsonUtil::throwError("url", JsonException::ERROR_EXISTS, STRING(ITEM_URL_EXISTS));
		}

		HublistManager::ListInfo newList;
		newList.url = url;
		lists.push_back(newList);
		saveLists(lists);

		aRequest.setResponseBody(serializeList(HublistManager::getInstance()->getLists().back()));
		return http::status::ok;
	}

	api_return PublicHubApi::handleResetLists(ApiRequest&) {
		HublistManager::getInstance()->resetHubLists();
		return http::status::no_content;
	}

	api_return PublicHubApi::handleRemoveList(ApiRequest& aRequest) {
		const auto list = parseListParam(aRequest);
		auto lists = HublistManager::getInstance()->getLists();
		std::erase_if(lists, [&list](const auto& aList) { return aList.id == list.id; });

		// The default ones would be used otherwise
		if (lists.empty()) {
			aRequest.setResponseErrorStr("The last hub list can't be removed");
			return http::status::bad_request;
		}

		saveLists(lists);
		return http::status::no_content;
	}

	api_return PublicHubApi::handleMoveList(ApiRequest& aRequest) {
		const auto list = parseListParam(aRequest);
		const auto direction = JsonUtil::getField<string>("direction", aRequest.getRequestBody(), false);
		if (direction != "up" && direction != "down") {
			JsonUtil::throwError("direction", JsonException::ERROR_INVALID, "Direction must be either up or down");
		}

		auto lists = HublistManager::getInstance()->getLists();
		const auto i = ranges::find_if(lists, [&list](const auto& aList) { return aList.id == list.id; });

		// Nothing is done if the list is the first/last one
		if (direction == "up" && i != lists.begin()) {
			std::iter_swap(i, std::prev(i));
			saveLists(lists);
		} else if (direction == "down" && i != lists.end() && std::next(i) != lists.end()) {
			std::iter_swap(i, std::next(i));
			saveLists(lists);
		}

		return http::status::no_content;
	}

	api_return PublicHubApi::handleLoadList(ApiRequest& aRequest) {
		const auto list = parseListParam(aRequest);

		const auto& reqJson = aRequest.getRequestBody();
		const auto force = !reqJson.is_null() && JsonUtil::getOptionalFieldDefault<bool>("force", reqJson, false);
		HublistManager::getInstance()->loadList(list.url, force, MAX_LIST_AGE_SECONDS);
		return http::status::no_content;
	}

	api_return PublicHubApi::handleGetHubs(ApiRequest& aRequest) {
		const auto list = parseListParam(aRequest);
		aRequest.setResponseBody(Serializer::serializeItemList(
			aRequest.getRangeParam(START_POS), aRequest.getRangeParam(MAX_COUNT), propertyHandler, getHubs(list.id)
		));

		return http::status::ok;
	}

	json PublicHubApi::serializeProperty(const PublicHubInfoPtr&, int) noexcept {
		dcassert(0);
		return nullptr;
	}

	int PublicHubApi::compareItems(const PublicHubInfoPtr&, const PublicHubInfoPtr&, int) noexcept {
		dcassert(0);
		return 0;
	}

	std::string PublicHubApi::getStringInfo(const PublicHubInfoPtr& aItem, int aPropertyName) noexcept {
		const auto& entry = aItem->getEntry();
		switch (aPropertyName) {
			case PROP_NAME: return entry.getName();
			case PROP_DESCRIPTION: return entry.getDescription();
			case PROP_HUB_URL: return entry.getServer();
			case PROP_COUNTRY: return entry.getCountry();
			case PROP_RATING: return entry.getRating();
			default: dcassert(0); return Util::emptyString;
		}
	}

	double PublicHubApi::getNumericInfo(const PublicHubInfoPtr& aItem, int aPropertyName) noexcept {
		const auto& entry = aItem->getEntry();
		switch (aPropertyName) {
			case PROP_USERS: return (double)entry.getUsers();
			case PROP_SHARED: return (double)entry.getShared();
			case PROP_MIN_SHARE: return (double)entry.getMinShare();
			case PROP_MIN_SLOTS: return (double)entry.getMinSlots();
			case PROP_MAX_HUBS: return (double)entry.getMaxHubs();
			case PROP_MAX_USERS: return (double)entry.getMaxUsers();
			case PROP_RELIABILITY: return (double)entry.getReliability();
			case PROP_LIST_ID: return (double)aItem->getListId();
			default: dcassert(0); return 0;
		}
	}

	void PublicHubApi::on(HublistManagerListener::ListUpdated, int aListId, bool aHubsChanged) noexcept {
		if (aHubsChanged && view.isActive()) {
			view.resetItems();
		}

		maybeSend("public_hub_list_updated", [&] {
			const auto list = HublistManager::getInstance()->getList(aListId);
			return list ? serializeList(*list) : json(nullptr);
		});
	}

	void PublicHubApi::on(HublistManagerListener::ListsChanged) noexcept {
		if (view.isActive()) {
			view.resetItems();
		}

		maybeSend("public_hub_lists_changed", serializeLists);
	}
}

#endif // HAVE_CORE_MODULES
