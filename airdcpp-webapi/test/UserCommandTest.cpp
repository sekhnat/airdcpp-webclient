/*
* Copyright (C) 2026 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include <airdcpp/stdinc.h>
#include <airdcpp/forward.h>

#include <airdcpp/core/timer/TimerManager.h>
#include <airdcpp/favorites/FavoriteManager.h>
#include <airdcpp/hash/HashManager.h>
#include <airdcpp/hub/ClientManager.h>
#include <airdcpp/hub/user_command/UserCommandManager.h>
#include <airdcpp/settings/SettingsManager.h>
#include <airdcpp/share/ShareManager.h>

#include <iostream>
#include <set>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

namespace {

	using namespace dcpp;

	constexpr auto HUB = "adcs://hub.example:1511";

	class TestFailure final : public std::runtime_error {
	public:
		using std::runtime_error::runtime_error;
	};

	void require(bool aCondition, const std::string& aMessage) {
		if (!aCondition) {
			throw TestFailure(aMessage);
		}
	}

	UserCommandManager& manager() {
		return *UserCommandManager::getInstance();
	}

	int add(const std::string& aName, bool aSaved) {
		return manager().addUserCommand(
			UserCommand::TYPE_RAW, UserCommand::CONTEXT_HUB, aSaved ? 0 : UserCommand::FLAG_NOSAVE, aName, "command", "", HUB
		).getId();
	}

	std::string names() {
		std::string ret;
		for (const auto& uc : manager().getUserCommands()) {
			ret += uc.getName();
		}

		return ret;
	}

	void clear() {
		for (const auto& uc : manager().getUserCommands()) {
			manager().removeUserCommand(uc.getId());
		}
	}

	void testMove() {
		clear();

		// Lowercase ones are sent by the hub
		const auto hubFirst = add("x", false);
		const auto a = add("A", true);
		add("y", false);
		const auto b = add("B", true);
		const auto c = add("C", true);
		add("z", false);

		require(!manager().moveUserCommand(a, -1), "The first saved command was moved up");
		require(!manager().moveUserCommand(c, 1), "The last saved command was moved down");
		require(!manager().moveUserCommand(hubFirst, 1), "A hub command was moved");
		require(!manager().moveUserCommand(-1, 1), "A missing command was moved");
		require(names() == "xAyBCz", "The order was changed by failed moves: " + names());

		require(manager().moveUserCommand(b, -1), "Moving up failed");
		require(names() == "xByACz", "Wrong order after moving up: " + names());

		require(manager().moveUserCommand(a, 1), "Moving down failed");
		require(names() == "xByCAz", "Wrong order after moving down: " + names());
	}

	void testHubRemove() {
		clear();

		add("Same", true);
		manager().removeHubUserCommand("Same", HUB);
		require(names() == "Same", "The hub was able to remove a saved command");

		add("Same", false);
		manager().removeHubUserCommand("Same", "adcs://other.example:1511");
		require(names() == "SameSame", "A command of another hub was removed");

		manager().removeHubUserCommand("Same", HUB);
		require(names() == "Same", "The hub command wasn't removed");
		require(!manager().getUserCommands().front().isSet(UserCommand::FLAG_NOSAVE), "Wrong command was removed");
	}

	// Each hub sends the commands from its own thread
	void testConcurrentAdd() {
		clear();

		constexpr auto threadCount = 8;
		constexpr auto commandCount = 200;

		std::vector<std::thread> threads;
		for (auto t = 0; t < threadCount; t++) {
			threads.emplace_back([t] {
				for (auto i = 0; i < commandCount; i++) {
					manager().addUserCommand(
						UserCommand::TYPE_RAW, UserCommand::CONTEXT_HUB, UserCommand::FLAG_NOSAVE,
						"command" + std::to_string(i), "command", "", "adc://hub" + std::to_string(t)
					);
				}
			});
		}

		for (auto& t : threads) {
			t.join();
		}

		std::set<int> ids;
		for (const auto& uc : manager().getUserCommands()) {
			ids.insert(uc.getId());
		}

		require(ids.size() == threadCount * commandCount, "Duplicate command IDs, only " + std::to_string(ids.size()) + " unique ones");
	}
}

int main() {
	SettingsManager::newInstance();
	TimerManager::newInstance();
	HashManager::newInstance();
	ShareManager::newInstance();
	ClientManager::newInstance();
	FavoriteManager::newInstance();
	UserCommandManager::newInstance();

	auto ret = 0;
	try {
		testMove();
		testHubRemove();
		testConcurrentAdd();
		std::cout << "User command tests passed\n";
	} catch (const std::exception& e) {
		std::cerr << "Test failed: " << e.what() << '\n';
		ret = 1;
	}

	UserCommandManager::deleteInstance();
	FavoriteManager::deleteInstance();
	ClientManager::deleteInstance();
	ShareManager::deleteInstance();
	HashManager::deleteInstance();
	TimerManager::deleteInstance();
	SettingsManager::deleteInstance();
	return ret;
}
