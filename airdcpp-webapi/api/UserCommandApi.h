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

#ifndef DCPLUSPLUS_DCPP_USERCOMMANDAPI_H
#define DCPLUSPLUS_DCPP_USERCOMMANDAPI_H

#include <api/base/ApiModule.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/hub/user_command/UserCommand.h>


namespace webserver {
	// Management of the commands that were created by the user
	class UserCommandApi : public ApiModule {
	public:
		explicit UserCommandApi(Session* aSession);
	private:
		api_return handleGetCommands(ApiRequest& aRequest);
		api_return handleAddCommand(ApiRequest& aRequest);
		api_return handleGetCommand(ApiRequest& aRequest);
		api_return handleUpdateCommand(ApiRequest& aRequest);
		api_return handleRemoveCommand(ApiRequest& aRequest);
		api_return handleMoveCommand(ApiRequest& aRequest);

		// Throws if there is no such command or if it was sent by a hub
		static UserCommand parseCommandParam(ApiRequest& aRequest);

		// Returns the command with the updated properties
		static UserCommand updateProperties(const UserCommand& aCommand, const json& aJson);

		static json serializeCommand(const UserCommand& aCommand) noexcept;
	};
}

#endif
