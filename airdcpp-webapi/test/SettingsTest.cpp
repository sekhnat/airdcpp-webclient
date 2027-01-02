/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <api/CoreSettings.h>
#include <api/common/SettingUtils.h>

#include <airdcpp/connection/ConnectionManager.h>
#include <airdcpp/connection/ThrottleManager.h>
#include <airdcpp/core/geo/GeoManager.h>
#include <airdcpp/core/io/File.h>
#include <airdcpp/core/localization/Localization.h>
#include <airdcpp/core/localization/ResourceManager.h>
#include <airdcpp/core/timer/TimerManager.h>
#include <airdcpp/settings/SettingsManager.h>
#include <airdcpp/util/AppUtil.h>

#include <atomic>
#include <filesystem>
#include <iostream>
#include <random>
#include <set>
#include <stdexcept>
#include <string>
#include <thread>

#include <zlib.h>

namespace {

	using namespace dcpp;
	using namespace webserver;

	class TestFailure final : public std::runtime_error {
	public:
		using std::runtime_error::runtime_error;
	};

	// The current step and the number of finished country lookups
	std::atomic<const char*> currentStep = "startup";
	std::atomic<int> lookups = 0;

	// Report the step if the test hangs, as the output would be lost when ctest kills the process
	void startWatchdog() {
		std::thread([] {
			std::this_thread::sleep_for(std::chrono::seconds(40));
			const auto oldLookups = lookups.load();
			std::this_thread::sleep_for(std::chrono::seconds(1));
			std::cerr << "Test failed: timeout in " << currentStep << " (country lookups: " << oldLookups << ", after a second: " << lookups << ")" << std::endl;
			std::_Exit(1);
		}).detach();
	}

	void require(bool aCondition, const std::string& aMessage) {
		if (!aCondition) {
			throw TestFailure(aMessage);
		}
	}

	bool isValid(const ApiSettingItem& aItem, const json& aValue) {
		try {
			SettingUtils::validateValue(aValue, aItem, nullptr);
			return true;
		} catch (const std::exception&) {
			return false;
		}
	}

	const CoreSettingItem& getSetting(const std::string& aKey) {
		const auto setting = ApiSettingItem::findSettingItem<CoreSettingItem>(coreSettings, aKey);
		require(setting, "Setting " + aKey + " was not found");
		return *setting;
	}

	void testDefinitions() {
		std::set<std::string> keys;
		for (const auto& item : coreSettings) {
			require(keys.insert(item.name).second, "Duplicate key " + item.name);
			require(!item.getTitle().empty(), "No title for " + item.name);

			if (item.type == ApiSettingItem::TYPE_NUMBER) {
				const auto& minMax = item.getMinMax();
				const auto value = item.getDefaultValue().get<int>();
				require(minMax.min < minMax.max && value >= minMax.min && value <= minMax.max, "The default value of " + item.name + " is outside the limits");
				require(!isValid(item, static_cast<int64_t>(minMax.min) - 1), "Too low value was accepted for " + item.name);
			}
		}
	}

	void testLimits() {
		const auto check = [](const std::string& aKey, int aMin, int aMax) {
			const auto& item = getSetting(aKey);
			require(isValid(item, aMin) && isValid(item, aMax), "A value within the limits was refused for " + aKey);
			require(!isValid(item, aMin - 1) && !isValid(item, aMax + 1), "A value outside the limits was accepted for " + aKey);
		};

		check("slow_disconnect_time", 1, 86400);
		check("slow_disconnect_min_sources", 1, 1000);
		check("slow_remove_mode", SettingsManager::QUEUE_FILE, SettingsManager::QUEUE_ALL);
		check("prio_auto_mode", SettingsManager::PRIO_DISABLED, SettingsManager::PRIO_PROGRESS);
		check("prio_auto_interval", 1, 86400);
		check("segments_max", 1, 10);
		check("recent_bundle_hours", 0, 10000);
		check("max_running_bundles", 0, 1000);
		check("download_connections_second", 0, 100);
		check("upload_minislots", 1, 100);
		check("upload_partial_slots", 0, 100);

		require(getSetting("slow_remove_mode").getEnumOptions().size() == 3 && getSetting("prio_auto_mode").getEnumOptions().size() == 3, "Wrong enum options");
		require(!isValid(getSetting("slow_disconnect_default"), 1) && !isValid(getSetting("slow_disconnect_speed"), "fast"), "A value with a wrong type was accepted");
	}

