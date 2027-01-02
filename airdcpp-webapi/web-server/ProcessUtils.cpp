/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <web-server/ProcessUtils.h>

#ifndef _WIN32

#include <algorithm>
#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstring>
#include <stdexcept>

#include <fcntl.h>
#include <poll.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <unistd.h>


namespace webserver {

namespace {

constexpr size_t MAX_OUTPUT = 4096;

[[noreturn]] void throwError(const std::string& aMessage, int aError) {
	throw std::runtime_error(aMessage + ": " + std::strerror(aError));
}

struct Pipe {
	Pipe() {
		if (::pipe(fds) == -1) {
			throwError("Failed to create a pipe", errno);
		}

		// Other processes may be started at the same time
		for (const auto fd : fds) {
			::fcntl(fd, F_SETFD, FD_CLOEXEC);
		}
	}

	~Pipe() {
		closeRead();
		closeWrite();
	}

	void closeRead() { close(fds[0]); }
	void closeWrite() { close(fds[1]); }

	static void close(int& fd_) {
		if (fd_ != -1) {
			::close(fd_);
			fd_ = -1;
		}
	}

	Pipe(const Pipe&) = delete;
	Pipe& operator=(const Pipe&) = delete;

	int fds[2] = { -1, -1 };
};

int getMaxFd() {
	rlimit limit;
	if (::getrlimit(RLIMIT_NOFILE, &limit) == -1 || limit.rlim_cur == RLIM_INFINITY) {
		return 65536;
	}

	return static_cast<int>(std::min<rlim_t>(limit.rlim_cur, 65536));
}

// The functions below are run in the child process, only async-signal-safe functions may be used

void resetSignals() {
	struct sigaction action;
	std::memset(&action, 0, sizeof(action));
	action.sa_handler = SIG_DFL;
	for (const auto sig : { SIGPIPE, SIGINT, SIGTERM, SIGCHLD, SIGBUS, SIGFPE, SIGSEGV, SIGILL, SIGHUP }) {
		::sigaction(sig, &action, nullptr);
	}

	sigset_t mask;
	sigemptyset(&mask); // Macro on macOS
	::sigprocmask(SIG_SETMASK, &mask, nullptr);
}

// Redirects the standard streams and closes all other files except the error pipe
void initFiles(int aOutputFd, int aErrorFd, int aMaxFd) {
	const auto nullFd = ::open("/dev/null", O_RDWR);
	::dup2(nullFd, STDIN_FILENO);
	::dup2(aOutputFd == -1 ? nullFd : aOutputFd, STDOUT_FILENO);
	::dup2(aOutputFd == -1 ? nullFd : aOutputFd, STDERR_FILENO);

	for (auto fd = STDERR_FILENO + 1; fd < aMaxFd; fd++) {
		if (fd != aErrorFd) {
			::close(fd);
		}
	}
}

[[noreturn]] void failChild(int aErrorFd) {
	const auto error = errno;
	[[maybe_unused]] const auto written = ::write(aErrorFd, &error, sizeof(error));
	::_exit(127);
}

// The pipe is closed automatically when the program is started, returns 0 in that case
int readStartError(const Pipe& aPipe) {
	int error = 0;
	ssize_t ret;
	do {
		ret = ::read(aPipe.fds[0], &error, sizeof(error));
	} while (ret == -1 && errno == EINTR);

	return ret == sizeof(error) ? error : 0;
}

int waitProcess(pid_t aPid) {
	int status = 0;
	while (::waitpid(aPid, &status, 0) == -1 && errno == EINTR) {}
	return WIFEXITED(status) ? WEXITSTATUS(status) : -1;
}

}

ProcessUtils::Result ProcessUtils::run(const std::vector<std::string>& aCommand, int aTimeoutSeconds) {
	std::vector<char*> argv;
	for (const auto& arg : aCommand) {
		argv.push_back(const_cast<char*>(arg.c_str()));
	}

	argv.push_back(nullptr);

	Pipe output, error;
	const auto maxFd = getMaxFd();

	const auto pid = ::fork();
	if (pid == -1) {
		throwError("Failed to start " + aCommand.front(), errno);
	}

	if (pid == 0) {
		resetSignals();
		initFiles(output.fds[1], error.fds[1], maxFd);
		::execvp(argv[0], argv.data());
		failChild(error.fds[1]);
	}

	output.closeWrite();
	error.closeWrite();

	if (const auto startError = readStartError(error); startError != 0) {
		waitProcess(pid);
		throwError("Failed to start " + aCommand.front(), startError);
	}

	Result ret;

	// The output is closed when the program exits
	const auto end = std::chrono::steady_clock::now() + std::chrono::seconds(aTimeoutSeconds);
	for (;;) {
		const auto timeLeft = std::chrono::duration_cast<std::chrono::milliseconds>(end - std::chrono::steady_clock::now()).count();
		pollfd pfd = { output.fds[0], POLLIN, 0 };
		const auto pollResult = timeLeft > 0 ? ::poll(&pfd, 1, static_cast<int>(timeLeft)) : 0;
		if (pollResult == -1 && errno == EINTR) {
			continue;
		}

		if (pollResult <= 0) {
			::kill(pid, SIGKILL);
			waitProcess(pid);
			throw std::runtime_error(aCommand.front() + " didn't respond");
		}

		char buffer[512];
		const auto count = ::read(output.fds[0], buffer, sizeof(buffer));
		if (count == -1 && errno == EINTR) {
			continue;
		}

		if (count <= 0) {
			break;
		}

		if (ret.output.size() < MAX_OUTPUT) {
			ret.output.append(buffer, static_cast<size_t>(count));
		}
	}

	ret.exitCode = waitProcess(pid);
	return ret;
}

void ProcessUtils::startDetached(const std::string& aPath, const std::string& aWorkingDirectory) {
	char* const argv[] = { const_cast<char*>(aPath.c_str()), nullptr };

	Pipe error;
	const auto maxFd = getMaxFd();

	const auto pid = ::fork();
	if (pid == -1) {
		throwError("Failed to start " + aPath, errno);
	}

	if (pid == 0) {
		// Start another process so that this application doesn't need to wait for the program to exit
		::setsid();
		const auto childPid = ::fork();
		if (childPid == -1) {
			failChild(error.fds[1]);
		}

		if (childPid > 0) {
			::_exit(0);
		}

		resetSignals();
		initFiles(-1, error.fds[1], maxFd);
		if (::chdir(aWorkingDirectory.c_str()) == -1) {
			failChild(error.fds[1]);
		}

		::execv(argv[0], argv);
		failChild(error.fds[1]);
	}

	error.closeWrite();
	waitProcess(pid);
	if (const auto startError = readStartError(error); startError != 0) {
		throwError("Failed to start " + aPath, startError);
	}
}

}

#endif
