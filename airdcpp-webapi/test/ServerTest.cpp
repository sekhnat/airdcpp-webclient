/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <web-server/FinishActionManager.h>
#include <web-server/LogFileReader.h>
#include <web-server/ProcessUtils.h>
#include <web-server/ResourceInfo.h>

#include <airdcpp/util/text/Text.h>

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <functional>
#include <iostream>
#include <random>
#include <sstream>
#include <stdexcept>
#include <string>

#include <sys/stat.h>
#include <unistd.h>

namespace {

	using namespace webserver;
	namespace fs = std::filesystem;

	class TestFailure final : public std::runtime_error {
	public:
		using std::runtime_error::runtime_error;
	};

	void require(bool aCondition, const std::string& aMessage) {
		if (!aCondition) {
			throw TestFailure(aMessage);
		}
	}

	bool throws(const std::function<void()>& aFunction) {
		try {
			aFunction();
			return false;
		} catch (const std::exception&) {
			return true;
		}
	}

	void writeFile(const fs::path& aPath, const std::string& aContent) {
		fs::create_directories(aPath.parent_path());
		std::ofstream(aPath, std::ios::binary) << aContent;
	}

	void testLogAccess(const fs::path& aRoot) {
		const auto logs = aRoot / "Logs";
		writeFile(logs / "hub.log", "hub\n");
		writeFile(logs / "PM" / "January" / "user.LOG", "pm\n");
		writeFile(logs / "notes.txt", "notes\n");
		writeFile(logs / "settings.xml", "no log\n");
		writeFile(aRoot / "secret.log", "secret\n");
		writeFile(aRoot / "Logs2" / "secret.log", "secret\n");
		fs::create_directories(logs / "directory.log");
		fs::create_symlink(aRoot / "secret.log", logs / "outside.log");
		fs::create_directory_symlink(aRoot / "Logs2", logs / "linked");
		fs::create_symlink(logs / "hub.log", logs / "inside.log");
		fs::create_symlink(logs / "settings.xml", logs / "renamed.log");

		const LogFileReader reader(logs.string() + "/");

		std::string files;
		auto list = reader.getFiles();
		std::ranges::sort(list, {}, &LogFileReader::FileInfo::path);
		for (const auto& file : list) {
			files += file.path + ":" + std::to_string(file.size) + ",";
			require(file.modified > 1700000000, "Wrong modification date");
		}

		require(files == "PM/January/user.LOG:3,hub.log:4,inside.log:4,notes.txt:6,", "Wrong files: " + files);
		require(reader.read("hub.log").text == "hub\n" && reader.read("PM/January/user.LOG").text == "pm\n" && reader.read("./PM/./January/user.LOG").text == "pm\n" && reader.read("inside.log").text == "hub\n", "Wrong content");

		const std::string invalidPaths[] = {
			"", ".", "/", "missing.log", "settings.xml", "directory.log", "PM", "PM/",
			"../secret.log", "PM/../../secret.log", "PM/../hub.log", "../Logs2/secret.log", "../Logs/hub.log",
			(aRoot / "secret.log").string(), (logs / "hub.log").string(), "//" + (logs / "hub.log").string(),
			"outside.log", "linked/secret.log", "renamed.log", std::string("hub.log\0.log", 12), "hub.log/", "hub.log/.",
		};
		for (const auto& path : invalidPaths) {
			require(throws([&] { reader.read(path); }) && throws([&] { reader.search(path, "secret"); }), "An invalid path was accepted: " + path);
		}

		require(reader.toRelativePath((logs / "PM" / "x.log").string()) == "PM/x.log", "Wrong relative path");
		require(!reader.toRelativePath((aRoot / "secret.log").string()) && !reader.toRelativePath((aRoot / "Logs2" / "secret.log").string()) && !reader.toRelativePath((logs / ".." / "secret.log").string()), "Relative path for a file in another directory");

		const LogFileReader missing((aRoot / "missing").string());
		require(missing.getFiles().empty() && throws([&] { missing.read("hub.log"); }), "Files in a missing directory");
	}

