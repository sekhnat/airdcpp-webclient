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

#ifndef DCPLUSPLUS_WEBSERVER_USER_COMMAND_MENU_H
#define DCPLUSPLUS_WEBSERVER_USER_COMMAND_MENU_H

#include "forward.h"

#include <web-server/ContextMenuItem.h>
#include <web-server/ContextMenuManager.h>
#include <web-server/ContextMenuManagerListener.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/hub/user_command/UserCommand.h>


namespace webserver {

// Adds hub user commands in the context menus
// Should be used only by applications that don't show the commands in any other way
class UserCommandMenu : private ContextMenuManagerListener {
public:
	explicit UserCommandMenu(ContextMenuManager& aManager);
	~UserCommandMenu() override;

	UserCommandMenu(const UserCommandMenu&) = delete;
	UserCommandMenu& operator=(const UserCommandMenu&) = delete;
private:
	using MenuResult = ActionHookResult<GroupedContextMenuItemPtr>;
	using MenuResultGetter = ActionHookResultGetter<GroupedContextMenuItemPtr>;

	ContextMenuManager& manager;

	// Menu items for the commands that are available in the given hubs
	static MenuResult getMenu(int aContext, const StringList& aHubUrls, const ContextMenuItemListData& aListData, const MenuResultGetter& aResultGetter) noexcept;
	static MenuResult getUserMenu(int aContext, const vector<HintedUser>& aUsers, const ContextMenuItemListData& aListData, const MenuResultGetter& aResultGetter) noexcept;
	static UserCommand::List getCommands(int aContext, const StringList& aHubUrls) noexcept;

	// Returns null if the item belongs to some other subscriber, the user isn't allowed to send commands or
	// if the command can't be used in the hub
	static optional<UserCommand> parseCommand(int aContext, const string& aHubUrl, const ContextMenuItemClickData& aClickData) noexcept;

	// Names of the parameters that must be asked from the user (such as "line:Reason")
	static StringList parseInputParams(const UserCommand& aCommand) noexcept;
	static ExtensionSettingItem::List toFormDefinitions(const UserCommand& aCommand) noexcept;
	static ParamMap parseInputValues(const UserCommand& aCommand, const ContextMenuItemClickData& aClickData) noexcept;

	// Send the command to the hub, the parameter names are described in the help of the desktop client
	static void send(const UserCommand& aCommand, const ClientPtr& aClient, const OnlineUserPtr& aUser, ParamMap&& aParams) noexcept;
	static void sendUser(int aContext, const HintedUser& aUser, const ContextMenuItemClickData& aClickData, const ParamMap& aFileParams = {}) noexcept;

	static void addFileParams(ParamMap& params_, const string& aAdcPath, int64_t aSize, const TTHValue* aTTH) noexcept;

	void on(ContextMenuManagerListener::HubMenuSelected, const vector<ClientToken>& aSelectedIds, const ContextMenuItemClickData& aClickData) noexcept override;
	void on(ContextMenuManagerListener::HubUserMenuSelected, const vector<dcpp::SID>& aSelectedIds, const ClientPtr& aClient, const ContextMenuItemClickData& aClickData) noexcept override;
	void on(ContextMenuManagerListener::HintedUserMenuSelected, const vector<HintedUser>& aSelectedIds, const ContextMenuItemClickData& aClickData) noexcept override;
	void on(ContextMenuManagerListener::GroupedSearchResultMenuSelected, const vector<TTHValue>& aSelectedIds, const SearchInstancePtr& aInstance, const ContextMenuItemClickData& aClickData) noexcept override;
	void on(ContextMenuManagerListener::FilelistItemMenuSelected, const vector<DirectoryListingItemToken>& aSelectedIds, const DirectoryListingPtr& aList, const ContextMenuItemClickData& aClickData) noexcept override;
};

} // namespace webserver

#endif // DCPLUSPLUS_WEBSERVER_USER_COMMAND_MENU_H
