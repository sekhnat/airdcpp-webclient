/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <web-server/ResourceInfo.h>

#ifndef _WIN32

#include <algorithm>
#include <cctype>
#include <ctime>
#include <fstream>
#include <map>
#include <set>
#include <sstream>

#include <sys/resource.h>
#include <sys/stat.h>
#include <sys/statvfs.h>

#ifdef __APPLE__
#include <sys/mount.h>
#include <sys/param.h>
#include <sys/sysctl.h>
#include <unistd.h>
#endif


namespace webserver {

namespace {

// These don't store files on a disk
const std::set<std::string> virtualFileSystems = {
	"autofs", "binfmt_misc", "bpf", "cgroup", "cgroup2", "configfs", "debugfs", "devfs", "devpts", "devtmpfs", "efivarfs",
	"fuse.gvfsd-fuse", "fuse.portal", "fusectl", "hugetlbfs", "mqueue", "nsfs", "proc", "pstore", "ramfs", "rpc_pipefs",
	"securityfs", "selinuxfs", "squashfs", "sysfs", "tmpfs", "tracefs",
};

// Spaces and certain other characters are escaped as octal numbers
std::string unescapeMount(const std::string& aText) {
	const auto isOctal = [](char c) { return c >= '0' && c <= '7'; };

	std::string ret;
	for (size_t i = 0; i < aText.length(); i++) {
		if (aText[i] == '\\' && i + 3 < aText.length() && isOctal(aText[i + 1]) && isOctal(aText[i + 2]) && isOctal(aText[i + 3])) {
			ret += static_cast<char>((aText[i + 1] - '0') * 64 + (aText[i + 2] - '0') * 8 + (aText[i + 3] - '0'));
			i += 3;
		} else {
			ret += aText[i];
		}
	}

	return ret;
}

std::string trim(const std::string& aText) {
	const auto start = aText.find_first_not_of(" \t");
	return start == std::string::npos ? std::string() : aText.substr(start, aText.find_last_not_of(" \t\r") - start + 1);
}

#ifndef __APPLE__
// Values are in format "1234 kB"
std::optional<int64_t> readSizeField(const char* aFile, const std::string& aName) noexcept {
	try {
		std::ifstream stream(aFile);
		const auto value = ResourceInfo::parseField(stream, aName);
		return value ? std::optional<int64_t>(std::stoll(*value) * 1024) : std::nullopt;
	} catch (const std::exception&) {
		return std::nullopt;
	}
}
#endif

}

std::optional<std::string> ResourceInfo::parseField(std::istream& aStream, const std::string& aName) {
	std::string line;
	while (std::getline(aStream, line)) {
		const auto separator = line.find(':');
		if (separator != std::string::npos && trim(line.substr(0, separator)) == aName) {
			const auto value = trim(line.substr(separator + 1));
			if (!value.empty()) {
				return value;
			}
		}
	}

	return std::nullopt;
}

std::vector<ResourceInfo::Mount> ResourceInfo::parseMounts(std::istream& aStream) {
	std::vector<Mount> ret;

	std::string line;
	while (std::getline(aStream, line)) {
		std::istringstream fields(line);
		Mount mount;
		if (fields >> mount.source >> mount.path >> mount.type) {
			mount.source = unescapeMount(mount.source);
			mount.path = unescapeMount(mount.path);
			ret.push_back(mount);
		}
	}

	return ret;
}

std::string ResourceInfo::getDiskId(const Mount& aMount) {
	const auto& source = aMount.source;
	if (aMount.type == "zfs") {
		// All file systems of a pool share the space
		return aMount.type + ":" + source.substr(0, source.find('/'));
	}

	if (aMount.type == "apfs") {
		// Same for the volumes of a disk, such as /dev/disk3s1
		const std::string prefix = "/dev/disk";
		if (source.starts_with(prefix)) {
			return source.substr(0, source.find('s', prefix.length()));
		}
	}

	// Other sources, such as "overlay", don't identify the disk
	return source.find_first_of("/:") != std::string::npos ? source : aMount.path;
}

std::vector<ResourceInfo::Mount> ResourceInfo::filterMounts(const std::vector<Mount>& aMounts) {
	std::map<std::string, Mount> disks;
	for (const auto& mount : aMounts) {
		if (virtualFileSystems.contains(mount.type)) {
			continue;
		}

		const auto [disk, added] = disks.try_emplace(getDiskId(mount), mount);
		if (!added && mount.path.length() < disk->second.path.length()) {
			disk->second = mount;
		}
	}

	std::vector<Mount> ret;
	for (const auto& [id, mount] : disks) {
		ret.push_back(mount);
	}

	std::ranges::sort(ret, {}, &Mount::path);
	return ret;
}

std::vector<ResourceInfo::Volume> ResourceInfo::getVolumes() noexcept {
	std::vector<Volume> ret;
	try {
		auto mounts = getMounts();

		// Containers have mounts for single files
		std::erase_if(mounts, [](const Mount& aMount) {
			struct stat info{};
			return virtualFileSystems.contains(aMount.type) || stat(aMount.path.c_str(), &info) != 0 || !S_ISDIR(info.st_mode);
		});

		for (const auto& mount : filterMounts(mounts)) {
			struct statvfs info{};
			if (statvfs(mount.path.c_str(), &info) != 0 || info.f_blocks == 0) {
				continue;
			}

			// Disk images and optical discs
			const auto isImage = (info.f_flag & ST_RDONLY) && info.f_bavail == 0;
			if (!isImage) {
				const auto blockSize = static_cast<int64_t>(info.f_frsize);
				ret.push_back({ mount.path, static_cast<int64_t>(info.f_bavail) * blockSize, static_cast<int64_t>(info.f_blocks) * blockSize });
			}
		}
	} catch (const std::exception&) {
		// Return what was found
	}

	return ret;
}

std::optional<int64_t> ResourceInfo::getProcessCpuSeconds() noexcept {
	struct rusage usage{};
	if (getrusage(RUSAGE_SELF, &usage) != 0) {
		return std::nullopt;
	}

	return static_cast<int64_t>(usage.ru_utime.tv_sec) + usage.ru_stime.tv_sec + (usage.ru_utime.tv_usec + usage.ru_stime.tv_usec) / 1000000;
}

#ifdef __APPLE__

namespace {

template<typename T>
std::optional<T> readSystemValue(const char* aName) noexcept {
	T value{};
	size_t size = sizeof(value);
	return sysctlbyname(aName, &value, &size, nullptr, 0) == 0 ? std::optional<T>(value) : std::nullopt;
}

}

std::vector<ResourceInfo::Mount> ResourceInfo::getMounts() {
	std::vector<Mount> ret;

	const auto count = getfsstat(nullptr, 0, MNT_NOWAIT);
	if (count <= 0) {
		return ret;
	}

	std::vector<struct statfs> mounts(count);
	const auto received = getfsstat(mounts.data(), static_cast<int>(mounts.size() * sizeof(struct statfs)), MNT_NOWAIT);
	for (auto i = 0; i < std::min(count, received); i++) {
		ret.push_back({ mounts[i].f_mntfromname, mounts[i].f_mntonname, mounts[i].f_fstypename });
	}

	return ret;
}

std::optional<std::string> ResourceInfo::getCpuName() noexcept {
	char name[256] = {};
	size_t size = sizeof(name) - 1;
	return sysctlbyname("machdep.cpu.brand_string", name, &size, nullptr, 0) == 0 ? std::optional<std::string>(name) : std::nullopt;
}

std::optional<int64_t> ResourceInfo::getSystemUptimeSeconds() noexcept {
	const auto started = readSystemValue<struct timeval>("kern.boottime");
	return started ? std::optional<int64_t>(time(nullptr) - started->tv_sec) : std::nullopt;
}

ResourceInfo::Memory ResourceInfo::getMemory() noexcept {
	Memory ret;
	ret.total = readSystemValue<int64_t>("hw.memsize");

	const auto freePages = readSystemValue<int32_t>("vm.page_free_count");
	if (freePages) {
		ret.available = static_cast<int64_t>(*freePages) * sysconf(_SC_PAGESIZE);
	}

	return ret;
}

ResourceInfo::ProcessMemory ResourceInfo::getProcessMemory() noexcept {
	ProcessMemory ret;

	struct rusage usage{};
	if (getrusage(RUSAGE_SELF, &usage) == 0) {
		ret.peak = usage.ru_maxrss;
	}

	return ret;
}

#else

std::vector<ResourceInfo::Mount> ResourceInfo::getMounts() {
	std::ifstream stream("/proc/mounts");
	return parseMounts(stream);
}

std::optional<std::string> ResourceInfo::getCpuName() noexcept {
	try {
		// Depends on the architecture
		for (const auto& name : { "model name", "Model", "Hardware", "cpu" }) {
			std::ifstream stream("/proc/cpuinfo");
			if (const auto value = parseField(stream, name); value) {
				return value;
			}
		}
	} catch (const std::exception&) {
		// Not available
	}

	return std::nullopt;
}

std::optional<int64_t> ResourceInfo::getSystemUptimeSeconds() noexcept {
	try {
		std::ifstream stream("/proc/uptime");
		double seconds = 0;
		if (stream >> seconds) {
			return static_cast<int64_t>(seconds);
		}
	} catch (const std::exception&) {
		// Not available
	}

	return std::nullopt;
}

ResourceInfo::Memory ResourceInfo::getMemory() noexcept {
	return { readSizeField("/proc/meminfo", "MemTotal"), readSizeField("/proc/meminfo", "MemAvailable") };
}

ResourceInfo::ProcessMemory ResourceInfo::getProcessMemory() noexcept {
	return { readSizeField("/proc/self/status", "VmRSS"), readSizeField("/proc/self/status", "VmHWM") };
}

#endif

}

#endif
