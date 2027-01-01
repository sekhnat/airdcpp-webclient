/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include <airdcpp/stdinc.h>
#include <airdcpp/forward.h>

#include <airdcpp/connection/ConnectionManager.h>
#include <airdcpp/core/crypto/CryptoManager.h>
#include <airdcpp/core/io/File.h>
#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/core/timer/TimerManager.h>
#include <airdcpp/events/LogManager.h>
#include <airdcpp/filelist/DirectoryListingManager.h>
#include <airdcpp/hash/HashManager.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/modules/AutoSearchManager.h>
#include <airdcpp/modules/RSSManager.h>
#include <airdcpp/queue/QueueManager.h>
#include <airdcpp/search/SearchManager.h>
#include <airdcpp/search/SearchTypes.h>
#include <airdcpp/settings/SettingsManager.h>
#include <airdcpp/share/ShareManager.h>
#include <airdcpp/transfer/download/DownloadManager.h>
#include <airdcpp/transfer/upload/UploadManager.h>
#include <airdcpp/util/AppUtil.h>
#include <airdcpp/util/ValueGenerator.h>

#include <atomic>
#include <filesystem>
#include <iostream>
#include <random>
#include <set>
#include <stdexcept>
#include <string>
#include <thread>

namespace {

	using namespace dcpp;

	constexpr time_t HOUR = 60 * 60;
	constexpr time_t DAY = 24 * HOUR;

	class TestFailure final : public std::runtime_error {
	public:
		using std::runtime_error::runtime_error;
	};

	void require(bool aCondition, const std::string& aMessage) {
		if (!aCondition) {
			throw TestFailure(aMessage);
		}
	}

	AutoSearchManager& manager() {
		return *AutoSearchManager::getInstance();
	}

	AutoSearchPtr createItem(const std::string& aSearchString) {
		return std::make_shared<AutoSearch>(
			true, aSearchString, SEARCH_TYPE_ANY, AutoSearch::ACTION_DOWNLOAD, false, "/tmp/",
			StringMatch::PARTIAL, "", "", 0, true, true, false, "", AutoSearch::NORMAL, false
		);
	}

	AutoSearchPtr addItem(const std::string& aSearchString) {
		auto item = createItem(aSearchString);
		manager().addAutoSearch(item, false);
		return item;
	}

	void clear() {
		for (auto& item : manager().getSearchItemList()) {
			manager().removeAutoSearch(item);
		}
	}

	void testNumberDelay() {
		SettingsManager::getInstance()->set(SettingsManager::AS_DELAY_HOURS, 12);

		auto item = createItem("Example %[inc]");
		item->setUseParams(true);

		item->setLastIncFinish(GET_TIME() - 2 * HOUR);
		require(!item->removePostSearch(), "The number was changed too early");

		item->setLastIncFinish(GET_TIME() - 13 * HOUR);
		require(item->removePostSearch(), "The number wasn't changed after the delay");
	}

	void testEnableExpired() {
		for (const auto days : { 0, 5 }) {
			SettingsManager::getInstance()->set(SettingsManager::AUTOSEARCH_EXPIRE_DAYS, days);

			auto item = addItem("Expired item");
			manager().setItemActive(item, false);
			manager().updateAutoSearch(item, [](AutoSearch& aItem) { aItem.setExpireTime(GET_TIME() - DAY); });
			require(item->getStatus() == AutoSearch::STATUS_EXPIRED, "The item should have expired");

			require(manager().setItemActive(item, true), "Enabling failed");
			require(!item->expirationTimeReached(), "The item expired right after enabling it (days: " + std::to_string(days) + ")");
			clear();
		}
	}

