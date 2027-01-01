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

#include <web-server/UserCommandMenu.h>

#include <airdcpp/core/classes/Magnet.h>
#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/filelist/DirectoryListing.h>
#include <airdcpp/filelist/DirectoryListingDirectory.h>
#include <airdcpp/hub/Client.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/hub/user_command/UserCommandManager.h>
#include <airdcpp/search/GroupedSearchResult.h>
#include <airdcpp/search/SearchInstance.h>
#include <airdcpp/settings/SettingsManager.h>
#include <airdcpp/user/OnlineUser.h>
#include <airdcpp/util/PathUtil.h>
#include <airdcpp/util/Util.h>


#define USER_COMMAND_HOOK_ID "user_commands"

// Same as for extensions
#define MAX_COMMAND_NESTING 6

namespace webserver {
	// Combines submenus while keeping the order of the commands
	struct CommandMenuNode {
		string name;
		const UserCommand* command = nullptr;
		vector<unique_ptr<CommandMenuNode>> children;

		CommandMenuNode* getSubMenu(const string& aName) noexcept {
			auto i = ranges::find_if(children, [&aName](const auto& aNode) {
				return !aNode->command && Util::stricmp(aNode->name, aName) == 0;
			});

			if (i != children.end()) {
				return i->get();
			}

			return add(aName, nullptr);
		}

		CommandMenuNode* add(const string& aName, const UserCommand* aCommand) noexcept {
			auto node = make_unique<CommandMenuNode>();
			node->name = aName;
			node->command = aCommand;
			children.push_back(std::move(node));
			return children.back().get();
		}
	};

	static void addCommand(CommandMenuNode& root_, const UserCommand& aCommand) noexcept {
		StringList path;
		ranges::copy_if(aCommand.getDisplayName(), back_inserter(path), [](const string& aName) { return !aName.empty(); });
		if (path.empty()) {
			return;
		}

		auto parent = &root_;
		for (size_t i = 0; i < path.size() - 1; i++) {
			if (i == MAX_COMMAND_NESTING) {
				break;
			}

			parent = parent->getSubMenu(path[i]);
		}

		parent->add(path.back(), &aCommand);
	}

	UserCommandMenu::UserCommandMenu(ContextMenuManager& aManager) : manager(aManager) {
		const auto createSubscriber = [] {
			return ActionHookSubscriber(USER_COMMAND_HOOK_ID, STRING(SETTINGS_USER_COMMANDS), nullptr);
		};

		manager.hubMenuHook.addSubscriber(createSubscriber(), [](const vector<ClientToken>& aIds, const ContextMenuItemListData& aListData, const MenuResultGetter& aResultGetter) {
			StringList hubUrls;
			for (const auto id : aIds) {
				auto client = ClientManager::getInstance()->findClient(id);
				if (client) {
					hubUrls.push_back(client->getHubUrl());
				}
			}

			return getMenu(UserCommand::CONTEXT_HUB, hubUrls, aListData, aResultGetter);
		});

		manager.hubUserMenuHook.addSubscriber(createSubscriber(), [](const vector<dcpp::SID>&, const ContextMenuItemListData& aListData, const ClientPtr& aClient, const MenuResultGetter& aResultGetter) {
			return getMenu(UserCommand::CONTEXT_USER, { aClient->getHubUrl() }, aListData, aResultGetter);
		});

		manager.hintedUserMenuHook.addSubscriber(createSubscriber(), [](const vector<HintedUser>& aUsers, const ContextMenuItemListData& aListData, const MenuResultGetter& aResultGetter) {
			return getUserMenu(UserCommand::CONTEXT_USER, aUsers, aListData, aResultGetter);
		});

		manager.groupedSearchResultMenuHook.addSubscriber(createSubscriber(), [](const vector<TTHValue>& aIds, const ContextMenuItemListData& aListData, const SearchInstancePtr& aInstance, const MenuResultGetter& aResultGetter) {
			vector<HintedUser> users;
			for (const auto& id : aIds) {
				auto result = aInstance->getResult(id);
				if (result) {
					users.push_back(result->getBaseUser());
				}
			}

			return getUserMenu(UserCommand::CONTEXT_SEARCH, users, aListData, aResultGetter);
		});

		manager.filelistItemMenuHook.addSubscriber(createSubscriber(), [](const vector<DirectoryListingItemToken>&, const ContextMenuItemListData& aListData, const DirectoryListingPtr& aList, const MenuResultGetter& aResultGetter) {
			return getUserMenu(UserCommand::CONTEXT_FILELIST, { aList->getHintedUser() }, aListData, aResultGetter);
		});

		manager.addListener(this);
	}

