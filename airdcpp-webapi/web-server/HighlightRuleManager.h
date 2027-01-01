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

#ifndef DCPLUSPLUS_WEBSERVER_HIGHLIGHT_RULE_MANAGER_H
#define DCPLUSPLUS_WEBSERVER_HIGHLIGHT_RULE_MANAGER_H

#include "forward.h"

#include <web-server/WebServerManagerListener.h>

#include <airdcpp/core/Speaker.h>
#include <airdcpp/core/thread/CriticalSection.h>


namespace webserver {

class HighlightRuleManagerListener {
public:
	virtual ~HighlightRuleManagerListener() = default;
	template<int I>	struct X { enum { TYPE = I }; };

	typedef X<0> RulesUpdated;
	virtual void on(RulesUpdated) noexcept { }
};

// Stores the highlight rules of the web user interface, matching is done by the browsers
// The rules are shared by all users so they are validated before saving them
class HighlightRuleManager : public Speaker<HighlightRuleManagerListener>, private WebServerManagerListener {
public:
	explicit HighlightRuleManager(WebServerManager* aServer);
	~HighlightRuleManager() override;

	// Array of rules
	json getRules() const noexcept;

	// Throws if the rules are invalid
	void setRules(const json& aRules);

	static constexpr size_t MAX_RULES = 200;
	static constexpr size_t MAX_PATTERN_LENGTH = 500;
private:
	// Returns only known properties
	static json parseRule(const json& aRule);
	static json parseRules(const json& aRules);

	void save(const MessageCallback& aErrorF) noexcept;

	void on(WebServerManagerListener::LoadSettings, const MessageCallback& aErrorF) noexcept override;

	WebServerManager* wsm;

	mutable SharedMutex cs;
	json rules = json::array();
};

}

#endif
