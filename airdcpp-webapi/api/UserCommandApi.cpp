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

#include <api/UserCommandApi.h>

#include <api/common/Serializer.h>

#include <web-server/JsonUtil.h>

#include <airdcpp/hub/user_command/UserCommandManager.h>


namespace webserver {
	constexpr auto TYPE_ID_SEPARATOR = "separator";
	constexpr auto TYPE_ID_RAW = "raw";
	constexpr auto TYPE_ID_CHAT = "chat";
	constexpr auto TYPE_ID_PM = "private_message";

	static const vector<pair<string, int>> contextIds = {
		{ "hub", UserCommand::CONTEXT_HUB },
		{ "user", UserCommand::CONTEXT_USER },
		{ "search", UserCommand::CONTEXT_SEARCH },
		{ "filelist", UserCommand::CONTEXT_FILELIST },
	};

	UserCommandApi::UserCommandApi(Session* aSession) : ApiModule(aSession) {
		METHOD_HANDLER(Access::USER_COMMANDS_EDIT, METHOD_GET,		(),										UserCommandApi::handleGetCommands);
		METHOD_HANDLER(Access::USER_COMMANDS_EDIT, METHOD_POST,		(),										UserCommandApi::handleAddCommand);
		METHOD_HANDLER(Access::USER_COMMANDS_EDIT, METHOD_GET,		(TOKEN_PARAM),							UserCommandApi::handleGetCommand);
		METHOD_HANDLER(Access::USER_COMMANDS_EDIT, METHOD_PATCH,	(TOKEN_PARAM),							UserCommandApi::handleUpdateCommand);
		METHOD_HANDLER(Access::USER_COMMANDS_EDIT, METHOD_DELETE,	(TOKEN_PARAM),							UserCommandApi::handleRemoveCommand);
		METHOD_HANDLER(Access::USER_COMMANDS_EDIT, METHOD_POST,		(TOKEN_PARAM, EXACT_PARAM("move")),		UserCommandApi::handleMoveCommand);
	}

	static string getTypeId(const UserCommand& aCommand) noexcept {
		if (aCommand.isRaw()) {
			return TYPE_ID_RAW;
		}

		if (aCommand.isChat()) {
			return aCommand.getTo().empty() ? TYPE_ID_CHAT : TYPE_ID_PM;
		}

		return TYPE_ID_SEPARATOR;
	}

	static StringList getContextIds(int aContext) noexcept {
		StringList ret;
		for (const auto& [id, context] : contextIds) {
			if (aContext & context) {
				ret.push_back(id);
			}
		}

		return ret;
	}

	json UserCommandApi::serializeCommand(const UserCommand& aCommand) noexcept {
		return {
			{ "id", aCommand.getId() },
			{ "type", getTypeId(aCommand) },
			{ "name", aCommand.getName() },
			{ "command", aCommand.getCommand() },
			{ "nick", aCommand.getTo() },
			{ "hub_url", aCommand.getHub() },
			{ "contexts", getContextIds(aCommand.getCtx()) },
			{ "once", aCommand.once() },
		};
	}

	UserCommand UserCommandApi::parseCommandParam(ApiRequest& aRequest) {
		const auto id = aRequest.getTokenParam();

		UserCommand command;
		if (!UserCommandManager::getInstance()->getUserCommand(static_cast<int>(id), command) || command.isSet(UserCommand::FLAG_NOSAVE)) {
			throw RequestException(http::status::not_found, "User command " + Util::toString(id) + " was not found");
		}

		return command;
	}

