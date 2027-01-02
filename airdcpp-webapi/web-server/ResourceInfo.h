/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#ifndef DCPLUSPLUS_WEBSERVER_RESOURCE_INFO_H
#define DCPLUSPLUS_WEBSERVER_RESOURCE_INFO_H

#ifndef _WIN32

#include <cstdint>
#include <istream>
#include <optional>
#include <string>
#include <vector>


namespace webserver {

// Information about the computer and the resources used by this application
// The values are empty if they aren't available on the current system
class ResourceInfo {
public:
	struct Memory {
		std::optional<int64_t> total;

		// Memory that can be used without swapping
		std::optional<int64_t> available;
	};

	struct ProcessMemory {
		std::optional<int64_t> current;
		std::optional<int64_t> peak;
	};

	static std::optional<std::string> getCpuName() noexcept;
	static std::optional<int64_t> getSystemUptimeSeconds() noexcept;
	static Memory getMemory() noexcept;

	static ProcessMemory getProcessMemory() noexcept;
	static std::optional<int64_t> getProcessCpuSeconds() noexcept;

	struct Volume {
		std::string path;
		int64_t freeSpace;
		int64_t totalSpace;
	};

	// Mounted disks in the order of their path. This may take a long time if a network disk doesn't respond.
	static std::vector<Volume> getVolumes() noexcept;

	struct Mount {
		std::string source;
		std::string path;
		std::string type;
	};

	// Read mounts in the format of /proc/mounts
	static std::vector<Mount> parseMounts(std::istream& aStream);

	// Remove virtual file systems and additional mounts of the same disk (the shortest path is used)
	static std::vector<Mount> filterMounts(const std::vector<Mount>& aMounts);

	// Find a value from files such as /proc/meminfo
	static std::optional<std::string> parseField(std::istream& aStream, const std::string& aName);
private:
	static std::vector<Mount> getMounts();
	static std::string getDiskId(const Mount& aMount);
};

}

#endif

#endif
