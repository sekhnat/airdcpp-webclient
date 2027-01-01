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

#include <api/FilelistInfo.h>

#include <api/common/Deserializer.h>
#include <api/common/FileSearchParser.h>
#include <api/common/Validation.h>
#include <web-server/FilelistRuleRunner.h>
#include <web-server/JsonUtil.h>

#include <airdcpp/hub/Client.h>
#include <airdcpp/filelist/DirectoryListingManager.h>
#include <airdcpp/search/SearchQuery.h>
#include <airdcpp/search/SearchResult.h>
#include <airdcpp/share/ShareManager.h>
#include <airdcpp/share/ShareSearchInfo.h>
#include <airdcpp/util/PathUtil.h>

#ifdef HAVE_CORE_MODULES
#include <airdcpp/modules/DirectoryListingSearch.h>
#include <airdcpp/modules/DirectSearch.h>
#endif


namespace webserver {
#ifdef HAVE_CORE_MODULES
	static json serializeSearchPaths(const OrderedStringSet& aPaths, bool aTimedOut) noexcept {
		return {
			{ "paths", aPaths },
			{ "timed_out", aTimedOut },
		};
	}

	// Shared with the pending tasks as the filelist may be closed while the search is still being initialized
	class DirectSearchQueue {
	public:
		void add(const HintedUser& aUser, const SearchPtr& aSearch, const ApiCompletionF& aCompletionF) {
			// Fires hooks, don't lock
			auto directSearch = make_unique<DirectSearch>(aUser, aSearch);

			{
				Lock l(cs);
				if (!closed) {
					items.push_back({ std::move(directSearch), aCompletionF });
					return;
				}
			}

			completeClosed(aCompletionF);
		}

		void checkFinished() {
			vector<Item> finished;

			{
				Lock l(cs);
				std::erase_if(items, [&finished](Item& aItem) {
					if (!aItem.search->finished()) {
						return false;
					}

					finished.push_back(std::move(aItem));
					return true;
				});
			}

			for (const auto& item : finished) {
				OrderedStringSet paths;
				item.search->getAdcPaths(paths, true);
				item.completionF(http::status::ok, serializeSearchPaths(paths, item.search->hasTimedOut()), nullptr);
			}
		}

		void close() {
			vector<Item> pending;

			{
				Lock l(cs);
				closed = true;
				pending.swap(items);
			}

			for (const auto& item : pending) {
				completeClosed(item.completionF);
			}
		}
	private:
		struct Item {
			unique_ptr<DirectSearch> search;
			ApiCompletionF completionF;
		};

		static void completeClosed(const ApiCompletionF& aCompletionF) {
			aCompletionF(http::status::gone, nullptr, ApiRequest::toResponseErrorStr("Filelist was closed"));
		}

		CriticalSection cs;
		vector<Item> items;
		bool closed = false;
	};
#endif

	const StringList FilelistInfo::subscriptionList = {
		"filelist_updated"
	};

	FilelistInfo::FilelistInfo(ParentType* aParentModule, const DirectoryListingPtr& aFilelist) : 
		SubApiModule(aParentModule, aFilelist->getUser()->getCID().toBase32()), 
		dl(aFilelist),
		directoryView("filelist_view", this, FilelistUtils::propertyHandler, std::bind(&FilelistInfo::getCurrentViewItems, this))
#ifdef HAVE_CORE_MODULES
		, directSearches(make_shared<DirectSearchQueue>()),
		directSearchTimer(getTimer([queue = directSearches] { queue->checkFinished(); }, 250))
#endif
	{
		createSubscriptions(subscriptionList);

		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_PATCH,	(),															FilelistInfo::handleUpdateList);

		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_POST,	(EXACT_PARAM("directory")),									FilelistInfo::handleChangeDirectory);
		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_POST,	(EXACT_PARAM("read")),										FilelistInfo::handleSetRead);

		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_GET,		(EXACT_PARAM("items"), RANGE_START_PARAM, RANGE_MAX_PARAM), FilelistInfo::handleGetItems);
		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_GET,		(EXACT_PARAM("items"), TOKEN_PARAM),						FilelistInfo::handleGetItem);

		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_POST,	(EXACT_PARAM("diff")),										FilelistInfo::handleDiff);
		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_POST,	(EXACT_PARAM("reload")),									FilelistInfo::handleReload);