	UserCommand UserCommandApi::updateProperties(const UserCommand& aCommand, const json& aJson) {
		const auto typeId = JsonUtil::getOptionalFieldDefault<string>("type", aJson, getTypeId(aCommand));
		const auto isSeparator = typeId == TYPE_ID_SEPARATOR;
		if (!isSeparator && typeId != TYPE_ID_RAW && typeId != TYPE_ID_CHAT && typeId != TYPE_ID_PM) {
			JsonUtil::throwError("type", JsonException::ERROR_INVALID, "Invalid command type");
		}

		auto context = 0;
		for (const auto& id : JsonUtil::getOptionalFieldDefault<StringList>("contexts", aJson, getContextIds(aCommand.getCtx()))) {
			const auto i = ranges::find_if(contextIds, [&id](const auto& aItem) { return aItem.first == id; });
			if (i == contextIds.end()) {
				JsonUtil::throwError("contexts", JsonException::ERROR_INVALID, "Invalid context " + id);
			}

			context |= i->second;
		}

		if (!context) {
			JsonUtil::throwError("contexts", JsonException::ERROR_MISSING, "At least one menu must be selected");
		}

		// Existing values can be cleared with null
		const auto parseString = [&aJson](const string& aField, const string& aCurrentValue) {
			const auto i = aJson.find(aField);
			if (i == aJson.end()) {
				return aCurrentValue;
			}

			return i->is_null() ? Util::emptyString : JsonUtil::parseValue<string>(aField, *i);
		};

		const auto hubUrl = parseString("hub_url", aCommand.getHub());
		const auto name = parseString("name", aCommand.getName());
		auto command = parseString("command", aCommand.getCommand());
		auto nick = parseString("nick", aCommand.getTo());

		if (isSeparator) {
			return UserCommand(aCommand.getId(), UserCommand::TYPE_SEPARATOR, context, 0, Util::emptyString, Util::emptyString, Util::emptyString, hubUrl);
		}

		if (name.empty()) {
			JsonUtil::throwError("name", JsonException::ERROR_MISSING, "Name is missing");
		}

		if (command.empty()) {
			JsonUtil::throwError("command", JsonException::ERROR_MISSING, "Command is missing");
		}

		if (typeId != TYPE_ID_PM) {
			nick.clear();
		} else if (nick.empty()) {
			JsonUtil::throwError("nick", JsonException::ERROR_MISSING, "Receiver is missing");
		}

		const auto once = JsonUtil::getOptionalFieldDefault<bool>("once", aJson, aCommand.once());

		int type;
		if (typeId == TYPE_ID_RAW) {
			type = once ? UserCommand::TYPE_RAW_ONCE : UserCommand::TYPE_RAW;

			// ADC hubs would otherwise wait for the rest of the command
			if (UserCommand::adc(hubUrl) && command.back() != '\n') {
				command += '\n';
			}
		} else {
			type = once ? UserCommand::TYPE_CHAT_ONCE : UserCommand::TYPE_CHAT;
		}

		return UserCommand(aCommand.getId(), type, context, 0, name, command, nick, hubUrl);
	}

	api_return UserCommandApi::handleGetCommands(ApiRequest& aRequest) {
		auto commands = UserCommandManager::getInstance()->getUserCommands();
		std::erase_if(commands, [](const UserCommand& aCommand) { return aCommand.isSet(UserCommand::FLAG_NOSAVE); });

		aRequest.setResponseBody(Serializer::serializeList(commands, serializeCommand));
		return http::status::ok;
	}

	api_return UserCommandApi::handleAddCommand(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		// Must be specified for new commands
		JsonUtil::getField<string>("type", reqJson, false);

		const auto command = updateProperties(UserCommand(), reqJson);
		const auto added = UserCommandManager::getInstance()->addUserCommand(
			command.getType(), command.getCtx(), 0, command.getName(), command.getCommand(), command.getTo(), command.getHub()
		);

		aRequest.setResponseBody(serializeCommand(added));
		return http::status::ok;
	}

	api_return UserCommandApi::handleGetCommand(ApiRequest& aRequest) {
		aRequest.setResponseBody(serializeCommand(parseCommandParam(aRequest)));
		return http::status::ok;
	}

	api_return UserCommandApi::handleUpdateCommand(ApiRequest& aRequest) {
		const auto command = updateProperties(parseCommandParam(aRequest), aRequest.getRequestBody());
		UserCommandManager::getInstance()->updateUserCommand(command);

		aRequest.setResponseBody(serializeCommand(command));
		return http::status::ok;
	}

	api_return UserCommandApi::handleRemoveCommand(ApiRequest& aRequest) {
		UserCommandManager::getInstance()->removeUserCommand(parseCommandParam(aRequest).getId());
		return http::status::no_content;
	}

	api_return UserCommandApi::handleMoveCommand(ApiRequest& aRequest) {
		const auto command = parseCommandParam(aRequest);
		const auto direction = JsonUtil::getField<string>("direction", aRequest.getRequestBody(), false);
		if (direction != "up" && direction != "down") {
			JsonUtil::throwError("direction", JsonException::ERROR_INVALID, "Direction must be either up or down");
		}

		// Nothing is done if the command is the first/last one
		UserCommandManager::getInstance()->moveUserCommand(command.getId(), direction == "up" ? -1 : 1);
		return http::status::no_content;
	}
}
