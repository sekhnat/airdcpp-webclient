/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#ifndef DCPLUSPLUS_WEBSERVER_LOGAPI_H
#define DCPLUSPLUS_WEBSERVER_LOGAPI_H

#include <api/base/ApiModule.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/events/LogManager.h>


namespace webserver {
	// Logs contain private messages of all users, administrators only
	class LogApi : public ApiModule {
	public:
		explicit LogApi(Session* aSession);
	private:
		api_return handleGetFiles(ApiRequest& aRequest);
		api_return handleRead(ApiRequest& aRequest);
		api_return handleSearch(ApiRequest& aRequest);
		api_return handleFind(ApiRequest& aRequest);

		static string getHubLogPath(const string& aHubUrl, LogManager::Area aArea) noexcept;
		static string getUserLogPath(const HintedUser& aUser) noexcept;
	};
}

#endif
