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

#include <web-server/FilelistRuleRunner.h>

#include <airdcpp/filelist/DirectoryListing.h>
#include <airdcpp/filelist/DirectoryListingListener.h>
#include <airdcpp/filelist/DirectoryListingManager.h>
#include <airdcpp/modules/ADLSearch.h>
#include <airdcpp/queue/QueueManager.h>
#include <airdcpp/settings/SettingsManager.h>


namespace webserver {

class FilelistRuleRunner::ListRunner : private DirectoryListingListener {
public:
	explicit ListRunner(const DirectoryListingPtr& aList) : list(aList) {
		list->addListener(this);
	}

	~ListRunner() override {
		list->removeListener(this);
	}

	void setRequested(bool aRequested) noexcept {
		requested = aRequested;
	}
private:
	// Called from the thread of the list
	void on(DirectoryListingListener::LoadingFinished, int64_t, const string&, uint8_t) noexcept override {
		if (list->getPartialList()) {
			return;
		}

		const auto isRequested = requested.exchange(false);
		if (!isRequested && (!SETTING(USE_ADLS) || list->getIsOwnList())) {
			return;
		}

		try {
			ADLSearchManager::getInstance()->matchListing(*list, !list->getIsOwnList());
		} catch (const AbortException&) {
			// The list is being closed
		}
	}

	const DirectoryListingPtr list;
	std::atomic<bool> requested = false;
};

FilelistRuleRunner::FilelistRuleRunner() {
	DirectoryListingManager::getInstance()->addListener(this);
}

FilelistRuleRunner::~FilelistRuleRunner() {
	DirectoryListingManager::getInstance()->removeListener(this);
}

void FilelistRuleRunner::runThrow(const DirectoryListingPtr& aList, CallerPtr aCaller) {
	const auto setRequested = [&](bool aRequested) {
		Lock l(cs);
		if (auto i = runners.find(aList->getUser()->getCID()); i != runners.end()) {
			i->second->setRequested(aRequested);
		}
	};

	setRequested(true);
	if (!aList->getPartialList() || aList->getIsOwnList()) {
		aList->addFullListTask(ADC_ROOT_STR);
		return;
	}

	try {
		auto listData = FilelistAddData(aList->getHintedUser(), aCaller, ADC_ROOT_STR);
		QueueManager::getInstance()->addListHooked(listData, QueueItem::FLAG_CLIENT_VIEW);
	} catch (const Exception&) {
		setRequested(false);
		throw;
	}
}

void FilelistRuleRunner::on(DirectoryListingManagerListener::ListingCreated, const DirectoryListingPtr& aList) noexcept {
	auto runner = make_unique<ListRunner>(aList);

	Lock l(cs);
	runners[aList->getUser()->getCID()] = std::move(runner);
}

void FilelistRuleRunner::on(DirectoryListingManagerListener::ListingClosed, const DirectoryListingPtr& aList) noexcept {
	unique_ptr<ListRunner> runner;

	{
		Lock l(cs);
		if (auto i = runners.find(aList->getUser()->getCID()); i != runners.end()) {
			runner = std::move(i->second);
			runners.erase(i);
		}
	}
}

}

#endif // HAVE_CORE_MODULES