	// The alternative limits are used only during the selected hours
	void testLimitsInUse() {
		auto settings = SettingsManager::getInstance();
		const auto isAlternative = [] {
			const auto download = ThrottleManager::getCurSetting(SettingsManager::MAX_DOWNLOAD_SPEED_MAIN) == SettingsManager::MAX_DOWNLOAD_SPEED_ALTERNATE;
			const auto upload = ThrottleManager::getCurSetting(SettingsManager::MAX_UPLOAD_SPEED_MAIN) == SettingsManager::MAX_UPLOAD_SPEED_ALTERNATE;
			require(download == upload, "Different limits for downloads and uploads");
			return download;
		};

		require(!isAlternative(), "Alternative limits are used by default");

		settings->set(SettingsManager::TIME_DEPENDENT_THROTTLE, true);
		const auto now = time(nullptr);

		// The hour may change during the test
		const auto hour = localtime(&now)->tm_hour;
		const auto setHours = [&](int aStart, int aEnd) {
			settings->set(SettingsManager::BANDWIDTH_LIMIT_START, (hour + aStart) % 24);
			settings->set(SettingsManager::BANDWIDTH_LIMIT_END, (hour + aEnd) % 24);
		};

		setHours(23, 2);
		require(isAlternative(), "Alternative limits aren't used");
		setHours(3, 20);
		require(!isAlternative(), "Alternative limits are used at a wrong time");

		settings->set(SettingsManager::TIME_DEPENDENT_THROTTLE, false);
	}

	void testConnectionAttempts() {
		uint8_t data[CID::SIZE] = { 1 };
		ConnectionQueueItem item(HintedUser(std::make_shared<User>(CID(data)), "adc://hub.example"), CONNECTION_TYPE_DOWNLOAD, "1");

		// The first attempts
		require(item.allowConnect(3, 2, 1000) && !item.allowConnect(4, 2, 1000), "Wrong limit for the first attempts");
		require(item.allowConnect(500, 0, 1000), "First attempts were limited without a limit");

		// Later ones
		item.setLastAttempt(1000);
		require(!item.allowConnect(0, 0, 50000) && item.allowConnect(500, 0, 62000), "Wrong retry time without a limit");
		require(item.allowConnect(1, 2, 62000) && !item.allowConnect(2, 2, 62000), "Wrong limit for later attempts");
	}

	// MaxMind database with the same country for every IPv4 address
	std::string createCountryDatabase(const std::string& aCode) {
		const auto str = [](const std::string& aValue) { return static_cast<char>(0x40 | aValue.size()) + aValue; };
		const auto map = [](int aSize) { return std::string(1, static_cast<char>(0xE0 | aSize)); };
		const auto number = [](int aType, int aValue) {
			// Extended types are stored in a separate byte
			return (aType > 7 ? std::string { 1, static_cast<char>(aType - 7) } : std::string { static_cast<char>((aType << 5) | 1) }) + static_cast<char>(aValue);
		};

		const auto uint16 = 5, uint32 = 6, uint64 = 9;

		// Tree with a single node, both records point to the beginning of the data section (node count + 16)
		const std::string node = { 0, 0, 17, 0, 0, 17 };
		const auto data = map(1) + str("country") + map(1) + str("iso_code") + str(aCode);
		const auto metadata = map(9) +
			str("node_count") + number(uint32, 1) +
			str("record_size") + number(uint16, 24) +
			str("ip_version") + number(uint16, 4) +
			str("database_type") + str("Test") +
			str("languages") + std::string { 1, 4 } + str("en") +
			str("binary_format_major_version") + number(uint16, 2) +
			str("binary_format_minor_version") + number(uint16, 0) +
			str("build_epoch") + number(uint64, 1) +
			str("description") + map(1) + str("en") + str("Test");

		return node + std::string(16, 0) + data + "\xAB\xCD\xEFMaxMind.com" + metadata;
	}

