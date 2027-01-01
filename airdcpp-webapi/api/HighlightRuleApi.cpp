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

#include <api/HighlightRuleApi.h>

#include <web-server/JsonUtil.h>
#include <web-server/Session.h>
#include <web-server/WebServerManager.h>


namespace webserver {
	HighlightRuleApi::HighlightRuleApi(Session* aSession) :
		SubscribableApiModule(aSession, Access::ANY),
		manager(aSession->getServer()->getHighlightRuleManager())
	{
		createSubscriptions({ "highlight_rules_updated" });

		METHOD_HANDLER(Access::ANY,				METHOD_GET,	(),	HighlightRuleApi::handleGetRules);
		METHOD_HANDLER(Access::SETTINGS_EDIT,	METHOD_PUT,	(),	HighlightRuleApi::handleSetRules);

		manager.addListener(this);
	}

	HighlightRuleApi::~HighlightRuleApi() {
		manager.removeListener(this);
	}

	api_return HighlightRuleApi::handleGetRules(ApiRequest& aRequest) {
		aRequest.setResponseBody(manager.getRules());
		return http::status::ok;
	}

	api_return HighlightRuleApi::handleSetRules(ApiRequest& aRequest) {
		manager.setRules(JsonUtil::getArrayField("rules", aRequest.getRequestBody(), true));
		aRequest.setResponseBody(manager.getRules());
		return http::status::ok;
	}

	void HighlightRuleApi::on(HighlightRuleManagerListener::RulesUpdated) noexcept {
		maybeSend("highlight_rules_updated", [this] { return manager.getRules(); });
	}
}