#ifdef HAVE_CORE_MODULES
		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_POST,	(EXACT_PARAM("search")),									FilelistInfo::handleSearch);
		METHOD_HANDLER(Access::FILELISTS_VIEW,	METHOD_POST,	(EXACT_PARAM("match_rules")),								FilelistInfo::handleMatchRules);
#endif
	}

	void FilelistInfo::init() noexcept {
		dl->addListener(this);

#ifdef HAVE_CORE_MODULES
		directSearchTimer->start(false);
#endif

		if (dl->isLoaded()) {
			auto start = GET_TICK();
			addListTask([this, start] {
				updateItems(dl->getCurrentLocationInfo().directory->getAdcPathUnsafe());
				dcdebug("Filelist %s was loaded in " I64_FMT " milliseconds\n", dl->getNick(false).c_str(), GET_TICK() - start);
			});
		}
	}

	CID FilelistInfo::getId() const noexcept {
		return dl->getUser()->getCID();
	}

	FilelistInfo::~FilelistInfo() {
#ifdef HAVE_CORE_MODULES
		directSearchTimer->stop(true);
		directSearches->close();
#endif

		dl->removeListener(this);
	}

	void FilelistInfo::addListTask(Callback&& aTask) noexcept {
		dl->addAsyncTask(getAsyncWrapper(std::move(aTask)));
	}

	api_return FilelistInfo::handleUpdateList(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();
		if (dl->getIsOwnList()) {
			auto profile = Deserializer::deserializeOptionalShareProfile(reqJson);
			if (profile) {
				dl->addShareProfileChangeTask(*profile);
			}
		} else {
			auto client = Deserializer::deserializeClient(reqJson, true);
			if (client) {
				dl->addHubUrlChangeTask(client->getHubUrl());
			}
		}

		return http::status::no_content;
	}

	api_return FilelistInfo::handleGetItems(ApiRequest& aRequest) {
		int start = aRequest.getRangeParam(START_POS);
		int count = aRequest.getRangeParam(MAX_COUNT);

		{
			auto curDir = ensureCurrentDirectoryLoaded();
			aRequest.setResponseBody({
				{ "list_path", curDir->getAdcPathUnsafe() },
				{ "items", Serializer::serializeItemList(start, count, FilelistUtils::propertyHandler, currentViewItems) },
			});
		}

		return http::status::ok;
	}

	DirectoryListing::DirectoryPtr FilelistInfo::ensureCurrentDirectoryLoaded() const {
		auto curDir = dl->getCurrentLocationInfo().directory;
		if (!curDir) {
			throw RequestException(http::status::service_unavailable, "Filelist has not finished loading yet");
		}

		if (!curDir->isComplete()) {
			throw RequestException(http::status::service_unavailable, "Content of directory " + curDir->getAdcPathUnsafe() + " is not yet available");
		}

		if (!currentViewItemsInitialized) {
			// The list content is know but the module hasn't initialized view items yet
			// It can especially with extensions having filelist context menu items that try get fetch 
			// items by ID for the first time (that will trigger initialization of the filelist module)

			// Wait as that shouldn't take too long
			for (auto i = 0; i < (2000 / 20); ++i) {
				if (!currentViewItemsInitialized) {
					Thread::sleep(20);
				}
			}

			if (!currentViewItemsInitialized) {
				throw RequestException(http::status::service_unavailable, "Content of directory " + curDir->getAdcPathUnsafe() + " has not finished loading yet");
			}
		}

		return curDir;
	}

	api_return FilelistInfo::handleGetItem(ApiRequest& aRequest) {
		auto itemId = aRequest.getTokenParam();

		// Ensure directory and view items are ready (wait if needed)
		auto curDir = ensureCurrentDirectoryLoaded();

		FilelistItemInfoPtr item = nullptr;
		{
			RLock l(cs);

			auto it = ranges::find_if(currentViewItems, [itemId](const FilelistItemInfoPtr& aInfo) {
				return aInfo->getToken() == itemId;
			});

			if (it != currentViewItems.end()) {
				item = *it;
			}
		}

		// Also allow querying the current directory item itself
		if (!item) {
			auto dirInfo = std::make_shared<FilelistItemInfo>(curDir, dl->getShareProfile());
			if (dirInfo->getToken() == itemId) {
				item = dirInfo;
			}
		}

		if (!item) {
			aRequest.setResponseErrorStr("Item " + Util::toString(itemId) + " was not found");
			return http::status::not_found;
		}

		aRequest.setResponseBody(Serializer::serializeItem(item, FilelistUtils::propertyHandler));
		return http::status::ok;
	}

	api_return FilelistInfo::handleChangeDirectory(ApiRequest& aRequest) {
		const auto& j = aRequest.getRequestBody();

		auto listPath = Validation::validateAdcDirectoryPath(JsonUtil::getField<string>("list_path", j, false));
		auto reload = JsonUtil::getOptionalFieldDefault<bool>("reload", j, false);

		dl->addDirectoryChangeTask(listPath, reload ? DirectoryListing::DirectoryLoadType::CHANGE_RELOAD : DirectoryListing::DirectoryLoadType::CHANGE_NORMAL);
		return http::status::no_content;
	}

	api_return FilelistInfo::handleDiff(ApiRequest& aRequest) {
		const auto& reqJson = aRequest.getRequestBody();

		if (!dl->isLoaded()) {
			aRequest.setResponseErrorStr("Filelist has not finished loading yet");
			return http::status::service_unavailable;
		}

		if (dl->getPartialList() && !dl->getIsOwnList()) {
			aRequest.setResponseErrorStr("Partial filelists can't be compared");
			return http::status::bad_request;
		}

		const auto otherListId = JsonUtil::getOptionalField<string>("filelist_id", reqJson);
		const auto shareProfile = Deserializer::deserializeOptionalShareProfile(reqJson);
		if (!!otherListId == !!shareProfile) {
			aRequest.setResponseErrorStr("Either filelist_id or share_profile must be provided");
			return http::status::bad_request;
		}

		if (shareProfile) {
			dl->addListDiffTask(Util::toString(*shareProfile), true);
			return http::status::no_content;
		}

		const auto otherCID = Deserializer::parseCID(*otherListId);
		if (otherCID == getId()) {
			aRequest.setResponseErrorStr("Filelist can't be compared with itself");
			return http::status::bad_request;
		}

		const auto lists = DirectoryListingManager::getInstance()->getLists();
		const auto other = ranges::find_if(lists | views::values, [&otherCID](const DirectoryListingPtr& aList) {
			return aList->getToken() == otherCID;
		});

		if (other.base() == lists.end()) {
			aRequest.setResponseErrorStr("Filelist " + *otherListId + " was not found");
			return http::status::not_found;
		}

		const auto& otherList = *other;
		if (!otherList->getIsOwnList() && (otherList->getPartialList() || !otherList->isLoaded())) {
			aRequest.setResponseErrorStr("The other filelist is partial or it has not finished loading yet");
			return http::status::bad_request;
		}

		// Own lists use the share profile as file name
		dl->addListDiffTask(otherList->getFileName(), otherList->getIsOwnList());
		return http::status::no_content;
	}

	api_return FilelistInfo::handleReload(ApiRequest& aRequest) {
		if (!dl->isLoaded()) {
			aRequest.setResponseErrorStr("Filelist has not finished loading yet");
			return http::status::service_unavailable;
		}

		if (!dl->getPartialList()) {
			dl->addFullListTask(ADC_ROOT_STR);
		} else {
			dl->addDirectoryChangeTask(ADC_ROOT_STR, DirectoryListing::DirectoryLoadType::CHANGE_RELOAD);
		}

		return http::status::no_content;
	}