	UserCommandMenu::~UserCommandMenu() {
		manager.removeListener(this);

		manager.hubMenuHook.removeSubscriber(USER_COMMAND_HOOK_ID);
		manager.hubUserMenuHook.removeSubscriber(USER_COMMAND_HOOK_ID);
		manager.hintedUserMenuHook.removeSubscriber(USER_COMMAND_HOOK_ID);
		manager.groupedSearchResultMenuHook.removeSubscriber(USER_COMMAND_HOOK_ID);
		manager.filelistItemMenuHook.removeSubscriber(USER_COMMAND_HOOK_ID);
	}


	// LISTING

	static bool hasSendAccess(const AccessList& aAccess) noexcept {
		return ranges::any_of(aAccess, [](Access aItem) {
			return aItem == Access::ADMIN || aItem == Access::USER_COMMANDS_SEND;
		});
	}

	UserCommand::List UserCommandMenu::getCommands(int aContext, const StringList& aHubUrls) noexcept {
		auto isOp = false;
		auto commands = UserCommandManager::getInstance()->getUserCommands(aContext, aHubUrls, isOp);

		std::erase_if(commands, [](const UserCommand& aCommand) {
			if (!aCommand.isRaw() && !aCommand.isChat()) {
				// The menus don't support separators
				return true;
			}

			// Commands from hubs may have been received before the setting was changed
			// The default operator commands have no hub URL
			return !SETTING(HUB_USER_COMMANDS) && aCommand.isSet(UserCommand::FLAG_NOSAVE) && aCommand.getHub() != "op";
		});

		return commands;
	}

	UserCommandMenu::MenuResult UserCommandMenu::getUserMenu(int aContext, const vector<HintedUser>& aUsers, const ContextMenuItemListData& aListData, const MenuResultGetter& aResultGetter) noexcept {
		StringList hubUrls;
		for (const auto& user : aUsers) {
			if (user.user != ClientManager::getInstance()->getMe() && ClientManager::getInstance()->findOnlineUser(user, false)) {
				hubUrls.push_back(user.hint);
			}
		}

		return getMenu(aContext, hubUrls, aListData, aResultGetter);
	}

	UserCommandMenu::MenuResult UserCommandMenu::getMenu(int aContext, const StringList& aHubUrls, const ContextMenuItemListData& aListData, const MenuResultGetter& aResultGetter) noexcept {
		if (aHubUrls.empty() || !hasSendAccess(aListData.access)) {
			return { nullptr, nullptr };
		}

		const auto commands = getCommands(aContext, aHubUrls);

		CommandMenuNode root;
		for (const auto& command : commands) {
			addCommand(root, command);
		}

		if (root.children.empty()) {
			return { nullptr, nullptr };
		}

		// Submenus can't be selected but they must have unique IDs
		auto subMenuId = 0;
		const std::function<ContextMenuItemList(const CommandMenuNode&)> toMenuItems = [&](const CommandMenuNode& aParent) {
			ContextMenuItemList items;
			for (const auto& node : aParent.children) {
				items.push_back(make_shared<ContextMenuItem>(
					node->command ? Util::toString(node->command->getId()) : "submenu_" + Util::toString(subMenuId++),
					node->name, StringMap(), aResultGetter.getSubscriber(), StringList(),
					node->command ? toFormDefinitions(*node->command) : ExtensionSettingItem::List(),
					toMenuItems(*node)
				));
			}

			return items;
		};

		const StringMap icon = { { "semantic", "terminal" } };
		return aResultGetter.getData(make_shared<GroupedContextMenuItem>(
			aResultGetter.getSubscriber().getId(), aResultGetter.getSubscriber().getName(), icon, toMenuItems(root)
		));
	}


	// PARAMETERS

	StringList UserCommandMenu::parseInputParams(const UserCommand& aCommand) noexcept {
		StringList ret;
		const auto& command = aCommand.getCommand();

		string::size_type i = 0;
		while ((i = command.find("%[", i)) != string::npos) {
			i += 2;
			const auto end = command.find(']', i);
			if (end == string::npos) {
				break;
			}

			auto name = command.substr(i, end - i);
			if ((name.starts_with("line:") || name.starts_with("kickline:")) && ranges::find(ret, name) == ret.end()) {
				ret.push_back(name);
			}

			i = end + 1;
		}

		return ret;
	}

