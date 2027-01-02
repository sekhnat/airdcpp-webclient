/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#ifndef DCPLUSPLUS_WEBSERVER_PROCESS_UTILS_H
#define DCPLUSPLUS_WEBSERVER_PROCESS_UTILS_H

#ifndef _WIN32

#include <string>
#include <vector>


namespace webserver {

// Programs are started without a shell, with default signal handling and without the open files of the application
class ProcessUtils {
public:
	struct Result {
		int exitCode;

		// Standard output and errors, limited to a few kilobytes
		std::string output;
	};

	// Run a program and wait for it to finish, it's searched from PATH
	// Throws std::runtime_error if it can't be started or if it doesn't finish in time
	static Result run(const std::vector<std::string>& aCommand, int aTimeoutSeconds);

	// Start a program and leave it running, even if this application is closed
	// Throws std::runtime_error if it can't be started
	static void startDetached(const std::string& aPath, const std::string& aWorkingDirectory);
};

}

#endif

#endif