	void testLogContent(const fs::path& aRoot) {
		const auto logs = aRoot / "Content";
		const LogFileReader* reader = nullptr;

		// Read a large file in parts
		std::string content;
		for (auto i = 0; i < 20000; i++) {
			content += "[2027-01-02 10:00] Line number " + std::to_string(i) + "\r\n";
		}

		writeFile(logs / "large.log", content);
		const LogFileReader r(logs.string());
		reader = &r;

		std::erase(content, '\r');
		std::string result;
		auto part = reader->read("large.log");
		require(part.end == part.fileSize && part.start > 0 && part.text.starts_with("[") && part.text.ends_with("19999\n"), "Wrong last part");

		auto parts = 1;
		result = part.text;
		while (part.start > 0) {
			const auto previousStart = part.start;
			part = reader->read("large.log", part.start);
			require(part.end == previousStart && part.start < previousStart && part.text.starts_with("["), "Wrong part");
			result = part.text + result;
			parts++;
		}

		require(result == content && parts > 2, "Content was lost when reading the file in parts");
		require(reader->read("large.log", 999999999).end == part.fileSize && reader->read("large.log", -5).text.empty(), "Positions outside the file aren't handled");

		// Search
		auto search = reader->search("large.log", "LINE NUMBER 1999");
		require(search.lines.size() == 11 && search.lines.front().text == "[2027-01-02 10:00] Line number 1999" && !search.incomplete, "Wrong search results: " + std::to_string(search.lines.size()));
		require(reader->read("large.log", search.lines.front().end).text.ends_with("Line number 1999\n"), "Wrong position of a search result");

		search = reader->search("large.log", "line");
		require(search.lines.size() == LogFileReader::MAX_SEARCH_RESULTS && search.incomplete && search.lines.back().text.ends_with("19999"), "The newest results weren't returned");
		require(reader->search("large.log", "").lines.empty() && reader->search("large.log", "missing").lines.empty(), "Unexpected search results");

		// Invalid characters, no line breaks, BOM, last line without a line break
		writeFile(logs / "invalid.log", std::string("\xef\xbb\xbf") + "a\xc3(b\x1b[31m\x01\n\xff\xfe\n\xc3\xa4\xc3\xb6 \xf0\x9f\x8c\x8d end");
		const auto invalid = reader->read("invalid.log").text;
		require(dcpp::Text::validateUtf8(invalid) && invalid.starts_with("a") && invalid.find('\x1b') == std::string::npos && invalid.find('\x01') == std::string::npos, "Invalid characters were returned");
		require(reader->search("invalid.log", "END").lines.size() == 1 && reader->search("invalid.log", "\xc3\xa4").lines.size() == 1, "Wrong results from a file with invalid characters");

		writeFile(logs / "single.log", std::string(700000, 'x'));
		const auto single = reader->read("single.log");
		require(single.text.size() == static_cast<size_t>(LogFileReader::MAX_READ_BYTES) && reader->search("single.log", "xxx").lines.front().text.size() == LogFileReader::MAX_LINE_LENGTH, "Wrong content for a long line");

		writeFile(logs / "empty.log", "");
		require(reader->read("empty.log").text.empty() && reader->search("empty.log", "x").lines.empty(), "Content for an empty file");
	}

#ifndef _WIN32
	void testFinishTimer() {
		FinishActionTimer timer(5000, 1000);
		require(timer.getTimeLeft(1000) == 5000 && !timer.update(false, 2000) && timer.getTimeLeft(2000) == 4000, "Wrong time left");

		// Something is downloaded
		require(!timer.update(true, 3000) && !timer.getTimeLeft(3000) && !timer.update(true, 90000) && !timer.getTimeLeft(90000), "Time left while downloading");

		// The time begins from the beginning
		require(!timer.update(false, 100000) && timer.getTimeLeft(100000) == 5000 && !timer.update(false, 104999) && timer.update(false, 105000), "Wrong time after downloading");
		require(FinishActionTimer(0, 10).update(false, 10) && !FinishActionTimer(0, 10).update(true, 10), "Wrong result without a delay");
	}

	void testCommandFile(const fs::path& aRoot) {
		const auto path = (aRoot / "downloads-finished").string();
		const auto isValid = [&] { return !FinishActionManager::validateCommandFile(path); };
		require(!isValid(), "A missing file was accepted");

		writeFile(path, "#!/bin/sh\ntouch started\necho text\n");
		::chmod(path.c_str(), 0644);
		require(!isValid(), "A file that isn't executable was accepted");
		::chmod(path.c_str(), 0775);
		require(!isValid(), "A file that can be changed by the group was accepted");
		::chmod(path.c_str(), 0757);
		require(!isValid(), "A file that can be changed by others was accepted");
		::chmod(path.c_str(), 0700);
		require(isValid(), "A correct file was refused");

		const auto link = (aRoot / "link").string();
		fs::create_symlink(path, link);
		require(FinishActionManager::validateCommandFile(link) && FinishActionManager::validateCommandFile(aRoot.string()), "A link or a directory was accepted");

		// Run it
		ProcessUtils::startDetached(path, aRoot.string());
		for (auto i = 0; i < 200 && !fs::exists(aRoot / "started"); i++) {
			::usleep(10000);
		}

		require(fs::exists(aRoot / "started"), "The command wasn't run in the working directory");

		::chmod(path.c_str(), 0600);
		require(throws([&] { ProcessUtils::startDetached(path, aRoot.string()); }), "No error for a file that can't be run");
		require(throws([&] { ProcessUtils::startDetached("/bin/true", (aRoot / "missing").string()); }), "No error for a missing directory");
	}