	void testSearchTimes() {
		const auto now = GET_TIME();
		tm local{};
		localtime_r(&now, &local);

		auto item = createItem("Search times");
		item->searchDays.reset();
		item->searchDays.set(local.tm_wday);
		item->updateSearchTime();
		require(item->allowAutoSearch(), "Searching should be allowed today");

		item->searchDays.flip();
		item->updateSearchTime();
		require(!item->allowAutoSearch(), "Searching shouldn't be allowed today");

		const auto next = item->nextAllowedSearch();
		require(next > now && next <= now + DAY + HOUR, "Searching should be allowed tomorrow");

		// Farthest possible day
		item->searchDays.reset();
		item->searchDays.set((local.tm_wday + 6) % 7);
		item->updateSearchTime();
		require(item->nextAllowedSearch() > now + 5 * DAY - 2 * HOUR, "Searching was allowed too early");
		require(item->nextAllowedSearch() <= now + 6 * DAY + 2 * HOUR, "Searching was allowed too late");
	}

	void testGroups() {
		clear();
		manager().setGroups({});

		require(manager().addGroup("A") && manager().addGroup("B") && !manager().addGroup("A") && !manager().addGroup(""), "Adding groups");

		auto item = addItem("Item with group");
		auto other = addItem("Another item");
		manager().moveItemToGroup(item, "B");
		manager().moveItemToGroup(other, "Missing");
		require(item->getGroup() == "B" && other->getGroup().empty(), "Moving to groups");

		SettingsManager::getInstance()->set(SettingsManager::AS_FAILED_DEFAULT_GROUP, "B");
		require(!manager().renameGroup("B", "A"), "An existing name was used");
		require(manager().renameGroup("B", "C") && item->getGroup() == "C", "The group wasn't renamed for the item");
		require(SETTING(AS_FAILED_DEFAULT_GROUP) == "C", "The group wasn't renamed for the setting");

		manager().moveGroup("C", true);
		manager().moveGroup("C", true);
		require(manager().getGroups() == StringList({ "C", "A" }), "Wrong group order");

		require(manager().removeGroup("C", false) && item->getGroup().empty(), "The group wasn't removed from the item");
		require(manager().getSearchItemList().size() == 2, "Items were removed with the group");

		manager().moveItemToGroup(item, "A");
		require(manager().removeGroup("A", true) && !manager().removeGroup("A", true), "Removing a group");
		require(manager().getSearchItemList().size() == 1, "Items should be removed with the group");
	}

	void testSave() {
		clear();
		manager().setGroups({ "Group" });

		const auto finished = GET_TIME() - HOUR;
		{
			auto item = createItem("Saved %[inc]");
			item->setUseParams(true);
			item->setCurNumber(7);
			item->setMaxNumber(12);
			item->setLastIncFinish(finished);
			item->setGroup("Group");
			item->setExcludedString("bad words");
			item->setUserMatcher("user*");
			item->setMethod(StringMatch::REGEX);
			item->setMatcherString("^Saved.+%[inc]$");
			item->searchDays = bitset<7>("0101010");
			item->startTime = SearchTime(8, 5);
			item->endTime = SearchTime(21, 30);
			item->addPath("/finished/path/", finished);
			manager().addAutoSearch(item, false);
			manager().save();
		}

		AutoSearchManager::deleteInstance();
		AutoSearchManager::newInstance();
		manager().load();

		const auto items = manager().getSearchItemList();
		require(items.size() == 1, "The item wasn't loaded");

		const auto& item = items.front();
		require(item->getLastIncFinish() == finished, "The finish time of the number wasn't loaded");
		require(item->getStatus() == AutoSearch::STATUS_POSTSEARCH || item->getStatus() == AutoSearch::STATUS_WAITING, "Wrong status after loading");
		require(item->getCurNumber() == 7 && item->getMaxNumber() == 12, "Wrong numbers after loading");
		require(item->getGroup() == "Group" && item->getExcludedString() == "bad words" && item->getNickPattern() == "user*", "Wrong texts after loading");
		require(item->getMethod() == StringMatch::REGEX && item->match("Saved item 07") && !item->match("Saved item 08"), "Wrong matcher after loading");
		require(item->searchDays.to_string() == "0101010" && item->startTime.toString() == "0805" && item->endTime.toString() == "2130", "Wrong times after loading");
		require(item->getFinishedPaths().size() == 1, "The finished paths weren't loaded");
		clear();
	}