	ExtensionSettingItem::List UserCommandMenu::toFormDefinitions(const UserCommand& aCommand) noexcept {
		ExtensionSettingItem::List ret;
		for (const auto& name : parseInputParams(aCommand)) {
			auto title = name.substr(name.find(':') + 1);
			if (aCommand.adc()) {
				Util::replace("\\s", " ", title);
				Util::replace("\\\\", "\\", title);
			}

			ret.emplace_back(name, title.empty() ? name : title, "", ApiSettingItem::TYPE_STRING, true);
		}

		return ret;
	}

	ParamMap UserCommandMenu::parseInputValues(const UserCommand& aCommand, const ContextMenuItemClickData& aClickData) noexcept {
		ParamMap ret;
		for (const auto& name : parseInputParams(aCommand)) {
			const auto value = aClickData.formValues.find(name);
			ret[name] = value != aClickData.formValues.end() && value->second.is_string() ? value->second.get<string>() : Util::emptyString;
		}

		return ret;
	}

	void UserCommandMenu::addFileParams(ParamMap& params_, const string& aAdcPath, int64_t aSize, const TTHValue* aTTH) noexcept {
		params_["fileFN"] = PathUtil::toNmdcFile(aAdcPath);
		params_["fileSI"] = Util::toString(aSize);
		params_["fileSIshort"] = Util::formatBytes(aSize);
		if (aTTH) {
			params_["fileTR"] = aTTH->toBase32();
			params_["fileMN"] = Magnet::makeMagnet(*aTTH, PathUtil::getAdcFileName(aAdcPath), aSize);
		}

		// Compatibility with old commands
		params_["file"] = params_["fileFN"];
		params_["filesize"] = params_["fileSI"];
		params_["filesizeshort"] = params_["fileSIshort"];
		if (aTTH) {
			params_["tth"] = params_["fileTR"];
		}
	}


	// SENDING

	optional<UserCommand> UserCommandMenu::parseCommand(int aContext, const string& aHubUrl, const ContextMenuItemClickData& aClickData) noexcept {
		if (aClickData.hookId != USER_COMMAND_HOOK_ID || !hasSendAccess(aClickData.access)) {
			return nullopt;
		}

		// The command must still exist and it must be available for the hub
		const auto commands = getCommands(aContext, { aHubUrl });
		const auto command = ranges::find_if(commands, [&aClickData](const UserCommand& aCommand) {
			return Util::toString(aCommand.getId()) == aClickData.menuItemId;
		});

		return command != commands.end() ? optional<UserCommand>(*command) : nullopt;
	}

	static string escapeNmdcParam(const ParamMap::mapped_type& aValue) noexcept {
		auto ret = std::holds_alternative<string>(aValue) ? std::get<string>(aValue) : std::get<std::function<string()>>(aValue)();
		Util::replace("$", "&#36;", ret);
		Util::replace("|", "&#124;", ret);
		return ret;
	}

	void UserCommandMenu::send(const UserCommand& aCommand, const ClientPtr& aClient, const OnlineUserPtr& aUser, ParamMap&& aParams) noexcept {
		if (!aClient->isConnected()) {
			return;
		}

		if (aUser) {
			aUser->getIdentity().getParams(aParams, "user", true);
		}

		aClient->getHubIdentity().getParams(aParams, "hub", false);
		aClient->getMyIdentity().getParams(aParams, "my", true);

		if (aCommand.isRaw() && !UserCommand::adc(aClient->getHubUrl())) {
			// Parameters are escaped by the core only for ADC hubs
			// The values (such as file names) may come from other users and they must not be able to add new protocol commands
			for (auto& value : aParams | views::values) {
				value = escapeNmdcParam(value);
			}
		}

		aClient->sendUserCmd(aCommand, aParams);
	}

	void UserCommandMenu::sendUser(int aContext, const HintedUser& aUser, const ContextMenuItemClickData& aClickData, const ParamMap& aFileParams) noexcept {
		const auto command = parseCommand(aContext, aUser.hint, aClickData);
		if (!command) {
			return;
		}

		// Never send to other hubs
		const auto onlineUser = ClientManager::getInstance()->findOnlineUser(aUser, false);
		const auto client = ClientManager::getInstance()->findClient(aUser.hint);
		if (!onlineUser || !client) {
			return;
		}

		auto params = aFileParams;
		params.merge(parseInputValues(*command, aClickData));
		send(*command, client, onlineUser, std::move(params));
	}

