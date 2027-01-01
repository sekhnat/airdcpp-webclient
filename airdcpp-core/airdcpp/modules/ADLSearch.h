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
 * Henrik Engstr�m, henrikengstrom at home se
 */

#ifndef DCPLUSPLUS_DCPP_A_D_L_SEARCH_H
#define DCPLUSPLUS_DCPP_A_D_L_SEARCH_H

#include <airdcpp/filelist/DirectoryListingDirectory.h>
#include <airdcpp/message/Message.h>
#include <airdcpp/core/Singleton.h>
#include <airdcpp/core/thread/CriticalSection.h>
#include <airdcpp/util/text/StringMatch.h>

#include <atomic>

namespace dcpp {

class AdlSearchManager;

///	Class that represent an ADL search
class ADLSearch
{
public:

	ADLSearch();								 

	// Stays the same when the search is copied or edited
	int getToken() const noexcept { return token; }

	// Active search
	bool isActive = true;

	// Some Comment
	string adlsComment;

	// Auto Queue Results
	bool isAutoQueue = false;

	// Search source type
	enum SourceType {
		TypeFirst = 0,
		OnlyFile = TypeFirst,
		OnlyDirectory,
		FullPath,
		TypeLast
	};
	
	SourceType sourceType = OnlyFile;

	SourceType StringToSourceType(const string& s);

	string SourceTypeToString(SourceType t);

	tstring SourceTypeToDisplayString(SourceType t);

	// Maximum & minimum file sizes (in bytes). 
	// Negative values means do not check.
	int64_t minFileSize = -1;
	int64_t maxFileSize = -1;

	enum SizeType {
		SizeBytes     = TypeFirst,
		SizeKiloBytes,
		SizeMegaBytes,
		SizeGigaBytes
	};

	SizeType typeFileSize = SizeBytes;

	SizeType StringToSizeType(const string& s);
	string SizeTypeToString(SizeType t);
	tstring SizeTypeToDisplayString(SizeType t);
	int64_t GetSizeBase();

	// Name of the destination directory (empty = 'ADLSearch') and its index
	//string destDir;
	unsigned long ddIndex = 0;

	bool isRegEx() const;
	void setRegEx(bool b);
	string getPattern();
	void setPattern(const string& aPattern);

	void setDestDir(const string& aDestDir) noexcept;
	const string& getDestDir() const noexcept { return name; }
private:
	string name;

	friend class ADLSearchManager;
	friend class ADLSearchMatcher;

	inline static std::atomic<int> tokenCounter = 1;
	int token = tokenCounter++;

	StringMatch match;

	/// Prepare search
	void prepare();

	/// Search for file match
	bool matchesFile(const string& f, const string& fp, int64_t size);
	/// Search for directory match
	bool matchesDirectory(const string& d);

	bool searchAll(const string& s);
};


class ADLSearchManager : public Singleton<ADLSearchManager>
{
public:
	ADLSearchManager();
	~ADLSearchManager();

	// Search collections
	// Should be accessed directly only if nothing else is changing it
	using SearchCollection = vector<ADLSearch>;
	SearchCollection collection;

	SearchCollection getSearches() const noexcept;
	optional<ADLSearch> getSearch(int aToken) const noexcept;

	// The following return false if there is no such search
	bool updateSearch(const ADLSearch& aSearch) noexcept;
	bool removeSearch(int aToken) noexcept;
	bool moveSearch(int aToken, bool aUp) noexcept;

	// Load/save search collection to XML file
	void load() noexcept;
	void save(bool forced = false) noexcept;

	// @remarks Used to add ADLSearch directories to an existing DirectoryListing
	// Files are added in queue only if it's enabled for the matching search as well
	// Throws AbortException
	void matchListing(DirectoryListing& aList, bool aAllowQueue = true);
	bool addCollection(ADLSearch& search, int index) noexcept;
	bool removeCollection(int index) noexcept;
	bool changeState(int index, bool enabled) noexcept;
	bool updateCollection(ADLSearch& search, int index) noexcept;
	int getRunning() const noexcept { return running; }

	static void log(const string& aMsg, LogMessage::Severity aSeverity) noexcept;
private:
	ADLSearch loadSearch(SimpleXML& xml);

	ADLSearch::SourceType StringToSourceType(const string& s);
	bool dirty = false;

	mutable SharedMutex cs;
	std::atomic<int> running = 0;
};

// Matching of a single filelist, uses its own copy of the searches as several lists can be matched at the same time
class ADLSearchMatcher {
public:
	ADLSearchMatcher(ADLSearchManager::SearchCollection&& aSearches, DirectoryListing& aList, bool aBreakOnFirst, bool aAllowQueue) noexcept;

	// Throws AbortException
	void match();

	int getQueuedCount() const noexcept { return queuedCount; }
	int getFailedCount() const noexcept { return failedCount; }
	const string& getLastError() const noexcept { return lastError; }
private:
	// Destination directory indexing
	struct DestDir {
		DestDir(const string& aName, const DirectoryListing::Directory::Ptr& aDir) :
			name(aName), dir(aDir) { }

		const string name;
		DirectoryListing::Directory::Ptr dir = nullptr;
		DirectoryListing::Directory* subdir = nullptr;
		bool fileAdded = false;
	};
	using DestDirList = vector<DestDir>;

	void queueFile(const DirectoryListing::File::Ptr& aFile) noexcept;

	// @internal
	// Throws AbortException
	void matchRecurse(DestDirList& /*aDestList*/, const DirectoryListing::Directory::Ptr& /*aDir*/, const string& aAdcPath, DirectoryListing& /*aDirList*/);
	// Search for file match
	void MatchesFile(DestDirList& destDirVector, const DirectoryListing::File::Ptr& currentFile, const string& aAdcPath) noexcept;
	// Search for directory match
	void MatchesDirectory(DestDirList& destDirVector, const DirectoryListing::Directory::Ptr& currentDir, const string& aAdcPath) noexcept;
	// Step up directory
	void stepUpDirectory(DestDirList& destDirVector) noexcept;

	// Prepare destination directory indexing
	void PrepareDestinationDirectories(DestDirList& destDirVector, DirectoryListing::Directory::Ptr& root) noexcept;
	static void addRootDirectory(const string& aName, DestDirList& destDirs_, DirectoryListing::Directory::Ptr& root) noexcept;
	// Finalize destination directories
	void FinalizeDestinationDirectories(DestDirList& destDirVector, DirectoryListing::Directory::Ptr& root) noexcept;

	ADLSearchManager::SearchCollection searches;
	DirectoryListing& list;
	const bool breakOnFirst;
	const bool allowQueue;

	int queuedCount = 0;
	int failedCount = 0;
	string lastError;
};

} // namespace dcpp

#endif // !defined(DCPLUSPLUS_DCPP_A_D_L_SEARCH_H)