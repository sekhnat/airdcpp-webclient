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

#ifndef DCPLUSPLUS_WEBSERVER_FILELIST_RULE_RUNNER_H
#define DCPLUSPLUS_WEBSERVER_FILELIST_RULE_RUNNER_H

#ifdef HAVE_CORE_MODULES

#include "forward.h"

#include <airdcpp/core/Singleton.h>
#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/core/thread/CriticalSection.h>
#include <airdcpp/filelist/DirectoryListingManagerListener.h>
#include <airdcpp/queue/QueueAddInfo.h>


namespace webserver {

// Runs the filelist rules (ADL search) for opened filelists
// Should be used only by applications that don't run them in any other way
// Must be created before the web sessions as the results must be added before the sessions load the content
class FilelistRuleRunner : public dcpp::Singleton<FilelistRuleRunner>, private DirectoryListingManagerListener {
public:
	FilelistRuleRunner();
	~FilelistRuleRunner() override;

	// Load the list again and run the rules, even if they aren't run automatically
	// The full list is downloaded first if only a part of it is known
	// Throws if the list can't be queued
	void runThrow(const DirectoryListingPtr& aList, CallerPtr aCaller);
private:
	class ListRunner;

	CriticalSection cs;
	map<CID, unique_ptr<ListRunner>> runners;

	void on(DirectoryListingManagerListener::ListingCreated, const DirectoryListingPtr& aList) noexcept override;
	void on(DirectoryListingManagerListener::ListingClosed, const DirectoryListingPtr& aList) noexcept override;
};

}

#endif // HAVE_CORE_MODULES

#endif