	void UserCommandMenu::on(ContextMenuManagerListener::HubMenuSelected, const vector<ClientToken>& aSelectedIds, const ContextMenuItemClickData& aClickData) noexcept {
		for (const auto id : aSelectedIds) {
			const auto client = ClientManager::getInstance()->findClient(id);
			if (!client) {
				continue;
			}

			const auto command = parseCommand(UserCommand::CONTEXT_HUB, client->getHubUrl(), aClickData);
			if (command) {
				send(*command, client, nullptr, parseInputValues(*command, aClickData));
			}
		}
	}

	void UserCommandMenu::on(ContextMenuManagerListener::HubUserMenuSelected, const vector<dcpp::SID>& aSelectedIds, const ClientPtr& aClient, const ContextMenuItemClickData& aClickData) noexcept {
		const auto command = parseCommand(UserCommand::CONTEXT_USER, aClient->getHubUrl(), aClickData);
		if (!command) {
			return;
		}

		for (const auto sid : aSelectedIds) {
			const auto user = aClient->findUser(sid);
			if (user) {
				send(*command, aClient, user, parseInputValues(*command, aClickData));
			}
		}
	}

	void UserCommandMenu::on(ContextMenuManagerListener::HintedUserMenuSelected, const vector<HintedUser>& aSelectedIds, const ContextMenuItemClickData& aClickData) noexcept {
		for (const auto& user : aSelectedIds) {
			sendUser(UserCommand::CONTEXT_USER, user, aClickData);
		}
	}

	void UserCommandMenu::on(ContextMenuManagerListener::GroupedSearchResultMenuSelected, const vector<TTHValue>& aSelectedIds, const SearchInstancePtr& aInstance, const ContextMenuItemClickData& aClickData) noexcept {
		if (aClickData.hookId != USER_COMMAND_HOOK_ID) {
			return;
		}

		set<CID> sentUsers;
		for (const auto& id : aSelectedIds) {
			const auto result = aInstance->getResult(id);
			if (!result) {
				continue;
			}

			// Use only the user that is shown for the result as the command may be something like kicking
			const auto& user = result->getBaseUser();

			const auto command = parseCommand(UserCommand::CONTEXT_SEARCH, user.hint, aClickData);
			if (!command || (!sentUsers.insert(user.user->getCID()).second && command->once())) {
				continue;
			}

			ParamMap params;
			const auto tth = result->getTTH();
			addFileParams(params, result->getAdcPath(), result->getSize(), result->isDirectory() ? nullptr : &tth);
			sendUser(UserCommand::CONTEXT_SEARCH, user, aClickData, params);
		}
	}

	void UserCommandMenu::on(ContextMenuManagerListener::FilelistItemMenuSelected, const vector<DirectoryListingItemToken>& aSelectedIds, const DirectoryListingPtr& aList, const ContextMenuItemClickData& aClickData) noexcept {
		if (!parseCommand(UserCommand::CONTEXT_FILELIST, aList->getHubUrl(), aClickData)) {
			return;
		}

		// The content can be accessed safely only in the thread of the list
		// The list owns the task so it can't be deleted before the task
		aList->addAsyncTask([list = aList.get(), aSelectedIds, aClickData] {
			const auto& user = list->getHintedUser();
			const auto command = parseCommand(UserCommand::CONTEXT_FILELIST, user.hint, aClickData);
			if (!command) {
				return;
			}

			set<DirectoryListingItemToken> ids(aSelectedIds.begin(), aSelectedIds.end());
			vector<ParamMap> items;

			const std::function<void(const DirectoryListing::DirectoryPtr&)> findItems = [&](const DirectoryListing::DirectoryPtr& aDirectory) {
				if (ids.erase(aDirectory->getToken())) {
					ParamMap params;
					addFileParams(params, aDirectory->getAdcPathUnsafe(), aDirectory->getTotalSize(!aDirectory->isRoot()), nullptr);
					params["type"] = "Directory";
					items.push_back(std::move(params));
				}

				for (const auto& file : aDirectory->files) {
					if (ids.erase(file->getToken())) {
						ParamMap params;
						addFileParams(params, file->getAdcPathUnsafe(), file->getSize(), &file->getTTH());
						params["type"] = "File";
						items.push_back(std::move(params));
					}
				}

				for (const auto& directory : aDirectory->directories | views::values) {
					if (ids.empty()) {
						return;
					}

					findItems(directory);
				}
			};

			findItems(list->getRoot());
			for (const auto& params : items) {
				sendUser(UserCommand::CONTEXT_FILELIST, user, aClickData, params);
				if (command->once()) {
					break;
				}
			}
		});
	}
}
