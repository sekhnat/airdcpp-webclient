/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <web-server/FinishActionManager.h>

#ifndef _WIN32

#include <web-server/ProcessUtils.h>
#include <web-server/Timer.h>
#include <web-server/WebServerManager.h>

#include <airdcpp/core/timer/TimerManager.h>
#include <airdcpp/queue/Bundle.h>
#include <airdcpp/queue/QueueManager.h>
#include <airdcpp/transfer/download/DownloadManager.h>
#include <airdcpp/util/AppUtil.h>

#include <sys/stat.h>
#include <unistd.h>

#define COMMAND_FILE_NAME "downloads-finished"


namespace webserver {

constexpr auto SYSTEM_COMMAND_TIMEOUT = 10;

FinishActionManager::FinishActionManager(WebServerManager* aServer) : wsm(aServer) {
	wsm->addListener(this);
}

FinishActionManager::~FinishActionManager() {
	wsm->removeListener(this);
}

void FinishActionManager::on(WebServerManagerListener::Started) noexcept {
	timer = wsm->addTimer([this] { onSecond(); }, 1000);
	timer->start(false);
}

void FinishActionManager::on(WebServerManagerListener::Stopping) noexcept {
	if (timer) {
		timer->stop(true);
		timer.reset();
	}
}

string FinishActionManager::getCommandPath() noexcept {
	return AppUtil::getPath(AppUtil::PATH_USER_CONFIG) + COMMAND_FILE_NAME;
}

optional<string> FinishActionManager::validateCommandFile(const string& aPath) noexcept {
	struct stat info;
	if (::lstat(aPath.c_str(), &info) != 0) {
		return "The file doesn't exist";
	}

	if (!S_ISREG(info.st_mode)) {
		return "It's not a regular file";
	}

	if (info.st_uid != ::geteuid()) {
		return "The file belongs to another user";
	}

	if (info.st_mode & (S_IWGRP | S_IWOTH)) {
		return "The file can be changed by other users";
	}

	if (!(info.st_mode & S_IXUSR)) {
		return "The file isn't executable";
	}

	return nullopt;
}

optional<string> FinishActionManager::getUnavailableReason(FinishAction aAction) noexcept {
	switch (aAction) {
		case FinishAction::NONE:
		case FinishAction::SHUTDOWN: return nullopt;
		case FinishAction::COMMAND: return validateCommandFile(getCommandPath());
		case FinishAction::POWEROFF: {
			// Ask before using it, the user can't enter a password in here
			try {
				const auto result = ProcessUtils::run({
					"busctl", "call", "org.freedesktop.login1", "/org/freedesktop/login1", "org.freedesktop.login1.Manager", "CanPowerOff"
				}, SYSTEM_COMMAND_TIMEOUT);

				if (result.exitCode != 0) {
					return "The system can't be powered off with systemd";
				}

				if (result.output.find("\"yes\"") == string::npos) {
					return "The application isn't allowed to power off the system";
				}

				return nullopt;
			} catch (const std::exception&) {
				return "The system can't be powered off with systemd";
			}
		}
	}

	dcassert(0);
	return nullopt;
}

FinishActionManager::State FinishActionManager::getState() const noexcept {
	State ret;

	RLock l(cs);
	ret.action = action;
	ret.delayMinutes = delayMinutes;
	if (finishTimer) {
		const auto timeLeft = finishTimer->getTimeLeft(GET_TICK());
		if (timeLeft) {
			ret.secondsLeft = static_cast<int>((*timeLeft + 999) / 1000);
		}
	}

	return ret;
}

void FinishActionManager::setAction(FinishAction aAction, int aDelayMinutes) {
	if (const auto reason = getUnavailableReason(aAction); reason) {
		throw std::runtime_error(*reason);
	}

	const auto busy = isBusy();

	{
		WLock l(cs);
		action = aAction;
		if (aAction == FinishAction::NONE) {
			delayMinutes = 0;
			finishTimer.reset();
		} else {
			delayMinutes = aDelayMinutes;
			finishTimer.emplace(static_cast<uint64_t>(aDelayMinutes) * 60 * 1000, GET_TICK());
			if (busy) {
				// Nothing is run before the next second even without a delay
				finishTimer->update(true, GET_TICK());
			}
		}
	}

	fire(FinishActionManagerListener::ActionUpdated());
}

bool FinishActionManager::isBusy() noexcept {
	if (DownloadManager::getInstance()->getTotalDownloadConnectionCount() > 0) {
		return true;
	}

	auto qm = QueueManager::getInstance();
	RLock l(qm->getCS());
	return ranges::any_of(qm->getBundlesUnsafe() | views::values, [](const BundlePtr& aBundle) {
		const auto status = aBundle->getStatus();
		return status == Bundle::STATUS_RECHECK || status == Bundle::STATUS_DOWNLOADED || status == Bundle::STATUS_VALIDATION_RUNNING;
	});
}

void FinishActionManager::onSecond() noexcept {
	{
		RLock l(cs);
		if (!finishTimer) {
			return;
		}
	}

	// Don't lock the queue while having a lock in here
	const auto busy = isBusy();
	const auto tick = GET_TICK();

	auto finishedAction = FinishAction::NONE;
	auto changed = false;

	{
		WLock l(cs);
		if (!finishTimer) {
			// Cancelled
			return;
		}

		const auto wasIdle = finishTimer->getTimeLeft(tick).has_value();
		if (finishTimer->update(busy, tick)) {
			// Run only once
			finishedAction = action;
			action = FinishAction::NONE;
			delayMinutes = 0;
			finishTimer.reset();
			changed = true;
		} else {
			changed = wasIdle == busy;
		}
	}

	if (changed) {
		fire(FinishActionManagerListener::ActionUpdated());
	}

	if (finishedAction != FinishAction::NONE) {
		run(finishedAction);
	}
}

void FinishActionManager::run(FinishAction aAction) noexcept {
	try {
		// The command file or permissions may have been changed
		if (const auto reason = getUnavailableReason(aAction); reason) {
			throw std::runtime_error(*reason);
		}

		switch (aAction) {
			case FinishAction::SHUTDOWN: {
				wsm->log("The downloads have finished, closing the application", LogMessage::SEV_INFO);
				wsm->getShutdownF()();
				break;
			}
			case FinishAction::POWEROFF: {
				wsm->log("The downloads have finished, powering off the system", LogMessage::SEV_INFO);
				const auto result = ProcessUtils::run({ "systemctl", "poweroff" }, SYSTEM_COMMAND_TIMEOUT);
				if (result.exitCode != 0) {
					throw std::runtime_error(result.output.empty() ? "systemctl failed" : result.output);
				}
				break;
			}
			case FinishAction::COMMAND: {
				ProcessUtils::startDetached(getCommandPath(), AppUtil::getPath(AppUtil::PATH_USER_CONFIG));
				wsm->log("The downloads have finished, started the command " + getCommandPath(), LogMessage::SEV_INFO);
				break;
			}
			case FinishAction::NONE: break;
		}
	} catch (const std::exception& e) {
		wsm->log("The action for finished downloads failed: " + string(e.what()), LogMessage::SEV_ERROR);
	}
}

}

#endif