#ifdef HAVE_CORE_MODULES
	api_return FilelistInfo::handleSearch(ApiRequest& aRequest) {
		auto s = FileSearchParser::parseSearch(aRequest.getRequestBody(), true);
		s->returnParents = true;

		if (!dl->isLoaded()) {
			aRequest.setResponseErrorStr("Filelist has not finished loading yet");
			return http::status::service_unavailable;
		}

		if (dl->getPartialList() && !dl->getIsOwnList() && !dl->getUser()->isNMDC()) {
			// The full content is known only by the remote user
			if (!dl->getUser()->isOnline()) {
				aRequest.setResponseErrorStr(STRING(USER_OFFLINE));
				return http::status::bad_request;
			}

			addAsyncTask([queue = directSearches, user = dl->getHintedUser(), s, complete = aRequest.defer()] {
				queue->add(user, s, complete);
			});

			return CODE_DEFERRED;
		}

		// The task is run by the list itself
		dl->addAsyncTask([list = dl.get(), s, complete = aRequest.defer()] {
			OrderedStringSet paths;

			unique_ptr<SearchQuery> matcher(SearchQuery::fromSearch(s));
			if (list->getPartialList() && list->getIsOwnList()) {
				SearchResultList results;
				ShareSearch shareSearch(*matcher, list->getShareProfile(), nullptr, s->path);
				try {
					ShareManager::getInstance()->search(results, shareSearch);
				} catch (const ShareException&) {
					// The path doesn't exist, no results
				}

				for (const auto& sr : results) {
					paths.insert(sr->getAdcFilePath());
				}
			} else if (const auto dir = list->findDirectoryUnsafe(s->path); dir) {
				DirectoryListingSearch::searchRecursive(dir, paths, *matcher);
			}

			complete(http::status::ok, serializeSearchPaths(paths, false), nullptr);
		});

		return CODE_DEFERRED;
	}

	api_return FilelistInfo::handleMatchRules(ApiRequest& aRequest) {
		auto runner = FilelistRuleRunner::getInstance();
		if (!runner) {
			aRequest.setResponseErrorStr("Filelist rules aren't run by this application");
			return http::status::bad_request;
		}

		if (!dl->isLoaded()) {
			aRequest.setResponseErrorStr("Filelist has not finished loading yet");
			return http::status::service_unavailable;
		}

		// Queueing runs hooks
		addAsyncTask([runner, list = dl, complete = aRequest.defer(), caller = aRequest.getOwnerPtr()] {
			try {
				runner->runThrow(list, caller);
			} catch (const Exception& e) {
				complete(http::status::bad_request, nullptr, ApiRequest::toResponseErrorStr(e.getError()));
				return;
			}

			complete(http::status::no_content, nullptr, nullptr);
		});

		return CODE_DEFERRED;
	}
