/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include <airdcpp/stdinc.h>
#include <airdcpp/forward.h>

#include <airdcpp/connection/ConnectionManager.h>
#include <airdcpp/core/crypto/CryptoManager.h>
#include <airdcpp/core/io/File.h>
#include <airdcpp/core/io/compress/BZUtils.h>
#include <airdcpp/core/io/stream/FilteredFile.h>
#include <airdcpp/core/io/stream/Streams.h>
#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/core/timer/TimerManager.h>
#include <airdcpp/events/LogManager.h>
#include <airdcpp/filelist/DirectoryListing.h>
#include <airdcpp/filelist/DirectoryListingDirectory.h>
#include <airdcpp/filelist/DirectoryListingManager.h>
#include <airdcpp/hash/HashManager.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/modules/ADLSearch.h>
#include <airdcpp/modules/FinishedManager.h>
#include <airdcpp/modules/HublistManager.h>
#include <airdcpp/queue/QueueManager.h>
#include <airdcpp/search/SearchManager.h>
#include <airdcpp/settings/SettingsManager.h>
#include <airdcpp/share/ShareManager.h>
#include <airdcpp/transfer/download/DownloadManager.h>
#include <airdcpp/transfer/upload/UploadManager.h>
#include <airdcpp/util/AppUtil.h>
#include <airdcpp/util/PathUtil.h>

#include <atomic>
#include <filesystem>
#include <iostream>
#include <random>
#include <stdexcept>
#include <string>
#include <thread>

namespace {

	using namespace dcpp;

	class TestFailure final : public std::runtime_error {
	public:
		using std::runtime_error::runtime_error;
	};

	void require(bool aCondition, const std::string& aMessage) {
		if (!aCondition) {
			throw TestFailure(aMessage);
		}
	}

	ADLSearchManager& adl() {
		return *ADLSearchManager::getInstance();
	}

	HintedUser createUser(char aId) {
		uint8_t data[CID::SIZE] = { static_cast<uint8_t>(aId) };
		return HintedUser(std::make_shared<User>(CID(data)), "adc://hub.example");
	}

	// Files: /Root/Music/<prefix>small.mp3 (100 B), /Root/Music/<prefix>big.mp3 (5 MiB), /Root/Videos/<prefix>movie.mkv (50 MiB)
	std::shared_ptr<DirectoryListing> loadList(char aId, const std::string& aPrefix) {
		static std::atomic<int> counter = 0;
		const auto path = AppUtil::getPath(AppUtil::PATH_USER_CONFIG) + "list" + std::to_string(counter++) + ".xml";
		const auto file = [&](const std::string& aName, int64_t aSize) {
			static std::atomic<int> tth = 0;
			TTHValue root;
			*reinterpret_cast<int*>(root.data) = ++tth;
			return "<File Name=\"" + aPrefix + aName + "\" Size=\"" + std::to_string(aSize) + "\" TTH=\"" + root.toBase32() + "\"/>";
		};

		{
			File f(path, File::WRITE, File::CREATE | File::TRUNCATE);
			f.write(
				"<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\"?><FileListing Version=\"1\" Base=\"/\"><Directory Name=\"Root\">"
				"<Directory Name=\"Music\">" + file("small.mp3", 100) + file("big.mp3", 5 * 1024 * 1024) + "</Directory>"
				"<Directory Name=\"Videos\">" + file("movie.mkv", 50 * 1024 * 1024) + "</Directory></Directory></FileListing>"
			);
		}

		auto list = std::make_shared<DirectoryListing>(createUser(aId), false, path, false, nullptr, false);
		list->loadFile();
		return list;
	}

	std::string getResults(const DirectoryListing& aList) {
		std::string ret;
		for (const auto& dir : aList.getRoot()->directories | views::values) {
			if (!dir->isVirtual()) {
				continue;
			}

			ret += dir->getName() + ":";
			for (const auto& file : dir->files) {
				ret += file->getName() + ",";
			}

			for (const auto& subDir : dir->directories | views::values) {
				ret += subDir->getName() + "(" + std::to_string(subDir->files.size()) + "),";
			}
		}

		return ret;
	}

	ADLSearch createSearch(const std::string& aPattern, const std::string& aDestination, bool aRegex = false) {
		ADLSearch search;
		search.setRegEx(aRegex);
		search.setPattern(aPattern);
		search.setDestDir(aDestination);
		return search;
	}

	void addSearch(ADLSearch aSearch) {
		require(adl().addCollection(aSearch, static_cast<int>(adl().getSearches().size())), "Adding failed");
	}

	std::string match(bool aAllowQueue = false) {
		auto list = loadList('a', "");
		adl().matchListing(*list, aAllowQueue);
		return getResults(*list);
	}

