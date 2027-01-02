/*
* Copyright (C) 2027 AirDC++ Project
* SPDX-License-Identifier: GPL-3.0-or-later
*/

#include "stdinc.h"

#include <web-server/LogFileReader.h>

#include <airdcpp/util/text/Text.h>

#include <algorithm>
#include <deque>
#include <fstream>
#include <stdexcept>

#include <sys/stat.h>


namespace webserver {

namespace fs = std::filesystem;

namespace {

fs::path toPath(const std::string& aPath) {
	return fs::path(std::u8string(aPath.begin(), aPath.end()));
}

std::string toString(const fs::path& aPath) {
	const auto ret = aPath.generic_u8string();
	return std::string(ret.begin(), ret.end());
}

bool isTextFile(const fs::path& aPath) {
	const auto extension = dcpp::Text::toLower(toString(aPath.extension()));
	return extension == ".log" || extension == ".txt";
}

bool isInside(const fs::path& aDirectory, const fs::path& aPath) {
	const auto [dirPos, pathPos] = std::mismatch(aDirectory.begin(), aDirectory.end(), aPath.begin(), aPath.end());
	return dirPos == aDirectory.end() && pathPos != aPath.end();
}

// The content may be in any encoding
std::string toValidText(std::string aText) {
	// Control characters except tabs and line breaks
	std::erase_if(aText, [](char c) {
		const auto uc = static_cast<unsigned char>(c);
		return (uc < 0x20 && c != '\n' && c != '\t') || uc == 0x7f;
	});

	return dcpp::Text::validateUtf8(aText) ? aText : dcpp::Text::sanitizeUtf8(aText);
}

std::ifstream openFile(const fs::path& aPath) {
	std::ifstream ret(aPath, std::ios::binary);
	if (!ret) {
		throw std::runtime_error("The file could not be opened");
	}

	return ret;
}

struct Attributes {
	int64_t size;
	time_t modified;
};

Attributes getAttributes(const fs::path& aPath) {
#ifdef _WIN32
	struct _stat64 info;
	const auto ret = ::_wstat64(aPath.c_str(), &info);
#else
	struct stat info;
	const auto ret = ::stat(aPath.c_str(), &info);
#endif
	if (ret != 0) {
		throw std::runtime_error("The file could not be opened");
	}

	return { static_cast<int64_t>(info.st_size), info.st_mtime };
}

}

LogFileReader::LogFileReader(const std::string& aDirectory) : directory([&] {
	// There are no logs if the directory doesn't exist
	std::error_code ec;
	const auto ret = fs::canonical(toPath(aDirectory), ec);
	return ec ? fs::path() : ret;
}()) {

}

fs::path LogFileReader::resolve(const std::string& aPath) const {
	const auto relativePath = toPath(aPath);
	if (aPath.empty() || aPath.find('\0') != std::string::npos || relativePath.has_root_path() || std::ranges::find(relativePath, fs::path("..")) != relativePath.end()) {
		throw std::runtime_error("Invalid path");
	}

	std::error_code ec;
	const auto ret = directory.empty() ? fs::path() : fs::canonical(directory / relativePath, ec);
	if (ret.empty() || ec) {
		throw std::runtime_error("The file was not found");
	}

	// Check the real path, there may be links
	if (!isInside(directory, ret) || !isTextFile(ret) || !isTextFile(relativePath) || !fs::is_regular_file(ret, ec)) {
		throw std::runtime_error("The file is not a log");
	}

	return ret;
}

std::vector<LogFileReader::FileInfo> LogFileReader::getFiles() const {
	std::vector<FileInfo> ret;
	if (directory.empty()) {
		return ret;
	}

	std::error_code ec;
	for (auto i = fs::recursive_directory_iterator(directory, fs::directory_options::skip_permission_denied, ec); !ec && i != fs::recursive_directory_iterator(); i.increment(ec)) {
		const auto path = toString(i->path().lexically_relative(directory));
		if (!isTextFile(i->path()) || !dcpp::Text::validateUtf8(path)) {
			continue;
		}

		try {
			const auto attributes = getAttributes(resolve(path));
			ret.push_back({ path, attributes.size, attributes.modified });
		} catch (const std::exception&) {
			// Directory, link to another location or it was removed
			continue;
		}

		if (ret.size() == MAX_FILES) {
			break;
		}
	}

	return ret;
}

LogFileReader::Content LogFileReader::read(const std::string& aPath, std::optional<int64_t> aEnd) const {
	const auto path = resolve(aPath);
	const auto fileSize = getAttributes(path).size;

	Content ret;
	ret.fileSize = fileSize;
	ret.end = std::clamp<int64_t>(aEnd.value_or(fileSize), 0, fileSize);
	ret.start = std::max<int64_t>(ret.end - MAX_READ_BYTES, 0);

	auto file = openFile(path);
	file.seekg(ret.start);

	std::string data(static_cast<size_t>(ret.end - ret.start), '\0');
	file.read(data.data(), static_cast<std::streamsize>(data.size()));
	data.resize(static_cast<size_t>(std::max<std::streamsize>(file.gcount(), 0)));

	// Begin from a full line
	if (ret.start > 0) {
		const auto lineEnd = data.find('\n');
		if (lineEnd != std::string::npos && lineEnd + 1 < data.size()) {
			data.erase(0, lineEnd + 1);
			ret.start += static_cast<int64_t>(lineEnd) + 1;
		}
	}

	// UTF-8 BOM
	if (ret.start == 0 && data.starts_with("\xef\xbb\xbf")) {
		data.erase(0, 3);
	}

	ret.text = toValidText(std::move(data));
	return ret;
}

LogFileReader::SearchResult LogFileReader::search(const std::string& aPath, const std::string& aText) const {
	SearchResult ret;
	const auto path = resolve(aPath);
	const auto fileSize = getAttributes(path).size;
	const auto text = dcpp::Text::toLower(aText);
	if (text.empty()) {
		return ret;
	}

	auto file = openFile(path);
	auto position = std::max<int64_t>(fileSize - MAX_SEARCH_BYTES, 0);
	ret.incomplete = position > 0;
	file.seekg(position);

	std::deque<Line> lines;
	std::string line;
	const auto onLine = [&](int64_t aEnd) {
		auto validLine = toValidText(std::move(line));
		line.clear();
		if (dcpp::Text::toLower(validLine).find(text) == std::string::npos) {
			return;
		}

		lines.push_back({ std::move(validLine), aEnd });
		if (lines.size() > MAX_SEARCH_RESULTS) {
			lines.pop_front();
			ret.incomplete = true;
		}
	};

	// The file may not have any line breaks so std::getline can't be used
	std::vector<char> buffer(64 * 1024);
	while (position < fileSize && file) {
		file.read(buffer.data(), static_cast<std::streamsize>(std::min<int64_t>(static_cast<int64_t>(buffer.size()), fileSize - position)));
		const auto count = file.gcount();
		if (count <= 0) {
			break;
		}

		for (std::streamsize i = 0; i < count; i++) {
			position++;
			if (buffer[static_cast<size_t>(i)] == '\n') {
				onLine(position);
			} else if (line.size() < MAX_LINE_LENGTH) {
				line += buffer[static_cast<size_t>(i)];
			}
		}
	}

	if (!line.empty()) {
		onLine(position);
	}

	ret.lines.assign(std::make_move_iterator(lines.begin()), std::make_move_iterator(lines.end()));
	return ret;
}

std::optional<std::string> LogFileReader::toRelativePath(const std::string& aFullPath) const noexcept {
	try {
		std::error_code ec;
		const auto path = fs::weakly_canonical(toPath(aFullPath), ec);
		if (ec || directory.empty() || !isInside(directory, path)) {
			return std::nullopt;
		}

		return toString(path.lexically_relative(directory));
	} catch (const std::exception&) {
		return std::nullopt;
	}
}

}
