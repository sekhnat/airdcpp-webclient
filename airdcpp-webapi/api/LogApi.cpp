/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <api/LogApi.h>

#include <api/common/Deserializer.h>

#include <web-server/JsonUtil.h>
#include <web-server/LogFileReader.h>
#include <web-server/Session.h>
#include <web-server/WebServerManager.h>

#include <airdcpp/events/LogManager.h>
#include <airdcpp/hub/Client.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/private_chat/PrivateChat.h>
#include <airdcpp/private_chat/PrivateChatManager.h>
#include <airdcpp/settings/SettingsManager.h>


namespace webserver {
	LogApi::LogApi(Session* aSession) : ApiModule(aSession) {
		METHOD_HANDLER(Access::ADMIN, METHOD_GET,	(EXACT_PARAM("files")),		LogApi::handleGetFiles);
		METHOD_HANDLER(Access::ADMIN, METHOD_POST,	(EXACT_PARAM("read")),		LogApi::handleRead);
		METHOD_HANDLER(Access::ADMIN, METHOD_POST,	(EXACT_PARAM("search")),	LogApi::handleSearch);
		METHOD_HANDLER(Access::ADMIN, METHOD_POST,	(EXACT_PARAM("find")),		LogApi::handleFind);
	}

	api_return LogApi::handleGetFiles(ApiRequest& aRequest) {
		auto ret = json::array();
		for (const auto& file : LogFileReader(SETTING(LOG_DIRECTORY)).getFiles()) {
			ret.push_back({
				{ "path", file.path },
				{ "size", file.size },
				{ "time_modified", file.modified },
			});
		}

		aRequest.setResponseBody(ret);
		return http::status::ok;
	}

	api_return LogApi::handleRead(ApiRequest& aRequest) {
		const auto path = JsonUtil::getField<string>("path", aRequest.getRequestBody(), false);
		const auto end = JsonUtil::getOptionalField<int64_t>("end", aRequest.getRequestBody());

		try {
			const auto content = LogFileReader(SETTING(LOG_DIRECTORY)).read(path, end);
			aRequest.setResponseBody({
				{ "text", content.text },
				{ "start", content.start },
				{ "end", content.end },
				{ "size", content.fileSize },
			});
		} catch (const std::exception& e) {
			aRequest.setResponseErrorStr(e.what());
			return http::status::not_found;
		}

		return http::status::ok;
	}

	api_return LogApi::handleSearch(ApiRequest& aRequest) {
		// The files may be large
		session->getServer()->addLongTask([
			path = JsonUtil::getField<string>("path", aRequest.getRequestBody(), false),
			text = JsonUtil::getField<string>("text", aRequest.getRequestBody(), false),
			complete = aRequest.defer()
		] {
			try {
				const auto result = LogFileReader(SETTING(LOG_DIRECTORY)).search(path, text);

				auto lines = json::array();
				for (const auto& line : result.lines) {
					lines.push_back({
						{ "text", line.text },
						{ "end", line.end },
					});
				}

				complete(http::status::ok, {
					{ "lines", lines },
					{ "incomplete", result.incomplete },
				}, nullptr);
			} catch (const std::exception& e) {
				complete(http::status::not_found, nullptr, ApiRequest::toResponseErrorStr(e.what()));
			}
		});

		return CODE_DEFERRED;
	}

	string LogApi::getHubLogPath(const string& aHubUrl, LogManager::Area aArea) noexcept {
		ParamMap params;

		// More parameters are available when the hub is open
		auto client = ClientManager::getInstance()->findClient(aHubUrl);
		if (client) {
			client->getHubIdentity().getParams(params, "hub", false);
			client->getMyIdentity().getParams(params, "my", true);
		}

		params["hubURL"] = aHubUrl;
		return LogManager::getInstance()->getPath(aArea, params);
	}

	string LogApi::getUserLogPath(const HintedUser& aUser) noexcept {
		if (auto chat = PrivateChatManager::getInstance()->getChat(aUser.user); chat) {
			return chat->getLogPath();
		}

		if (auto onlineUser = ClientManager::getInstance()->findOnlineUser(aUser, false); onlineUser) {
			return onlineUser->getLogPath();
		}

		ParamMap params;
		params["hubURL"] = aUser.hint;
		params["hubNI"] = [&aUser] { return Util::listToString(ClientManager::getInstance()->getHubNames(aUser.user->getCID())); };
		params["userNI"] = [&aUser] { return ClientManager::getInstance()->getNick(aUser.user, aUser.hint); };
		params["userCID"] = [&aUser] { return aUser.user->getCID().toBase32(); };
		params["myCID"] = [] { return ClientManager::getInstance()->getMyCID().toBase32(); };
		return LogManager::getInstance()->getPath(aUser.user, params);
	}

	api_return LogApi::handleFind(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();
		const auto type = *JsonUtil::getOptionalEnumField<string>("type", reqJson, true, { "hub", "hub_status", "user", "system", "downloads", "uploads" });

		string fullPath;
		if (type == "hub") {
			fullPath = getHubLogPath(JsonUtil::getField<string>("hub_url", reqJson, false), LogManager::CHAT);
		} else if (type == "hub_status") {
			fullPath = getHubLogPath(JsonUtil::getField<string>("hub_url", reqJson, false), LogManager::STATUS);
		} else if (type == "user") {
			fullPath = getUserLogPath(Deserializer::deserializeHintedUser(reqJson));
		} else if (type == "system") {
			fullPath = LogManager::getInstance()->getPath(LogManager::SYSTEM);
		} else if (type == "downloads") {
			fullPath = LogManager::getInstance()->getPath(LogManager::DOWNLOAD);
		} else {
			fullPath = LogManager::getInstance()->getPath(LogManager::UPLOAD);
		}

		const LogFileReader reader(SETTING(LOG_DIRECTORY));
		const auto path = reader.toRelativePath(fullPath);

		auto exists = false;
		if (path) {
			try {
				reader.resolve(*path);
				exists = true;
			} catch (const std::exception&) {
				// Nothing has been logged
			}
		}

		if (!exists) {
			aRequest.setResponseErrorStr("There is no log file. Check that logging is enabled in the settings.");
			return http::status::not_found;
		}

		aRequest.setResponseBody({
			{ "path", *path },
		});
		return http::status::ok;
	}
}