	void clearSearches() {
		for (const auto& search : adl().getSearches()) {
			adl().removeSearch(search.getToken());
		}
	}

	void testFilelistRules() {
		clearSearches();
		require(match().empty(), "Results without any rules");

		addSearch(createSearch("mp3", "Music"));
		require(match() == "<<<Music>>>:small.mp3,big.mp3,", "Wrong file results: " + match());

		// Changes must take effect at once
		auto search = adl().getSearches().front();
		search.setRegEx(true);
		search.setPattern("^movie");
		require(adl().updateSearch(search) && match() == "<<<Music>>>:movie.mkv,", "Wrong results after editing: " + match());
		require(adl().getSearches().front().getToken() == search.getToken(), "The ID was changed when editing");

		// Sizes
		search.setRegEx(false);
		search.setPattern(".m");
		search.minFileSize = 1;
		search.maxFileSize = 10;
		search.typeFileSize = ADLSearch::SizeMegaBytes;
		adl().updateSearch(search);
		require(match() == "<<<Music>>>:big.mp3,", "Wrong results with size limits: " + match());

		// Directories and full paths
		auto directories = createSearch("Videos", "Dirs");
		directories.sourceType = ADLSearch::OnlyDirectory;
		addSearch(directories);

		auto paths = createSearch("Music\\small", "Paths");
		paths.sourceType = ADLSearch::FullPath;
		addSearch(paths);
		require(match() == "<<<Dirs>>>:Videos(1),<<<Music>>>:big.mp3,<<<Paths>>>:small.mp3,", "Wrong results with several rules: " + match());

		// Matching the same list again shouldn't add anything
		auto list = loadList('a', "");
		adl().matchListing(*list, false);
		adl().matchListing(*list, false);
		require(getResults(*list) == match(), "Wrong results when matching twice: " + getResults(*list));

		// Order and states
		const auto last = adl().getSearches().back().getToken();
		require(adl().moveSearch(last, true) && adl().getSearches()[1].getToken() == last, "Moving failed");
		require(adl().moveSearch(search.getToken(), true) && adl().getSearches().front().getToken() == search.getToken(), "The first rule was moved");
		require(!adl().moveSearch(-1, true) && !adl().removeSearch(-1) && !adl().getSearch(-1), "A missing rule was found");

		search.isActive = false;
		adl().updateSearch(search);
		require(match().find("Music") == std::string::npos, "A disabled rule was used");

		// Saving
		adl().save(true);
		adl().load();
		const auto loaded = adl().getSearches();
		require(loaded.size() == 3 && !loaded.front().isActive && loaded.front().maxFileSize == 10 && loaded[1].getDestDir() == "Paths", "Wrong rules after loading");
	}

	// Lists must not get results from each other, and the rules may be changed at the same time
	void testConcurrentMatching() {
		clearSearches();
		addSearch(createSearch("small", "First"));
		addSearch(createSearch("movie", "Second"));

		std::atomic<bool> stop = false;
		std::atomic<int> failures = 0;
		std::thread editor([&] {
			while (!stop) {
				auto search = createSearch("nothing", "Extra");
				adl().addCollection(search, 0);
				adl().moveSearch(search.getToken(), false);
				adl().removeSearch(search.getToken());
			}
		});

		std::vector<std::thread> threads;
		for (auto t = 0; t < 6; t++) {
			threads.emplace_back([t, &failures] {
				const auto prefix = std::to_string(t) + "_";
				for (auto i = 0; i < 60; i++) {
					auto list = loadList(static_cast<char>('a' + t), prefix);
					adl().matchListing(*list, false);
					if (getResults(*list) != "<<<First>>>:" + prefix + "small.mp3,<<<Second>>>:" + prefix + "movie.mkv,") {
						failures++;
					}
				}
			});
		}

		for (auto& t : threads) {
			t.join();
		}

		stop = true;
		editor.join();
		require(failures == 0, "Wrong results in " + std::to_string(failures) + " lists");
		clearSearches();
	}

	std::string createHubList(const std::string& aName, int aCount) {
		std::string ret = "<?xml version=\"1.0\" encoding=\"utf-8\"?><Hublist Name=\"x\"><Hubs><Columns/>";
		for (auto i = 0; i < aCount; i++) {
			ret += "<Hub Name=\"" + aName + std::to_string(i) + "\" Address=\"adc://hub" + std::to_string(i) + "\" Description=\"d\" Users=\"10\"/>";
		}

		return ret + "</Hubs></Hublist>";
	}

	std::string compress(const std::string& aData) {
		std::string ret;
		StringOutputStream output(ret);
		FilteredOutputStream<BZFilter, false> filter(&output);
		filter.write(aData);
		filter.flushBuffers(true);
		return ret;
	}

