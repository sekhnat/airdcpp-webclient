/*
 * Copyright (C) 2001-2024 Jacek Sieka, arnetheduck on gmail point com
 *
 * This program is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, write to the Free Software
 * Foundation, Inc., 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA.
 */

/*
 * Automatic Directory Listing Search
 * Henrik Engström, henrikengstrom at home se
 */

#include "stdinc.h"
#include "ADLSearch.h"

#include <airdcpp/core/io/File.h>
#include <airdcpp/events/LogManager.h>
#include <airdcpp/util/PathUtil.h>
#include <airdcpp/queue/QueueManager.h>
#include <airdcpp/core/classes/ScopedFunctor.h>
#include <airdcpp/core/io/xml/SimpleXML.h>

#define CONFIG_NAME "ADLSearch.xml"
#define CONFIG_DIR AppUtil::PATH_USER_CONFIG

namespace dcpp {
	
// Constructor
ADLSearch::ADLSearch() :
adlsComment("none"),
name("ADLSearch") {
	match.pattern = "<Enter string>";
	setRegEx(false);
}

ADLSearch::SourceType ADLSearch::StringToSourceType(const string& s) {
		if(Util::stricmp(s.c_str(), "Filename") == 0) {
			return OnlyFile;
		} else if(Util::stricmp(s.c_str(), "Directory") == 0) {
			return OnlyDirectory;
		} else if(Util::stricmp(s.c_str(), "Full Path") == 0) {
			return FullPath;
		} else {
			return OnlyFile;
		}
	}

string ADLSearch::SourceTypeToString(SourceType t) {
		switch(t) {
		default:
		case OnlyFile:		return "Filename";
		case OnlyDirectory:	return "Directory";
		case FullPath:		return "Full Path";
		}
	}

tstring ADLSearch::SourceTypeToDisplayString(SourceType t) {
	switch(t) {
		default:
		case OnlyFile:		return TSTRING(FILENAME);
		case OnlyDirectory:	return TSTRING(DIRECTORY);
		case FullPath:		return TSTRING(ADLS_FULL_PATH);
		}
	}

ADLSearch::SizeType ADLSearch::StringToSizeType(const string& s) {
	if(Util::stricmp(s.c_str(), "B") == 0) {
		return SizeBytes;
	} else if(Util::stricmp(s.c_str(), "KiB") == 0) {
		return SizeKiloBytes;
	} else if(Util::stricmp(s.c_str(), "MiB") == 0) {
		return SizeMegaBytes;
	} else if(Util::stricmp(s.c_str(), "GiB") == 0) {
		return SizeGigaBytes;
	} else {
		return SizeBytes;
	}
}

string ADLSearch::SizeTypeToString(SizeType t) {
	switch(t) {
		default:
		case SizeBytes:		return "B";
		case SizeKiloBytes:	return "KiB";
		case SizeMegaBytes:	return "MiB";
		case SizeGigaBytes:	return "GiB";
	}
}
	

tstring ADLSearch::SizeTypeToDisplayString(ADLSearch::SizeType t) {
	switch(t) {
		default:
		case SizeBytes:		return CTSTRING(B);
		case SizeKiloBytes:	return CTSTRING(KiB);
		case SizeMegaBytes:	return CTSTRING(MiB);
		case SizeGigaBytes:	return CTSTRING(GiB);
	}
}

int64_t ADLSearch::GetSizeBase() {
	switch(typeFileSize) {
		default:
		case SizeBytes:		return (int64_t)1;
		case SizeKiloBytes:	return (int64_t)1024;
		case SizeMegaBytes:	return (int64_t)1024 * (int64_t)1024;
		case SizeGigaBytes:	return (int64_t)1024 * (int64_t)1024 * (int64_t)1024;
		
	}
}

bool ADLSearch::searchAll(const string& s) {
	return match.match(s);
}

bool ADLSearch::isRegEx() const {
	return match.getMethod() == StringMatch::REGEX;
}

void ADLSearch::setRegEx(bool b) {
	match.setMethod(b ? StringMatch::REGEX : StringMatch::PARTIAL);
}

void ADLSearch::prepare() {
	match.prepare();
}

string ADLSearch::getPattern() {
	return match.pattern;
}

void ADLSearch::setPattern(const string& aPattern) {
	match.pattern = aPattern;
}

void ADLSearch::setDestDir(const string& aDestDir) noexcept {
	if (!aDestDir.empty()) {
		name = PathUtil::cleanPathSeparators(aDestDir);
	}
}

bool ADLSearch::matchesFile(const string& f, const string& fp, int64_t size) {
	// Check status
	if(!isActive) {
		return false;
	}

	// Check size for files
	if(size >= 0 && (sourceType == OnlyFile || sourceType == FullPath)) {
		if(minFileSize >= 0 && size < minFileSize * GetSizeBase()) {
			// Too small
			return false;
		}
		if(maxFileSize >= 0 && size > maxFileSize * GetSizeBase()) {
			// Too large
			return false;
		}
	}

	// Do search
	switch(sourceType) {
	default:
	case OnlyDirectory:	return false;
	case OnlyFile:		return searchAll(f);
	case FullPath:		return searchAll(fp);
	}
}

bool ADLSearch::matchesDirectory(const string& d) {
	// Check status
	if(!isActive) {
		return false;
	}
	if(sourceType != OnlyDirectory) {
		return false;
	}

	// Do search
	return searchAll(d);
}

// Constructor/destructor
ADLSearchManager::ADLSearchManager() {

}

ADLSearchManager::~ADLSearchManager() {

}

ADLSearch::SourceType ADLSearchManager::StringToSourceType(const string& s) {
	if(Util::stricmp(s.c_str(), "Filename") == 0) {
		return ADLSearch::OnlyFile;
	} else if(Util::stricmp(s.c_str(), "Directory") == 0) {
		return ADLSearch::OnlyDirectory;
	} else if(Util::stricmp(s.c_str(), "Full Path") == 0) {
		return ADLSearch::FullPath;
	} else {
		return ADLSearch::OnlyFile;
	}
}

ADLSearch ADLSearchManager::loadSearch(SimpleXML& xml) {
	ADLSearch search;

	if(xml.findChild("SearchString")) {
		search.match.pattern = xml.getChildData();
		if(xml.getBoolChildAttrib("RegEx")) {
			search.setRegEx(true);
		}
	} else {
		xml.resetCurrentChild();
	}

	if(xml.findChild("SourceType")) {
		search.sourceType = search.StringToSourceType(xml.getChildData());
	} else {
		xml.resetCurrentChild();
	}

	if (xml.findChild("DestDirectory")) {
		search.setDestDir(xml.getChildData());
	} else {
		xml.resetCurrentChild();
	}

	if(xml.findChild("AdlsComment")) {
		search.adlsComment = xml.getChildData();
	} else {
		search.adlsComment = "none";
		xml.resetCurrentChild();
	}

	if(xml.findChild("IsActive")) {
		search.isActive = (Util::toInt(xml.getChildData()) != 0);
	} else {
		xml.resetCurrentChild();
	}

	if(xml.findChild("MaxSize")) {
		search.maxFileSize = Util::toInt64(xml.getChildData());
	} else {
		xml.resetCurrentChild();
	}

	if(xml.findChild("MinSize")) {
		search.minFileSize = Util::toInt64(xml.getChildData());
	} else {
		xml.resetCurrentChild();
	}

	if(xml.findChild("SizeType")) {
		search.typeFileSize = search.StringToSizeType(xml.getChildData());
	} else {
		xml.resetCurrentChild();
	}

	if(xml.findChild("IsAutoQueue")) {
		search.isAutoQueue = (Util::toInt(xml.getChildData()) != 0);
	} else {
		xml.resetCurrentChild();
	}

	xml.resetCurrentChild();
	/* For compatibility, remove in some point */
	if(xml.findChild("IsRegExp")) {
		if (Util::toInt(xml.getChildData()) > 0) {
			search.setRegEx(true);
			xml.resetCurrentChild();

			if(xml.findChild("IsCaseSensitive")) {
				if (Util::toInt(xml.getChildData()) == 0) {
					search.match.pattern.insert(0, "(?i:");
					search.match.pattern.insert(search.match.pattern.size(), ")");
				}
			}
		}
	}

	return search;
}

void ADLSearchManager::load() noexcept {
	WLock l(cs);

	// Clear current
	collection.clear();

	SettingsManager::loadSettingFile(CONFIG_DIR, CONFIG_NAME, [this](SimpleXML& xml) {
		if(xml.findChild("ADLSearch")) {
			xml.stepIn();

			// Predicted several groups of searches to be differentiated
			// in multiple categories. Not implemented yet.
			if(xml.findChild("SearchGroup")) {
				xml.stepIn();

				// Loop until no more searches found
				while(xml.findChild("Search")) {
					xml.stepIn();

					// Found another search, load it
					auto search = loadSearch(xml);

					// Add search to collection
					if(!search.getPattern().empty()) {
						collection.push_back(std::move(search));
					}

					// Go to next search
					xml.stepOut();
				}
			}
		}
	});

	for(auto& s: collection) {
		s.prepare();
	}
}

bool ADLSearchManager::addCollection(ADLSearch& search, int index) noexcept {
	if (search.getPattern().empty()) {
		return false;
	}
	
	search.prepare();

	WLock l(cs);
	collection.insert(collection.begin() + index, search);
	dirty = true;
	return true;
}

void ADLSearchManager::log(const string& aMsg, LogMessage::Severity aSeverity) noexcept {
	LogManager::getInstance()->message(aMsg, aSeverity, STRING(ADL_SEARCH));
}

bool ADLSearchManager::removeCollection(int index) noexcept {
	WLock l(cs);
	collection.erase(collection.begin() + index);
	dirty = true;
	return true;
}

bool ADLSearchManager::changeState(int index, bool aIsActive) noexcept {
	WLock l(cs);
	collection[index].isActive = aIsActive;
	dirty = true;
	return true;
}

bool ADLSearchManager::updateCollection(ADLSearch& search, int index) noexcept {
	search.prepare();

	WLock l(cs);
	collection[index] = search;
	dirty = true;
	return true;
}

ADLSearchManager::SearchCollection ADLSearchManager::getSearches() const noexcept {
	RLock l(cs);
	return collection;
}

optional<ADLSearch> ADLSearchManager::getSearch(int aToken) const noexcept {
	RLock l(cs);
	auto i = ranges::find_if(collection, [aToken](const ADLSearch& aSearch) { return aSearch.getToken() == aToken; });
	return i != collection.end() ? make_optional(*i) : nullopt;
}

bool ADLSearchManager::updateSearch(const ADLSearch& aSearch) noexcept {
	auto updated = aSearch;
	updated.prepare();

	WLock l(cs);
	auto i = ranges::find_if(collection, [&](const ADLSearch& s) { return s.getToken() == aSearch.getToken(); });
	if (i == collection.end()) {
		return false;
	}

	*i = std::move(updated);
	dirty = true;
	return true;
}

bool ADLSearchManager::removeSearch(int aToken) noexcept {
	WLock l(cs);
	if (std::erase_if(collection, [aToken](const ADLSearch& s) { return s.getToken() == aToken; }) == 0) {
		return false;
	}

	dirty = true;
	return true;
}

bool ADLSearchManager::moveSearch(int aToken, bool aUp) noexcept {
	WLock l(cs);
	auto i = ranges::find_if(collection, [aToken](const ADLSearch& s) { return s.getToken() == aToken; });
	if (i == collection.end()) {
		return false;
	}

	if (aUp && i != collection.begin()) {
		std::iter_swap(i, std::prev(i));
	} else if (!aUp && std::next(i) != collection.end()) {
		std::iter_swap(i, std::next(i));
	}

	dirty = true;
	return true;
}

void ADLSearchManager::save(bool force /*false*/) noexcept {
	WLock l(cs);
	if (!dirty && !force)
		return;

	dirty = false;

	SimpleXML xml;

	xml.addTag("ADLSearch");
	xml.stepIn();

	// Predicted several groups of searches to be differentiated
	// in multiple categories. Not implemented yet.
	xml.addTag("SearchGroup");
	xml.stepIn();

	// Save all	searches
	for(auto& search: collection) {
		xml.addTag("Search");
		xml.stepIn();

		xml.addTag("SearchString", search.match.pattern);
		xml.addChildAttrib("RegEx", search.isRegEx());
		xml.addTag("SourceType", search.SourceTypeToString(search.sourceType));
		xml.addTag("DestDirectory", search.getDestDir());
		xml.addTag("AdlsComment", search.adlsComment);
		xml.addTag("IsActive", search.isActive);
		xml.addTag("MaxSize", search.maxFileSize);
		xml.addTag("MinSize", search.minFileSize);
		xml.addTag("SizeType", search.SizeTypeToString(search.typeFileSize));
		xml.addTag("IsAutoQueue", search.isAutoQueue);

		xml.stepOut();
	}

	xml.stepOut();

	xml.stepOut();

	SettingsManager::saveSettingFile(xml, CONFIG_DIR, CONFIG_NAME);
}

void ADLSearchManager::matchListing(DirectoryListing& aDirList, bool aAllowQueue) {
	running++;
	ScopedFunctor([&] { running--; });

	auto searches = getSearches();
	std::erase_if(searches, [](const ADLSearch& aSearch) { return !aSearch.isActive; });
	if (searches.empty()) {
		return;
	}

	ADLSearchMatcher matcher(std::move(searches), aDirList, SETTING(ADLS_BREAK_ON_FIRST), aAllowQueue);
	matcher.match();

	if (matcher.getQueuedCount() > 0) {
		log(STRING_F(ADLSEARCH_FILES_QUEUED, matcher.getQueuedCount() % aDirList.getNick(false)), LogMessage::SEV_INFO);
	}

	if (matcher.getFailedCount() > 0) {
		log(STRING_F(ADLSEARCH_QUEUE_FAILED, matcher.getFailedCount() % aDirList.getNick(false) % matcher.getLastError()), LogMessage::SEV_WARNING);
	}
}

ADLSearchMatcher::ADLSearchMatcher(ADLSearchManager::SearchCollection&& aSearches, DirectoryListing& aList, bool aBreakOnFirst, bool aAllowQueue) noexcept :
	searches(std::move(aSearches)), list(aList), breakOnFirst(aBreakOnFirst), allowQueue(aAllowQueue) { }

void ADLSearchMatcher::queueFile(const DirectoryListing::File::Ptr& aFile) noexcept {
	auto fileInfo = BundleFileAddData(aFile->getName(), aFile->getTTH(), aFile->getSize(), Priority::DEFAULT, aFile->getRemoteDate());
	try {
		auto options = BundleAddOptions(SETTING(DOWNLOAD_DIRECTORY), list.getHintedUser(), ADLSearchManager::getInstance());
		QueueManager::getInstance()->createFileBundleHooked(options, fileInfo);
		queuedCount++;
	} catch (const Exception& e) {
		failedCount++;
		lastError = e.getError();
	}
}

void ADLSearchMatcher::MatchesFile(DestDirList& destDirVector, const DirectoryListing::File::Ptr& currentFile, const string& aAdcPath) noexcept {
	// Add to any substructure being stored
	for(auto& id: destDirVector) {
		if(id.subdir) {
			auto copyFile = make_shared<DirectoryListing::File>(*currentFile, ADLSearchManager::getInstance());
			dcassert(id.subdir->isVirtual());

			id.subdir->files.push_back(copyFile);
		}
		id.fileAdded = false;	// Prepare for next stage
	}

	// Prepare to match searches
	if(currentFile->getName().size() < 1) {
		return;
	}

	dcassert(PathUtil::isAdcDirectoryPath(aAdcPath));

	// Use NMDC path for matching due to compatibility reasons
	const auto nmdcPath = PathUtil::toNmdcFile(aAdcPath + currentFile->getName());

	// Match searches
	for(auto& is: searches) {
		if(destDirVector[is.ddIndex].fileAdded) {
			continue;
		}
		if(is.matchesFile(currentFile->getName(), nmdcPath, currentFile->getSize())) {
			auto copyFile = make_shared<DirectoryListing::File>(*currentFile, ADLSearchManager::getInstance());
			destDirVector[is.ddIndex].dir->files.push_back(copyFile);
			destDirVector[is.ddIndex].fileAdded = true;

			if (is.isAutoQueue && allowQueue) {
				queueFile(currentFile);
			}

			if(breakOnFirst) {
				// Found a match, search no more
				break;
			}
		}
	}
}

void ADLSearchMatcher::MatchesDirectory(DestDirList& destDirVector, const DirectoryListing::Directory::Ptr& currentDir, const string& aAdcPath) noexcept {
	dcassert(PathUtil::isAdcDirectoryPath(aAdcPath));

	// Add to any substructure being stored
	for (auto& id: destDirVector) {
		if (id.subdir) {
			auto newDir = DirectoryListing::VirtualDirectory::create(aAdcPath, id.subdir, currentDir->getName());
			id.subdir = newDir.get();
		}
	}

	// Prepare to match searches
	if(currentDir->getName().size() < 1) {
		return;
	}

	for (auto& is: searches) {
		if(destDirVector[is.ddIndex].subdir) {
			continue;
		}

		if(is.matchesDirectory(currentDir->getName())) {
			auto newDir = DirectoryListing::VirtualDirectory::create(aAdcPath, destDirVector[is.ddIndex].dir.get(), currentDir->getName());
			destDirVector[is.ddIndex].subdir = newDir.get();
			if(breakOnFirst) {
				// Found a match, search no more
				break;
			}
		}
	}
}

void ADLSearchMatcher::stepUpDirectory(DestDirList& destDirVector) noexcept {
	for (auto& destDir: destDirVector) {
		if (destDir.subdir) {
			destDir.subdir = destDir.subdir->getParent();
			if (destDir.subdir == destDir.dir.get()) {
				destDir.subdir = nullptr;
			}
		}
	}
}

void ADLSearchMatcher::addRootDirectory(const string& aName, DestDirList& destDirs_, DirectoryListing::Directory::Ptr& root) noexcept {
	DestDir newDir = { 
		aName,

		// Root ADL directories shouldn't be added in the list yet (see the finalize function)
		DirectoryListing::VirtualDirectory::create(ADC_ROOT_STR, root.get(), "<<<" + aName + ">>>", false)
	};

	destDirs_.push_back(std::move(newDir));
}

void ADLSearchMatcher::PrepareDestinationDirectories(DestDirList& destDirs, DirectoryListing::Directory::Ptr& root) noexcept {
	destDirs.clear();

	// Load default destination directory (index = 0)
	addRootDirectory("ADLSearch", destDirs, root);

	// Scan all loaded searches
	for(auto& is: searches) {
		// Check empty destination directory
		if(is.getDestDir().size() == 0) {
			// Set to default
			is.ddIndex = 0;
			continue;
		}

		// Check if exists
		bool isNew = true;
		long ddIndex = 0;
		for(auto id = destDirs.cbegin(); id != destDirs.cend(); ++id, ++ddIndex) {
			if(Util::stricmp(is.getDestDir().c_str(), id->name.c_str()) == 0) {
				// Already exists, reuse index
				is.ddIndex = ddIndex;
				isNew = false;
				break;
			}
		}

		if(isNew) {
			// Add new destination directory
			addRootDirectory(is.getDestDir(), destDirs, root);
			is.ddIndex = ddIndex;
		}
	}
}

void ADLSearchMatcher::FinalizeDestinationDirectories(DestDirList& destDirs, DirectoryListing::Directory::Ptr& root) noexcept {
	string szDiscard("<<<" + string("Discard") + ">>>");

	// Add non-empty destination directories to the top level
	for(auto& i: destDirs) {
		if(i.dir->files.empty() && i.dir->directories.empty()) {
			continue;
		} 
		
		if(Util::stricmp(i.dir->getName(), szDiscard) == 0) {
			continue;
		}

		root->directories.try_emplace(&i.dir->getName(), i.dir);
	}
}

void ADLSearchMatcher::match() {
	auto root = list.getRoot();

	// Results from an earlier matching
	root->clearVirtualDirectories();

	DestDirList destDirs;
	PrepareDestinationDirectories(destDirs, root);

	string path(root->getName());
	matchRecurse(destDirs, root, path, list);

	FinalizeDestinationDirectories(destDirs, root);
}

void ADLSearchMatcher::matchRecurse(DestDirList &aDestList, const DirectoryListing::Directory::Ptr& aDir, const string& aAdcPath, DirectoryListing& aDirList) {
	dcassert(aDir->getType() != DirectoryListing::Directory::TYPE_VIRTUAL);
	if (aDirList.getClosing()) {
		throw AbortException();
	}

	for (const auto& dir: aDir->directories | views::values) {
		auto subAdcPath = PathUtil::joinAdcDirectory(aAdcPath, dir->getName());
		MatchesDirectory(aDestList, dir, subAdcPath);
		matchRecurse(aDestList, dir, subAdcPath, aDirList);
	}

	for (const auto& file: aDir->files) {
		MatchesFile(aDestList, file, aAdcPath);
	}

	stepUpDirectory(aDestList);
}

} // namespace dcpp