	// The IDs are generated by several threads
	void testRandomIds() {
		constexpr auto threadCount = 6;
		constexpr auto idCount = 5000;

		std::vector<std::vector<int>> ids(threadCount);
		std::vector<std::thread> threads;
		for (auto& threadIds : ids) {
			threads.emplace_back([&threadIds] {
				for (auto i = 0; i < idCount; i++) {
					threadIds.push_back(ValueGenerator::randInt(10));
				}
			});
		}

		for (auto& t : threads) {
			t.join();
		}

		std::set<int> uniqueIds;
		for (const auto& threadIds : ids) {
			uniqueIds.insert(threadIds.begin(), threadIds.end());
		}

		// A few of them may be the same by chance
		const auto duplicates = threadCount * idCount - static_cast<int>(uniqueIds.size());
		require(duplicates < 10, "Too many duplicate IDs: " + std::to_string(duplicates));
	}

	// Listeners must be able to read and change the items
	class Listener : public AutoSearchManagerListener {
	public:
		Listener() { manager().addListener(this); }
		~Listener() override { manager().removeListener(this); }

		void on(ItemAdded, const AutoSearchPtr& as) noexcept override { onItem(as); }
		void on(ItemRemoved, const AutoSearchPtr& as) noexcept override { onItem(as); }
		void on(ItemUpdated, const AutoSearchPtr& as, bool) noexcept override { onItem(as); }

		std::atomic<int> events = 0;
	private:
		void onItem(const AutoSearchPtr& as) noexcept {
			events++;
			manager().getBundleStatuses(as);

			WLock l(manager().getCS());
			as->updateStatus();
		}
	};

	void testListeners() {
		clear();
		Listener listener;

		std::vector<std::thread> threads;
		for (auto t = 0; t < 6; t++) {
			threads.emplace_back([t] {
				for (auto i = 0; i < 100; i++) {
					auto item = addItem("Item " + std::to_string(t) + "x" + std::to_string(i));
					manager().updateAutoSearch(item, [](AutoSearch& aItem) { aItem.setExcludedString("some excluded words"); });
					manager().setItemActive(item, false);
					manager().changeNumber(item, true);
					manager().clearPaths(item);
					manager().searchItem(item, AutoSearchManager::TYPE_MANUAL_BG);
					if (i % 2) {
						manager().removeAutoSearch(item);
					}
				}
			});
		}

		for (auto& t : threads) {
			t.join();
		}

		require(listener.events == 6 * 100 * 5 + 6 * 50, "Wrong number of events: " + std::to_string(listener.events));
		require(manager().getSearchItemList().size() == 6 * 50, "Wrong number of items");
		clear();
	}

	void testDates() {
		const std::vector<std::pair<std::string, time_t>> dates = {
			{ "Wed, 02 Oct 2002 13:00:00 GMT", 1033563600 },
			{ "Wed, 02 Oct 2002 15:00:00 +0200", 1033563600 },
			{ "2 Oct 02 08:00 EST", 1033563600 },
			{ "Wed, 02 October 2002 13:00:00 Z", 1033563600 },
			{ "2002-10-02T13:00:00Z", 1033563600 },
			{ "2002-10-02T09:30:00.123-03:30", 1033563600 },
			{ "2002-10-02", 1033516800 },
			{ "", 0 },
			{ "yesterday", 0 },
			{ "Wed, 32 Oct 2002 13:00:00 GMT", 0 },
			{ "Wed, 02 Abc 2002 13:00:00 GMT", 0 },
			{ "2002-13-02T13:00:00Z", 0 },
		};

		for (const auto& [text, time] : dates) {
			require(RSSData::parseDate(text) == time, "Wrong time for date " + text + ": " + std::to_string(RSSData::parseDate(text)));
		}
	}

