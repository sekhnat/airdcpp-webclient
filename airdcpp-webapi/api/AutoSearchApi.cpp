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

#include <api/AutoSearchApi.h>

#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/modules/AutoSearchManager.h>
#include <airdcpp/modules/RSSManager.h>
#include <airdcpp/search/SearchTypes.h>


namespace webserver {
	AutoSearchApi::AutoSearchApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::AUTO_SEARCH_VIEW),
		view("auto_search_view", this, AutoSearchUtils::propertyHandler, [] { return AutoSearchManager::getInstance()->getSearchItemList(); })
	{
		createSubscriptions({
			"auto_search_added",
			"auto_search_updated",
			"auto_search_removed",
			"auto_search_groups_updated"
		});

		METHOD_HANDLER(Access::AUTO_SEARCH_VIEW, METHOD_GET,	(),												AutoSearchApi::handleGetItems);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(),												AutoSearchApi::handleAddItem);
		METHOD_HANDLER(Access::AUTO_SEARCH_VIEW, METHOD_GET,	(TOKEN_PARAM),									AutoSearchApi::handleGetItem);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_PATCH,	(TOKEN_PARAM),									AutoSearchApi::handleUpdateItem);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_DELETE,	(TOKEN_PARAM),									AutoSearchApi::handleRemoveItem);

		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(TOKEN_PARAM, EXACT_PARAM("search")),			AutoSearchApi::handleSearch);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(TOKEN_PARAM, EXACT_PARAM("number")),			AutoSearchApi::handleChangeNumber);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_DELETE,	(TOKEN_PARAM, EXACT_PARAM("finished_paths")),	AutoSearchApi::handleClearPaths);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_DELETE,	(TOKEN_PARAM, EXACT_PARAM("error")),			AutoSearchApi::handleClearError);

		METHOD_HANDLER(Access::AUTO_SEARCH_VIEW, METHOD_GET,	(EXACT_PARAM("defaults")),						AutoSearchApi::handleGetDefaults);
		METHOD_HANDLER(Access::AUTO_SEARCH_VIEW, METHOD_GET,	(EXACT_PARAM("status")),						AutoSearchApi::handleGetStatus);

		METHOD_HANDLER(Access::AUTO_SEARCH_VIEW, METHOD_GET,	(EXACT_PARAM("groups")),						AutoSearchApi::handleGetGroups);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(EXACT_PARAM("groups")),						AutoSearchApi::handleAddGroup);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(EXACT_PARAM("groups"), EXACT_PARAM("rename")),	AutoSearchApi::handleRenameGroup);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(EXACT_PARAM("groups"), EXACT_PARAM("move")),	AutoSearchApi::handleMoveGroup);
		METHOD_HANDLER(Access::AUTO_SEARCH_EDIT, METHOD_POST,	(EXACT_PARAM("groups"), EXACT_PARAM("remove")),	AutoSearchApi::handleRemoveGroup);

		AutoSearchManager::getInstance()->addListener(this);
	}

	AutoSearchApi::~AutoSearchApi() {
		AutoSearchManager::getInstance()->removeListener(this);
	}

	json AutoSearchApi::serializeItem(const AutoSearchPtr& aItem) noexcept {
		return Serializer::serializeItem(aItem, AutoSearchUtils::propertyHandler);
	}

	AutoSearchPtr AutoSearchApi::parseItemParam(ApiRequest& aRequest) {
		const auto token = aRequest.getTokenParam();
		auto item = AutoSearchManager::getInstance()->getSearchByToken(static_cast<ProfileToken>(token));
		if (!item) {
			throw RequestException(http::status::not_found, "Auto search " + Util::toString(token) + " was not found");
		}

		return item;
	}

	void AutoSearchApi::validateDuplicate(const json& aJson, const AutoSearchPtr& aItem) {
		const auto searchString = JsonUtil::getOptionalField<string>("search_string", aJson);
		if (!searchString || JsonUtil::getOptionalFieldDefault<bool>("allow_duplicate", aJson, false)) {
			return;
		}

		if (!AutoSearchManager::getInstance()->getSearchesByString(*searchString, aItem).empty()) {
			JsonUtil::throwError("search_string", JsonException::ERROR_EXISTS, STRING(ITEM_NAME_EXISTS));
		}
	}

	api_return AutoSearchApi::handleGetItems(ApiRequest& aRequest) {
		aRequest.setResponseBody(Serializer::serializeItemList(AutoSearchUtils::propertyHandler, AutoSearchManager::getInstance()->getSearchItemList()));
		return http::status::ok;
	}

	AutoSearchPtr AutoSearchApi::createDefaultItem(bool aEnabled) noexcept {
		const auto expireDays = SETTING(AUTOSEARCH_EXPIRE_DAYS);
		return std::make_shared<AutoSearch>(
			aEnabled, Util::emptyString, SEARCH_TYPE_ANY, AutoSearch::ACTION_DOWNLOAD, false, SETTING(DOWNLOAD_DIRECTORY),
			StringMatch::PARTIAL, Util::emptyString, Util::emptyString, expireDays > 0 ? GET_TIME() + expireDays * 24 * 60 * 60 : 0,
			true, true, false, Util::emptyString, AutoSearch::NORMAL, false
		);
	}

	api_return AutoSearchApi::handleGetDefaults(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeItem(createDefaultItem(true)));
		return http::status::ok;
	}

	api_return AutoSearchApi::handleAddItem(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		auto item = createDefaultItem(JsonUtil::getOptionalFieldDefault<bool>("enabled", reqJson, true));
		for (const auto& update : AutoSearchUtils::parseProperties(reqJson, *item)) {
			update(*item);
		}

		validateDuplicate(reqJson, nullptr);
		AutoSearchManager::getInstance()->addAutoSearch(item, false);

		aRequest.setResponseBody(serializeItem(item));
		return http::status::ok;
	}

	api_return AutoSearchApi::handleGetItem(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeItem(parseItemParam(aRequest)));
		return http::status::ok;
	}

	api_return AutoSearchApi::handleUpdateItem(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();
		auto item = parseItemParam(aRequest);
		auto manager = AutoSearchManager::getInstance();

		const auto current = [&] {
			RLock l(manager->getCS());
			return *item;
		}();

		const auto enabled = JsonUtil::getOptionalField<bool>("enabled", reqJson);
		const auto updates = AutoSearchUtils::parseProperties(reqJson, current);
		validateDuplicate(reqJson, item);

		if (!updates.empty()) {
			manager->updateAutoSearch(item, [&updates](AutoSearch& aItem) {
				for (const auto& update : updates) {
					update(aItem);
				}
			});
		}

		if (enabled) {
			manager->setItemActive(item, *enabled);
		}

		aRequest.setResponseBody(serializeItem(item));
		return http::status::ok;
	}

	api_return AutoSearchApi::handleRemoveItem(ApiRequest& aRequest) {
		auto item = parseItemParam(aRequest);
		AutoSearchManager::getInstance()->removeAutoSearch(item);
		return http::status::no_content;
	}

	api_return AutoSearchApi::handleSearch(ApiRequest& aRequest) {
		auto item = parseItemParam(aRequest);
		if (ClientManager::getInstance()->hasSearchQueueOverflow()) {
			aRequest.setResponseErrorStr(STRING(SEARCH_QUEUE_OVERFLOW));
			return http::status::bad_request;
		}

		if (!AutoSearchManager::getInstance()->searchItem(item, AutoSearchManager::TYPE_MANUAL_BG)) {
			aRequest.setResponseErrorStr(STRING(NO_HUBS_TO_SEARCH_FROM));
			return http::status::bad_request;
		}

		return http::status::no_content;
	}

	static bool parseDirection(const json& aJson) {
		const auto direction = JsonUtil::getField<string>("direction", aJson, false);
		if (direction != "up" && direction != "down") {
			JsonUtil::throwError("direction", JsonException::ERROR_INVALID, "Direction must be either up or down");
		}

		return direction == "up";
	}

	api_return AutoSearchApi::handleChangeNumber(ApiRequest& aRequest) {
		auto item = parseItemParam(aRequest);
		const auto increase = parseDirection(aRequest.getRequestBody());

		{
			RLock l(AutoSearchManager::getInstance()->getCS());
			const auto number = item->getCurNumber();
			if (!item->usingIncrementation()) {
				aRequest.setResponseErrorStr("The item doesn't use incrementing numbers");
				return http::status::bad_request;
			}

			if (increase ? item->getMaxNumber() > 0 && number >= item->getMaxNumber() : number <= 0) {
				aRequest.setResponseErrorStr("The number can't be changed any further");
				return http::status::bad_request;
			}
		}

		AutoSearchManager::getInstance()->changeNumber(item, increase);
		return http::status::no_content;
	}

	api_return AutoSearchApi::handleClearPaths(ApiRequest& aRequest) {
		AutoSearchManager::getInstance()->clearPaths(parseItemParam(aRequest));
		return http::status::no_content;
	}

	api_return AutoSearchApi::handleClearError(ApiRequest& aRequest) {
		auto item = parseItemParam(aRequest);
		AutoSearchManager::getInstance()->clearError(item);
		return http::status::no_content;
	}

	api_return AutoSearchApi::handleGetStatus(ApiRequest& aRequest) {
		aRequest.setResponseBody({
			{ "next_search", AutoSearchManager::getInstance()->getNextSearch() },
			{ "has_hubs", ClientManager::getInstance()->getMe()->isOnline() },
			{ "queue_overflow", ClientManager::getInstance()->hasSearchQueueOverflow() },
		});

		return http::status::ok;
	}

	string AutoSearchApi::parseExistingGroup(const json& aJson) {
		const auto name = JsonUtil::getField<string>("name", aJson, false);
		if (!AutoSearchManager::getInstance()->hasGroup(name)) {
			throw RequestException(http::status::not_found, "Group " + name + " was not found");
		}

		return name;
	}

	string AutoSearchApi::parseNewGroup(const string& aFieldName, const json& aJson) {
		const auto name = JsonUtil::getField<string>(aFieldName, aJson, false);
		if (AutoSearchManager::getInstance()->hasGroup(name)) {
			JsonUtil::throwError(aFieldName, JsonException::ERROR_EXISTS, STRING(ITEM_NAME_EXISTS));
		}

		return name;
	}

	api_return AutoSearchApi::handleGetGroups(ApiRequest& aRequest) {
		aRequest.setResponseBody(AutoSearchManager::getInstance()->getGroups());
		return http::status::ok;
	}

	api_return AutoSearchApi::handleAddGroup(ApiRequest& aRequest) {
		AutoSearchManager::getInstance()->addGroup(parseNewGroup("name", aRequest.getRequestBody()));
		return http::status::no_content;
	}

	api_return AutoSearchApi::handleRenameGroup(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();
		const auto name = parseExistingGroup(reqJson);
		const auto newName = parseNewGroup("new_name", reqJson);

		if (AutoSearchManager::getInstance()->renameGroup(name, newName)) {
			RSSManager::getInstance()->renameAutoSearchGroup(name, newName);
			RSSManager::getInstance()->save();
		}

		return http::status::no_content;
	}

	api_return AutoSearchApi::handleMoveGroup(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		// Nothing is done if the group is the first/last one
		AutoSearchManager::getInstance()->moveGroup(parseExistingGroup(reqJson), parseDirection(reqJson));
		return http::status::no_content;
	}

	api_return AutoSearchApi::handleRemoveGroup(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();
		const auto name = parseExistingGroup(reqJson);
		const auto removeItems = JsonUtil::getOptionalFieldDefault<bool>("remove_items", reqJson, false);

		if (AutoSearchManager::getInstance()->removeGroup(name, removeItems)) {
			RSSManager::getInstance()->renameAutoSearchGroup(name, Util::emptyString);
			RSSManager::getInstance()->save();
		}

		return http::status::no_content;
	}

	void AutoSearchApi::on(AutoSearchManagerListener::ItemAdded, const AutoSearchPtr& aItem) noexcept {
		view.onItemAdded(aItem);
		maybeSend("auto_search_added", [&] { return serializeItem(aItem); });
	}

	void AutoSearchApi::on(AutoSearchManagerListener::ItemUpdated, const AutoSearchPtr& aItem, bool) noexcept {
		view.onItemUpdated(aItem, toPropertyIdSet(AutoSearchUtils::properties));
		maybeSend("auto_search_updated", [&] { return serializeItem(aItem); });
	}

	void AutoSearchApi::on(AutoSearchManagerListener::GroupsUpdated) noexcept {
		maybeSend("auto_search_groups_updated", [] { return json(AutoSearchManager::getInstance()->getGroups()); });
	}

	void AutoSearchApi::on(AutoSearchManagerListener::ItemRemoved, const AutoSearchPtr& aItem) noexcept {
		view.onItemRemoved(aItem);
		maybeSend("auto_search_removed", [&] { return serializeItem(aItem); });
	}
}

#endif // HAVE_CORE_MODULES