	void testProcesses() {
		const auto result = ProcessUtils::run({ "sh", "-c", "echo out; echo err >&2; exit 3" }, 10);
		require(result.exitCode == 3 && result.output == "out\nerr\n", "Wrong result: " + result.output);

		// Arguments aren't parsed by a shell
		require(ProcessUtils::run({ "echo", "$HOME; ls" }, 10).output == "$HOME; ls\n", "The argument was parsed");
		require(throws([] { ProcessUtils::run({ "missing-program-123" }, 10); }), "No error for a missing program");

		const auto start = std::chrono::steady_clock::now();
		require(throws([] { ProcessUtils::run({ "sleep", "30" }, 1); }), "No error for a program that doesn't respond");
		require(std::chrono::steady_clock::now() - start < std::chrono::seconds(5), "The program wasn't stopped");

		// Open files aren't inherited
		const auto file = ::fopen("/dev/null", "r");
		const auto files = ProcessUtils::run({ "sh", "-c", "for i in 3 4 5 6 7 8 9; do (: <&$i) 2>/dev/null && echo open; done; true" }, 10).output;
		::fclose(file);
		require(files.empty(), "Open files were inherited");
	}

	void testMounts() {
		std::istringstream stream(
			"/dev/sda2 /home btrfs rw,subvol=/@home 0 0\n"
			"/dev/sda2 / btrfs rw,subvol=/@ 0 0\n"
			"proc /proc proc rw 0 0\n"
			"tmpfs /tmp tmpfs rw 0 0\n"
			"none /run/credentials tmpfs ro 0 0\n"
			"/dev/loop1 /snap/core/1 squashfs ro 0 0\n"
			"/dev/sdb1 /mnt/My\\040disk\\134x xfs rw 0 0\n"
			"server:/export /mnt/nfs nfs4 rw 0 0\n"
			"//server/share /mnt/smb cifs rw 0 0\n"
			"overlay /data overlay rw 0 0\n"
			"overlay /data2 overlay rw 0 0\n"
			"tank /tank zfs rw 0 0\n"
			"tank/media /tank/media zfs rw 0 0\n"
			"/dev/disk3s1s1 /Mac apfs ro 0 0\n"
			"/dev/disk3s5 /Mac/Data apfs rw 0 0\n"
			"\n"
			"invalid\n"
		);

		const auto mounts = ResourceInfo::parseMounts(stream);
		require(mounts.size() == 15, "Wrong mount count: " + std::to_string(mounts.size()));

		std::string paths;
		for (const auto& mount : ResourceInfo::filterMounts(mounts)) {
			paths += mount.path + ",";
		}

		require(paths == "/,/Mac,/data,/data2,/mnt/My disk\\x,/mnt/nfs,/mnt/smb,/tank,", "Wrong disks: " + paths);
	}

	void testResources() {
		std::istringstream fields("MemTotal:       100 kB\nMemAvailable:\t 50 kB\nmodel name\t: Test CPU: 2 GHz\nempty:\n");
		require(ResourceInfo::parseField(fields, "MemAvailable") == "50 kB" && ResourceInfo::parseField(fields, "model name") == "Test CPU: 2 GHz", "Wrong fields");
		require(!ResourceInfo::parseField(fields, "empty") && !ResourceInfo::parseField(fields, "missing"), "A missing field was found");

		const auto memory = ResourceInfo::getMemory();
		require(memory.total && memory.available && *memory.available > 0 && *memory.available <= *memory.total, "Wrong memory size");

		const auto processMemory = ResourceInfo::getProcessMemory();
		require(processMemory.peak && *processMemory.peak > 1024 * 1024 && *processMemory.peak < *memory.total, "Wrong memory usage");
		require(!processMemory.current || *processMemory.current <= *processMemory.peak, "Wrong current memory usage");

		const auto uptime = ResourceInfo::getSystemUptimeSeconds();
		require(uptime && *uptime > 0 && ResourceInfo::getProcessCpuSeconds(), "Wrong times");

		for (const auto& volume : ResourceInfo::getVolumes()) {
			require(fs::is_directory(volume.path) && volume.totalSpace > 0 && volume.freeSpace >= 0 && volume.freeSpace <= volume.totalSpace, "Wrong disk: " + volume.path);
		}
	}
#endif
}

int main() {
	const auto root = fs::canonical(fs::temp_directory_path()) / ("airdcpp-server-test-" + std::to_string(std::random_device{}()));
	fs::create_directories(root);

	auto ret = 0;
	try {
		testLogAccess(root);
		testLogContent(root);
#ifndef _WIN32
		testFinishTimer();
		testCommandFile(root);
		testProcesses();
		testMounts();
		testResources();
#endif
		std::cout << "Server tests passed\n";
	} catch (const std::exception& e) {
		std::cerr << "Test failed: " << e.what() << '\n';
		ret = 1;
	}

	fs::remove_all(root);
	return ret;
}
