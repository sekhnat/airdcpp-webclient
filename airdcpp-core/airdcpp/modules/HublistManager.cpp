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

#include "stdinc.h"

#include "HublistManager.h"
#include "HublistEntry.h"

#include <airdcpp/util/AppUtil.h>
#include <airdcpp/core/io/compress/BZUtils.h>
#include <airdcpp/core/io/stream/FilteredFile.h>
#include <airdcpp/util/PathUtil.h>
#include <airdcpp/core/io/stream/Streams.h>
#include <airdcpp/util/text/StringTokenizer.h>
#include <airdcpp/core/io/xml/SimpleXML.h>
#include <airdcpp/core/thread/Semaphore.h>
#include <airdcpp/core/timer/TimerManager.h>
#include <airdcpp/settings/SettingsManager.h>


namespace dcpp {

// Unfinished downloads are replaced after this time
#define DOWNLOAD_TIMEOUT_TICKS (2 * 60 * 1000)

HublistManager::HublistManager() : tasks(true) {
	File::ensureDirectory(getHublistPath());
}

HublistManager::~HublistManager() {
	// Downloads are handled only in the task thread
	Semaphore s;
	tasks.addTask([&] {
		for (const auto& list : hubLists | views::values) {
			list->download.reset();
		}

		s.signal();
	});

	s.wait();
}

string HublistManager::getHublistPath() noexcept {
	return AppUtil::getPath(AppUtil::PATH_USER_LOCAL) + "HubLists" + PATH_SEPARATOR_STR;
}

string HublistManager::getCachePath(const string& aUrl) noexcept {
	return getHublistPath() + PathUtil::validateFileName(aUrl);
}

class XmlListLoader : public SimpleXMLReader::CallBack {
public:
	explicit XmlListLoader(HublistEntry::List& lst) : publicHubs(lst) { }
	~XmlListLoader() = default;
	void startTag(const string& aName, StringPairList& attribs, bool) override final {
		if (aName == "Hub" && publicHubs.size() < HublistManager::MAX_HUBS) {
			const string& name = getAttrib(attribs, "Name", 0);
			const string& server = getAttrib(attribs, "Address", 1);
			const string& description = getAttrib(attribs, "Description", 2);
			const string& users = getAttrib(attribs, "Users", 3);
			const string& country = getAttrib(attribs, "Country", 4);
			const string& shared = getAttrib(attribs, "Shared", 5);
			const string& minShare = getAttrib(attribs, "Minshare", 5);
			const string& minSlots = getAttrib(attribs, "Minslots", 5);
			const string& maxHubs = getAttrib(attribs, "Maxhubs", 5);
			const string& maxUsers = getAttrib(attribs, "Maxusers", 5);
			const string& reliability = getAttrib(attribs, "Reliability", 5);
			const string& rating = getAttrib(attribs, "Rating", 5);
			publicHubs.push_back(HublistEntry(name, server, description, users, country, shared, minShare, minSlots, maxHubs, maxUsers, reliability, rating));
		}
	}
private:
	HublistEntry::List& publicHubs;
};

HublistEntry::List HublistManager::parseHubs(const string& aData) {
	HublistEntry::List ret;
	XmlListLoader loader(ret);

	MemoryInputStream mis(aData);
	if (aData.compare(0, 3, "BZh") == 0) {
		FilteredInputStream<UnBZFilter, false> f(&mis);
		SimpleXMLReader(&loader).parse(f);
	} else {
		SimpleXMLReader(&loader).parse(mis);
	}

	if (ret.empty()) {
		throw Exception("No hubs were found");
	}

	return ret;
}

bool HublistManager::isValidUrl(const string& aUrl) noexcept {
	return Util::findSubString(aUrl, "http://") == 0 || Util::findSubString(aUrl, "https://") == 0;
}

StringList HublistManager::getHubLists() noexcept {
	StringTokenizer<string> lists(SETTING(HUBLIST_SERVERS), ';');
	return lists.getTokens();
}

HublistManager::HubListPtr HublistManager::findListUnsafe(const string& aUrl) const noexcept {
	auto i = hubLists.find(aUrl);
	return i != hubLists.end() ? i->second : nullptr;
}

HublistManager::HubListPtr HublistManager::getListUnsafe(const string& aUrl) noexcept {
	auto& list = hubLists[aUrl];
	if (!list) {
		list = make_shared<HubList>();
		list->info.id = ++listIdCounter;
		list->info.url = aUrl;
	}

	return list;
}

vector<HublistManager::ListInfo> HublistManager::getLists() noexcept {
	vector<ListInfo> ret;

	WLock l(cs);
	for (const auto& url : getHubLists()) {
		if (isValidUrl(url)) {
			ret.push_back(getListUnsafe(url)->info);
		}
	}

	return ret;
}

optional<HublistManager::ListInfo> HublistManager::getList(int aId) noexcept {
	const auto lists = getLists();
	auto i = ranges::find_if(lists, [aId](const ListInfo& aInfo) { return aInfo.id == aId; });
	return i != lists.end() ? make_optional(*i) : nullopt;
}

HublistEntry::List HublistManager::getHubs(int aId) const noexcept {
	RLock l(cs);
	auto i = ranges::find_if(hubLists | views::values, [aId](const HubListPtr& aList) { return aList->info.id == aId; });
	return i.base() != hubLists.end() ? (*i)->hubs : HublistEntry::List();
}

void HublistManager::setHubLists(const StringList& aUrls) noexcept {
	SettingsManager::getInstance()->set(SettingsManager::HUBLIST_SERVERS, Util::toString(";", aUrls));

	{
		WLock l(cs);
		std::erase_if(hubLists, [&aUrls](const auto& aItem) {
			// Unfinished downloads keep a reference to the list
			return ranges::find(aUrls, aItem.first) == aUrls.end();
		});
	}

	fire(HublistManagerListener::ListsChanged());
}

void HublistManager::resetHubLists() noexcept {
	SettingsManager::getInstance()->unsetKey(SettingsManager::HUBLIST_SERVERS);
	setHubLists(getHubLists());
}

void HublistManager::loadList(const string& aUrl, bool aForceDownload, time_t aMaxAge) noexcept {
	tasks.addTask([=, this] { loadListImpl(aUrl, aForceDownload, aMaxAge); });
}

bool HublistManager::loadCache(const HubListPtr& aList) noexcept {
	const auto path = getCachePath(aList->info.url);
	if (File::getSize(path) <= 0) {
		return false;
	}

	string fileDate;
	try {
		File cached(path, File::READ, File::OPEN);
		const auto modified = cached.getLastModified();
		auto hubs = parseHubs(cached.read());

		char buf[20];
		if (strftime(buf, 20, "%x", localtime(&modified))) {
			fileDate = string(buf);
		}

		WLock l(cs);
		aList->info.hubCount = hubs.size();
		aList->info.lastUpdate = modified;
		aList->hubs = std::move(hubs);
	} catch (const Exception&) {
		if (isSelected(aList->info.url)) {
			fire(HublistManagerListener::Corrupted(), Util::emptyString);
		}

		return false;
	}

	fire(HublistManagerListener::ListUpdated(), aList->info.id, true);
	if (isSelected(aList->info.url)) {
		fire(HublistManagerListener::LoadedFromCache(), aList->info.url, fileDate);
	}

	return true;
}

void HublistManager::loadListImpl(const string& aUrl, bool aForceDownload, time_t aMaxAge) noexcept {
	HubListPtr list;
	bool loaded = false;
	{
		WLock l(cs);
		list = getListUnsafe(aUrl);
		if (list->info.state == State::DOWNLOADING && list->downloadStarted + DOWNLOAD_TIMEOUT_TICKS > GET_TICK()) {
			return;
		}

		loaded = !list->hubs.empty();
	}

	if (!aForceDownload && (loaded || loadCache(list))) {
		RLock l(cs);
		if (aMaxAge == 0 || list->info.lastUpdate + aMaxAge > GET_TIME()) {
			return;
		}
	}

	{
		WLock l(cs);
		list->info.state = State::DOWNLOADING;
		list->info.error.clear();
		list->downloadStarted = GET_TICK();
	}

	fire(HublistManagerListener::ListUpdated(), list->info.id, false);
	if (isSelected(aUrl)) {
		fire(HublistManagerListener::DownloadStarting(), aUrl);
	}

	// The circular reference keeps the list until the download has finished
	list->download = make_unique<HttpDownload>(aUrl, [=, this] {
		tasks.addTask([=, this] { downloadComplete(list); });
	});
}

void HublistManager::downloadComplete(const HubListPtr& aList) noexcept {
	auto download = std::move(aList->download);
	if (!download) {
		return;
	}

	const auto& url = aList->info.url;
	string error;
	bool corrupted = false;
	if (download->buf.empty()) {
		error = download->status;
	} else {
		try {
			auto hubs = parseHubs(download->buf);

			WLock l(cs);
			aList->info.hubCount = hubs.size();
			aList->info.lastUpdate = GET_TIME();
			aList->hubs = std::move(hubs);
		} catch (const Exception& e) {
			error = e.getError();
			corrupted = true;
		}
	}

	if (error.empty()) {
		try {
			File f(getCachePath(url), File::WRITE, File::CREATE | File::TRUNCATE);
			f.write(download->buf);
		} catch (const FileException&) {}
	}

	{
		WLock l(cs);
		aList->info.state = error.empty() ? State::IDLE : State::FAILED;
		aList->info.error = error;
	}

	fire(HublistManagerListener::ListUpdated(), aList->info.id, error.empty());

	if (isSelected(url)) {
		if (error.empty()) {
			fire(HublistManagerListener::DownloadFinished(), url);
		} else {
			// Try the next one
			lastServer++;
			if (corrupted) {
				fire(HublistManagerListener::Corrupted(), url + ", " + error);
			} else {
				fire(HublistManagerListener::DownloadFailed(), error);
			}
		}
	}
}

// Selected list
bool HublistManager::isSelected(const string& aUrl) const noexcept {
	RLock l(cs);
	return publicListServer == aUrl;
}

HublistEntry::List HublistManager::getPublicHubs() const noexcept {
	RLock l(cs);
	const auto list = findListUnsafe(publicListServer);
	return list ? list->hubs : HublistEntry::List();
}

bool HublistManager::isDownloading() const noexcept {
	RLock l(cs);
	const auto list = findListUnsafe(publicListServer);
	return list && list->info.state == State::DOWNLOADING;
}

void HublistManager::setHubList(int aHubList) noexcept {
	lastServer = aHubList;
	refresh();
}

void HublistManager::refresh(bool forceDownload /* = false */) noexcept {
	const auto lists = getHubLists();
	if (lists.empty())
		return;

	const auto url = lists[lastServer % lists.size()];
	{
		WLock l(cs);
		publicListServer = url;
	}

	if (!isValidUrl(url)) {
		lastServer++;
		return;
	}

	loadList(url, forceDownload);
}

} // namespace dcpp