	void writeCountryDatabase(const std::string& aCode) {
		const auto data = createCountryDatabase(aCode);
		const auto file = gzopen((GeoManager::getDbPath() + ".gz").c_str(), "wb");
		require(file && gzwrite(file, data.data(), static_cast<unsigned>(data.size())) == static_cast<int>(data.size()), "Writing the database failed");
		gzclose(file);
	}

	void testCountries() {
		auto& manager = *GeoManager::getInstance();
		const std::string ip = "192.0.2.1";
		require(manager.getCountry(ip).empty(), "Country without a database");

		writeCountryDatabase("FI");
		manager.init();
		require(manager.getCountry(ip) == "FI", "Wrong country: " + manager.getCountry(ip));
		require(manager.getCountry("").empty() && manager.getCountry("invalid").empty(), "Country for an invalid address");

		writeCountryDatabase("SE");
		manager.update();
		require(manager.getCountry(ip) == "SE", "The database wasn't updated");

		// The database can be used while the setting is being changed or a new version is installed
		std::atomic<bool> stop = false;
		std::atomic<int> failures = 0, found = 0;
		currentStep = "changing the country database while it is being used";
		std::vector<std::thread> threads;
		for (auto t = 0; t < 4; t++) {
			threads.emplace_back([&] {
				while (!stop) {
					const auto country = manager.getCountry(ip);
					lookups++;
					if (country == "SE") {
						found++;
					} else if (!country.empty()) {
						failures++;
					}

					// Readers without any pauses would prevent the database from being changed
					std::this_thread::sleep_for(std::chrono::microseconds(5));
				}
			});
		}

		// The changes may need to wait for the readers on slow systems
		const auto end = std::chrono::steady_clock::now() + std::chrono::seconds(10);
		for (auto i = 0; i < 300 && (i == 0 || std::chrono::steady_clock::now() < end); i++) {
			manager.update();
			manager.close();
			manager.init();
			std::this_thread::sleep_for(std::chrono::microseconds(200));
		}

		stop = true;
		currentStep = "stopping the country lookups";
		for (auto& t : threads) {
			t.join();
		}

		require(failures == 0 && found > 0, "Wrong countries when changing the database");

		manager.close();
		require(manager.getCountry(ip).empty(), "Country after closing the database");
	}
}

int main() {
	startWatchdog();

	const auto configPath = std::filesystem::temp_directory_path() / ("airdcpp-settings-test-" + std::to_string(std::random_device{}()));
	std::filesystem::create_directories(configPath);

	// The country database is saved in the local data directory
	setenv("HOME", configPath.c_str(), 1);
	AppUtil::initialize(configPath.string() + "/");

	ResourceManager::newInstance();
	SettingsManager::newInstance();
	TimerManager::newInstance();
	GeoManager::newInstance();
	Localization::init();

	auto ret = 0;
	try {
		require(AppUtil::getPath(AppUtil::PATH_USER_LOCAL).starts_with(configPath.string()), "The test would use the real data directory");

		currentStep = "definitions";
		testDefinitions();
		currentStep = "limits";
		testLimits();
		currentStep = "limits in use";
		testLimitsInUse();
		currentStep = "connection attempts";
		testConnectionAttempts();
		currentStep = "countries";
		testCountries();
		std::cout << "Setting tests passed\n";
	} catch (const std::exception& e) {
		std::cerr << "Test failed: " << e.what() << '\n';
		ret = 1;
	}

	currentStep = "shutdown";
	GeoManager::deleteInstance();
	TimerManager::deleteInstance();
	SettingsManager::deleteInstance();
	ResourceManager::deleteInstance();

	std::filesystem::remove_all(configPath);
	return ret;
}
