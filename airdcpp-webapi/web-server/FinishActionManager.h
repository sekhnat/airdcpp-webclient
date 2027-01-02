/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#ifndef DCPLUSPLUS_WEBSERVER_FINISH_ACTION_MANAGER_H
#define DCPLUSPLUS_WEBSERVER_FINISH_ACTION_MANAGER_H

#ifndef _WIN32

#include "forward.h"

#include <web-server/WebServerManagerListener.h>

#include <airdcpp/core/Speaker.h>
#include <airdcpp/core/thread/CriticalSection.h>

#include <optional>


namespace webserver {

enum class FinishAction {
	NONE,
	// Stop the application
	SHUTDOWN,
	// Power off the computer
	POWEROFF,
	// Run the command file of the configuration directory
	COMMAND,
};

// Finds out when nothing has been downloaded for the given time
class FinishActionTimer {
public:
	FinishActionTimer(uint64_t aDelayMs, uint64_t aTick) noexcept : delay(aDelayMs), idleSince(aTick) {}

	// Returns true if the time has elapsed
	bool update(bool aBusy, uint64_t aTick) noexcept {
		if (aBusy) {
			idleSince.reset();
			return false;
		}

		if (!idleSince) {
			idleSince = aTick;
		}

		return aTick >= *idleSince + delay;
	}

	// Not available while something is being downloaded
	optional<uint64_t> getTimeLeft(uint64_t aTick) const noexcept {
		if (!idleSince) {
			return nullopt;
		}

		const auto end = *idleSince + delay;
		return end > aTick ? end - aTick : 0;
	}
private:
	uint64_t delay;
	optional<uint64_t> idleSince;
};

class FinishActionManagerListener {
public:
	virtual ~FinishActionManagerListener() = default;
	template<int I>	struct X { enum { TYPE = I }; };

	// The action or the remaining time was changed (not fired every second)
	typedef X<0> ActionUpdated;
	virtual void on(ActionUpdated) noexcept { }
};

// Runs the chosen action once when the downloads have finished
class FinishActionManager : public Speaker<FinishActionManagerListener>, private WebServerManagerListener {
public:
	static constexpr int MAX_DELAY_MINUTES = 24 * 60;

	explicit FinishActionManager(WebServerManager* aServer);
	~FinishActionManager() override;

	struct State {
		FinishAction action = FinishAction::NONE;
		int delayMinutes = 0;

		// Not available while something is being downloaded
		optional<int> secondsLeft;
	};

	State getState() const noexcept;

	// Throws std::runtime_error if the action isn't available
	void setAction(FinishAction aAction, int aDelayMinutes);

	// Returns the reason if the action can't be used
	// May start other programs
	static optional<string> getUnavailableReason(FinishAction aAction) noexcept;

	// The command can't be changed through the API
	// It must be an executable file, so that it can't be created by writing logs or downloads in the directory
	static string getCommandPath() noexcept;
	static optional<string> validateCommandFile(const string& aPath) noexcept;
private:
	void onSecond() noexcept;
	void run(FinishAction aAction) noexcept;
	static bool isBusy() noexcept;

	void on(WebServerManagerListener::Started) noexcept override;
	void on(WebServerManagerListener::Stopping) noexcept override;

	WebServerManager* wsm;
	TimerPtr timer;

	mutable SharedMutex cs;
	FinishAction action = FinishAction::NONE;
	int delayMinutes = 0;
	optional<FinishActionTimer> finishTimer;
};

}

#endif

#endif