	void testHubLists() {
		auto& manager = *HublistManager::getInstance();
		const StringList urls = { "https://a.example/list.xml", "https://b.example/list.xml.bz2", "https://c.example/big.xml" };
		manager.setHubLists(urls);

		const auto writeCache = [](const std::string& aUrl, const std::string& aData) {
			File f(AppUtil::getPath(AppUtil::PATH_USER_LOCAL) + "HubLists/" + PathUtil::validateFileName(aUrl), File::WRITE, File::CREATE | File::TRUNCATE);
			f.write(aData);
		};

		// The type is found out from the content
		writeCache(urls[0], compress(createHubList("A", 3)));
		writeCache(urls[1], createHubList("B", 5));
		writeCache(urls[2], compress(createHubList("C", 60000)));
		for (const auto& url : urls) {
			manager.loadList(url, false);
		}

		for (auto i = 0; i < 500 && manager.getLists().back().hubCount == 0; i++) {
			std::this_thread::sleep_for(std::chrono::milliseconds(10));
		}

		const auto lists = manager.getLists();
		require(lists.size() == 3 && lists[0].hubCount == 3 && lists[1].hubCount == 5, "Wrong hub counts");
		require(lists[2].hubCount == HublistManager::MAX_HUBS, "The number of hubs wasn't limited: " + std::to_string(lists[2].hubCount));
		require(manager.getHubs(lists[0].id).front().getName() == "A0" && manager.getHubs(lists[1].id).back().getName() == "B4", "Hubs of another list were returned");
		require(lists[0].state == HublistManager::State::IDLE && lists[0].lastUpdate > 0, "Wrong list state");

		// IDs
		manager.setHubLists({ urls[1], urls[0] });
		require(manager.getLists()[1].id == lists[0].id && !manager.getList(lists[2].id) && manager.getHubs(lists[2].id).empty(), "Wrong lists after changing them");

		manager.resetHubLists();
		require(manager.getLists().size() > 2 && !manager.getList(lists[0].id), "The default lists weren't restored");
	}

	class UploadListener : public FinishedManagerListener {
	public:
		void on(AddedUl, const FinishedItemPtr&) noexcept override { added++; }
		void on(RemovedUl, const FinishedItemPtr& aItem) noexcept override { removed.push_back(aItem->getTarget()); }
		void on(ClearedUl) noexcept override { cleared++; }

		int added = 0;
		int cleared = 0;
		StringList removed;
	};

	void testFinishedUploads() {
		auto& manager = *FinishedManager::getInstance();

		UploadListener listener;
		manager.addListener(&listener);
		manager.setMaxCount(3);
		for (auto i = 0; i < 5; i++) {
			manager.add(std::make_shared<FinishedItem>("/file" + std::to_string(i), createUser('a'), 100, 10, GET_TIME()));
		}

		require(manager.getUploads().size() == 3 && manager.getUploads().front()->getTarget() == "/file2", "The oldest uploads weren't removed");
		require(listener.added == 5 && listener.removed == StringList({ "/file0", "/file1" }), "Wrong events when exceeding the limit");

		const auto item = manager.getUploads()[1];
		manager.remove(manager.getUpload(item->getToken()));
		manager.remove(item);
		require(manager.getUploads().size() == 2 && !manager.getUpload(item->getToken()) && listener.removed.size() == 3, "Removing failed");

		manager.removeAll();
		require(manager.getUploads().empty() && listener.cleared == 1, "Clearing failed");
		manager.removeListener(&listener);
	}
}

int main() {
	const auto configPath = std::filesystem::temp_directory_path() / ("airdcpp-module-test-" + std::to_string(std::random_device{}()));
	std::filesystem::create_directories(configPath);

	// The hub lists are saved in the local data directory
	setenv("HOME", configPath.c_str(), 1);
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
	ADLSearchManager::newInstance();
	HublistManager::newInstance();
	FinishedManager::newInstance();

	auto ret = 0;
	try {
		require(AppUtil::getPath(AppUtil::PATH_USER_LOCAL).starts_with(configPath.string()), "The test would use the real data directory");

		testFilelistRules();
		testConcurrentMatching();
		testHubLists();
		testFinishedUploads();
		std::cout << "Module tests passed\n";
	} catch (const std::exception& e) {
		std::cerr << "Test failed: " << e.what() << '\n';
		ret = 1;
	}

	ConnectionManager::getInstance()->shutdown([](float) {});
	QueueManager::getInstance()->shutdown();

	FinishedManager::deleteInstance();
	HublistManager::deleteInstance();
	ADLSearchManager::deleteInstance();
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
