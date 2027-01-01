/*
* Copyright (C) 2026 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include <airdcpp/stdinc.h>
#include <airdcpp/forward.h>
#include <airdcpp/core/queue/DispatcherQueue.h>

#include <atomic>
#include <chrono>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>
#include <thread>

namespace {

	using namespace std::chrono_literals;

	class TestFailure final : public std::runtime_error {
	public:
		using std::runtime_error::runtime_error;
	};

	void require(bool aCondition, const std::string& aMessage) {
		if (!aCondition) {
			throw TestFailure(aMessage);
		}
	}

	template<typename PredicateT>
	bool waitFor(PredicateT&& aPredicate) {
		const auto deadline = std::chrono::steady_clock::now() + 5s;
		while (!aPredicate()) {
			if (std::chrono::steady_clock::now() > deadline) {
				return false;
			}

			std::this_thread::sleep_for(1ms);
		}

		return true;
	}

	std::atomic<int> alive = 0;

	// Owns the queue that runs its tasks, similar to DirectoryListing
	struct Owner {
		Owner() : tasks(true) { alive++; }
		~Owner() { alive--; }

		dcpp::DispatcherQueue tasks;
	};

	// The stop callback holds the last reference, the owner gets deleted by its own thread
	void testReleasedByQueueThread() {
		std::atomic<int> completed = 0;
		constexpr auto rounds = 500;
		for (auto i = 0; i < rounds; i++) {
			auto owner = std::make_shared<Owner>();
			auto& tasks = owner->tasks;
			tasks.addTask([] {});
			tasks.stop([owner = std::move(owner), &completed] { completed++; });
		}

		require(waitFor([&] { return completed == rounds; }), "stop callbacks were not run");
		require(waitFor([] { return alive == 0; }), std::to_string(alive) + " owners were not freed after stopping");
	}

	// The caller races with the queue thread for the last reference
	void testReleasedByAnyThread() {
		for (auto i = 0; i < 2000; i++) {
			std::atomic<bool> completed = false;

			auto owner = std::make_shared<Owner>();
			owner->tasks.stop([owner, &completed] { completed = true; });
			while (!completed) {
				std::this_thread::yield();
			}

			owner.reset();
		}

		require(waitFor([] { return alive == 0; }), std::to_string(alive) + " owners were not freed by racing threads");
	}

	// Deleting a running queue waits for the current task and frees the remaining ones
	void testDeletedWithoutStopping() {
		for (auto i = 0; i < 200; i++) {
			auto token = std::make_shared<int>(0);
			std::atomic<bool> started = false;
			std::atomic<bool> finished = false;

			{
				dcpp::DispatcherQueue tasks(true);
				tasks.addTask([&] {
					started = true;
					std::this_thread::sleep_for(100us);
					finished = true;
				});

				for (auto j = 0; j < 10; j++) {
					tasks.addTask([token] { });
				}

				while (!started) {
					std::this_thread::yield();
				}
			}

			require(finished, "the queue was deleted while running a task");
			require(token.use_count() == 1, "waiting tasks were not freed");
		}
	}

	void testNeverStarted() {
		auto token = std::make_shared<int>(0);

		{
			dcpp::DispatcherQueue tasks(false);
			tasks.addTask([token] { });
		}

		require(token.use_count() == 1, "tasks of a queue that was never started were not freed");
	}
}

int main() {
	try {
		testReleasedByQueueThread();
		testReleasedByAnyThread();
		testDeletedWithoutStopping();
		testNeverStarted();
		std::cout << "Dispatcher queue tests passed\n";
	} catch (const std::exception& e) {
		std::cerr << e.what() << '\n';
		return 1;
	}
}
