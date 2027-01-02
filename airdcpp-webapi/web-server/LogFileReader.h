/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#ifndef DCPLUSPLUS_WEBSERVER_LOG_FILE_READER_H
#define DCPLUSPLUS_WEBSERVER_LOG_FILE_READER_H

#include <cstdint>
#include <ctime>
#include <filesystem>
#include <optional>
#include <string>
#include <vector>


namespace webserver {

// Read-only access to the text files of a directory
// The files are identified by their path inside the directory and nothing outside it can be read
class LogFileReader {
public:
	static constexpr size_t MAX_FILES = 10000;
	static constexpr int64_t MAX_READ_BYTES = 256 * 1024;
	static constexpr size_t MAX_SEARCH_RESULTS = 500;
	static constexpr size_t MAX_LINE_LENGTH = 10 * 1024;
	static constexpr int64_t MAX_SEARCH_BYTES = 200 * 1024 * 1024;

	// All functions throw std::runtime_error if the file can't be accessed
	explicit LogFileReader(const std::string& aDirectory);

	struct FileInfo {
		// Separated with /
		std::string path;
		int64_t size;
		time_t modified;
	};

	std::vector<FileInfo> getFiles() const;

	struct Content {
		std::string text;

		// Position of the text in the file
		int64_t start;
		int64_t end;

		int64_t fileSize;
	};

	// Read whole lines before the given position (or from the end of the file)
	Content read(const std::string& aPath, std::optional<int64_t> aEnd = std::nullopt) const;

	struct Line {
		std::string text;

		// Position of the end of the line, can be used for reading the content around it
		int64_t end;
	};

	struct SearchResult {
		// The newest ones in the order of their position
		std::vector<Line> lines;

		// There were more matches or the beginning of the file wasn't searched
		bool incomplete = false;
	};

	// Case-insensitive search for lines containing the text
	SearchResult search(const std::string& aPath, const std::string& aText) const;

	// Convert the full path of a file to a path inside the directory
	// Returns nullopt if it's not there
	std::optional<std::string> toRelativePath(const std::string& aFullPath) const noexcept;

	// Get the real path of the file, throws if it's outside the directory or if it's not a readable text file
	std::filesystem::path resolve(const std::string& aPath) const;
private:
	const std::filesystem::path directory;
};

}

#endif