	// Entries must be kept as long as the feed has them
	void testFeedSave() {
		const auto oldEntry = [](const RSSPtr& aFeed) {
			Lock l(RSSManager::getInstance()->getCS());
			const auto i = aFeed->getFeedData().find("Old <entry> & more");
			return i != aFeed->getFeedData().end() ? i->second : nullptr;
		};

		auto feed = std::make_shared<RSS>();
		RSSManager::getInstance()->updateFeedItem(feed, "http://127.0.0.1/feed", "Feed", 60, false);
		std::vector<RSSFilter> filters;
		filters.emplace_back("B pattern", "/tmp/", StringMatch::PARTIAL, "Group", true, RSSFilter::DOWNLOAD, 3, false);
		filters.emplace_back("A pattern", "/tmp/", StringMatch::EXACT, "", false, RSSFilter::REMOVE, 3, false);
		RSSManager::getInstance()->updateFilterList(feed, filters);
		RSSManager::getInstance()->renameAutoSearchGroup("Group", "New group");

		const auto added = GET_TIME() - 10 * DAY;
		const auto seen = GET_TIME() - 5 * DAY;
		{
			Lock l(RSSManager::getInstance()->getCS());
			auto data = std::make_shared<RSSData>("Old <entry> & more", "http://127.0.0.1/1", "", feed, added);
			data->setLastSeen(seen);
			feed->getFeedData().emplace(data->getTitle(), data);
			feed->setDirty(true);
		}

		RSSManager::getInstance()->save(true);
		RSSManager::deleteInstance();
		RSSManager::newInstance();
		RSSManager::getInstance()->load();

		auto loaded = RSSManager::getInstance()->getFeedByName("Feed");
		require(!!loaded && loaded->getToken() == feed->getToken(), "The feed wasn't loaded");
		require(loaded->getRssFilterList().size() == 2 && loaded->getRssFilterList().front().getFilterPattern() == "B pattern", "Wrong filter order");
		require(loaded->getRssFilterList().front().getAutosearchGroup() == "New group", "The group wasn't renamed");

		const auto entry = oldEntry(loaded);
		require(!!entry, "The old entry was removed");
		require(entry->getDateAdded() == added && entry->getLastSeen() == seen, "Wrong entry times");

		RSSManager::getInstance()->removeFeedItem(loaded);
		require(!oldEntry(loaded) && RSSManager::getInstance()->getRss().empty(), "The feed wasn't removed");
	}
}

int main() {
	const auto configPath = std::filesystem::temp_directory_path() / ("airdcpp-auto-search-test-" + std::to_string(std::random_device{}()));
	std::filesystem::create_directories(configPath);
	AppUtil::initialize(configPath.string() + "/");

	ResourceManager::newInstance();
	SettingsManager::newInstance();
	LogManager::newInstance();
	TimerManager::newInstance();
	HashManager::newInstance();
	CryptoManager::newInstance();
	SearchManager::newInstance();
	ShareManager::newInstance();
	ClientManager::newInstance();
	ConnectionManager::newInstance();
	DownloadManager::newInstance();
	UploadManager::newInstance();
	QueueManager::newInstance();
	DirectoryListingManager::newInstance();
	AutoSearchManager::newInstance();
	RSSManager::newInstance();

	auto ret = 0;
	try {
		testNumberDelay();
		testEnableExpired();
		testSearchTimes();
		testGroups();
		testSave();
		testRandomIds();
		testListeners();
		testDates();
		testFeedSave();
		std::cout << "Auto search tests passed\n";
	} catch (const std::exception& e) {
		std::cerr << "Test failed: " << e.what() << '\n';
		ret = 1;
	}

	ConnectionManager::getInstance()->shutdown([](float) {});
	QueueManager::getInstance()->shutdown();

	RSSManager::deleteInstance();
	AutoSearchManager::deleteInstance();
	DirectoryListingManager::deleteInstance();
	QueueManager::deleteInstance();
	UploadManager::deleteInstance();
	DownloadManager::deleteInstance();
	ConnectionManager::deleteInstance();
	ClientManager::deleteInstance();
	ShareManager::deleteInstance();
	SearchManager::deleteInstance();
	CryptoManager::deleteInstance();
	HashManager::deleteInstance();
	TimerManager::deleteInstance();
	LogManager::deleteInstance();
	SettingsManager::deleteInstance();
	ResourceManager::deleteInstance();

	std::filesystem::remove_all(configPath);
	return ret;
}