#endif

	api_return FilelistInfo::handleSetRead(ApiRequest&) {
		dl->setRead();
		return http::status::no_content;
	}

	FilelistItemInfo::List FilelistInfo::getCurrentViewItems() {
		RLock l(cs);
		return currentViewItems;
	}

	string FilelistInfo::formatState(const DirectoryListingPtr& aList) noexcept {
		if (aList->getDownloadState() == DirectoryListing::STATE_DOWNLOADED) {
			return aList->isLoaded() ? "loaded" : "loading";
		}

		return Serializer::serializeDownloadState(*aList.get());
	}

	json FilelistInfo::serializeState(const DirectoryListingPtr& aList) noexcept {
		if (aList->getDownloadState() == DirectoryListing::STATE_DOWNLOADED) {
			bool loading = !aList->getCurrentLocationInfo().directory || aList->getCurrentLocationInfo().directory->getLoading() != DirectoryListing::DirectoryLoadType::NONE;
			return {
				{ "id", loading ? "loading" : "loaded" },
				{ "str", loading ? "Parsing data" : "Loaded" },
			};
		}

		return Serializer::serializeDownloadState(*aList.get());
	}

	json FilelistInfo::serializeLocation(const DirectoryListingPtr& aListing) noexcept {
		const auto& location = aListing->getCurrentLocationInfo();
		if (!location.directory) {
			// The list hasn't been loaded yet
			return nullptr;
		}

		auto ret = Serializer::serializeItem(std::make_shared<FilelistItemInfo>(location.directory, aListing->getShareProfile()), FilelistUtils::propertyHandler);

		ret["size"] = location.totalSize;
		return ret;
	}

	// This should be called only from the filelist thread
	void FilelistInfo::updateItems(const string& aPath) noexcept {
		// Build off-lock
		FilelistItemInfo::List newItems;

		auto curDir = dl->findDirectoryUnsafe(aPath);
		if (!curDir) {
			return;
		}

		if (!dl->getPartialList()) {
			// Content information of directories is received only for partial lists
			curDir->setContentInfo(curDir->getContentInfoRecursive(curDir->isVirtual()));
			for (const auto& d : curDir->directories | views::values) {
				d->setContentInfo(d->getContentInfoRecursive(d->isVirtual()));
			}
		}

		for (const auto& d : curDir->directories | views::values)
			newItems.emplace_back(std::make_shared<FilelistItemInfo>(d, dl->getShareProfile()));
		for (const auto& f : curDir->files)
			newItems.emplace_back(std::make_shared<FilelistItemInfo>(f, dl->getShareProfile()));

		{
			WLock l(cs);
			currentViewItemsInitialized = false;
			currentViewItems.swap(newItems);
			currentViewItemsInitialized = true;
		}

		directoryView.resetItems();
		onSessionUpdated({
			{ "location", serializeLocation(dl) },
			{ "read", dl->isRead() },
			{ "partial_list", dl->getPartialList() },
		});
	}

	void FilelistInfo::on(DirectoryListingListener::LoadingFailed, const string&) noexcept {

	}

	void FilelistInfo::on(DirectoryListingListener::LoadingStarted, bool /*aChangeDir*/) noexcept {

	}

	void FilelistInfo::on(DirectoryListingListener::LoadingFinished, int64_t /*aStart*/, const string& aLoadedPath, uint8_t aType) noexcept {
		if (static_cast<DirectoryListing::DirectoryLoadType>(aType) != DirectoryListing::DirectoryLoadType::LOAD_CONTENT) {
			// Insert new items
			updateItems(aLoadedPath);
		} else if (PathUtil::isParentOrExactAdc(aLoadedPath, dl->getCurrentLocationInfo().directory->getAdcPathUnsafe())) {
			// Reload directory content
			updateItems(dl->getCurrentLocationInfo().directory->getAdcPathUnsafe());
		}
	}

	void FilelistInfo::on(DirectoryListingListener::ChangeDirectory, const string& aPath, uint8_t /*aChangeType*/) noexcept {
		updateItems(aPath);
	}

	void FilelistInfo::on(DirectoryListingListener::UpdateStatusMessage, const string& /*aMessage*/) noexcept {

	}

	void FilelistInfo::on(DirectoryListingListener::StateChanged) noexcept {
		onSessionUpdated({
			{ "state", serializeState(dl) }
		});
	}

	void FilelistInfo::on(DirectoryListingListener::Read) noexcept {
		onSessionUpdated({
			{ "read", dl->isRead() }
		});
	}

	void FilelistInfo::on(DirectoryListingListener::UserUpdated) noexcept {
		onSessionUpdated({
			{ "user", Serializer::serializeHintedUser(dl->getHintedUser()) }
		});
	}

	void FilelistInfo::on(DirectoryListingListener::ShareProfileChanged) noexcept {
		onSessionUpdated({
			{ "share_profile", Serializer::serializeShareProfileSimple(*dl->getShareProfile()) }
		});
	}

	void FilelistInfo::onSessionUpdated(const json& aData) noexcept {
		if (!subscriptionActive("filelist_updated")) {
			return;
		}

		send("filelist_updated", aData);
	}
}