
/*
* Copyright (C) 2012-2024 AirDC++ Project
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

#include "AutoSearchManager.h"
#include "RSSManager.h"

#include <airdcpp/connection/http/HttpConnection.h>
#include <airdcpp/events/LogManager.h>
#include <airdcpp/util/PathUtil.h>
#include <airdcpp/share/ShareManager.h>
#include <airdcpp/queue/QueueManager.h>
#include <airdcpp/search/SearchTypes.h>
#include <airdcpp/hub/ClientManager.h>

#include <airdcpp/core/io/xml/SimpleXML.h>
#include <airdcpp/core/io/xml/SimpleXMLReader.h>
#include <airdcpp/core/io/stream/Streams.h>

#include <boost/algorithm/string/trim.hpp>
#include <boost/date_time/posix_time/posix_time.hpp>
#include <boost/regex.hpp>

namespace dcpp {

#define CONFIG_NAME "RSS.xml"
#define CONFIG_DIR AppUtil::PATH_USER_CONFIG
#define DATABASE_DIR AppUtil::getPath(CONFIG_DIR) + "RSS" PATH_SEPARATOR_STR
#define DATABASE_VERSION "1"

// Entries are removed when they haven't been in the feed for this time (the filters would handle them as new ones if they were removed earlier)
#define ENTRY_RETENTION_SECONDS (3 * 24 * 60 * 60)

// Unfinished downloads are replaced after this time
#define DOWNLOAD_TIMEOUT_TICKS (10 * 60 * 1000)

static string getDatabasePath(const RSSPtr& aFeed) noexcept {
	return DATABASE_DIR + "RSSDataBase" + Util::toString(aFeed->getToken()) + ".xml";
}

RSSManager::RSSManager() : tasks(true) {
	File::ensureDirectory(DATABASE_DIR);
}

RSSManager::~RSSManager()
{
	TimerManager::getInstance()->removeListener(this);

	// Downloads are handled only in the task thread
	Semaphore s;
	tasks.addTask([&] {
		Lock l(cs);
		for (const auto& feed : rssList) {
			feed->rssDownload.reset();
			feed->getFeedData().clear(); // The entries have a reference to the feed
		}

		s.signal();
	});

	s.wait();
}

void RSSManager::clearRSSData(const RSSPtr& aFeed) noexcept {
	
	{
		Lock l(cs);
		aFeed->getFeedData().clear(); 
		aFeed->setDirty(true);
	}
	fire(RSSManagerListener::RSSDataCleared(), aFeed);

}

RSSPtr RSSManager::getFeedByName(const string& aName) const noexcept {
	Lock l(cs);
	auto r = find_if(rssList.begin(), rssList.end(), [aName](const RSSPtr& a) { return aName == a->getFeedName(); });
	if (r != rssList.end())
		return *r;

	return nullptr;
}

RSSPtr RSSManager::getFeedByUrl(const string& aUrl) const noexcept {
	Lock l(cs);
	auto r = find_if(rssList.begin(), rssList.end(), [aUrl](const RSSPtr& a) { return aUrl == a->getUrl(); });
	if (r != rssList.end())
		return *r;

	return nullptr;
}

RSSPtr RSSManager::getFeedByToken(int aToken) const noexcept {
	Lock l(cs);
	auto r = find_if(rssList.begin(), rssList.end(), [aToken](const RSSPtr& a) { return aToken == a->getToken(); });
	if (r != rssList.end())
		return *r;

	return nullptr;
}


vector<RSSPtr> RSSManager::getFeeds() const noexcept {
	Lock l(cs);
	return rssList;
}

vector<RSSDataPtr> RSSManager::getFeedEntries(const RSSPtr& aFeed) const noexcept {
	vector<RSSDataPtr> ret;

	Lock l(cs);
	ranges::copy(aFeed->getFeedData() | views::values, back_inserter(ret));
	return ret;
}

vector<RSSDataPtr> RSSManager::getEntriesByTitle(const string& aTitle) const noexcept {
	vector<RSSDataPtr> ret;

	Lock l(cs);
	for (const auto& feed : rssList) {
		if (auto i = feed->getFeedData().find(aTitle); i != feed->getFeedData().end()) {
			ret.push_back(i->second);
		}
	}

	return ret;
}

time_t RSSData::parseDate(const string& aDate) noexcept {
	// Wed, 02 Oct 2002 13:00:00 +0200
	static const boost::regex rssReg(R"(^\s*(?:[a-z]+,?\s+)?(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4}|\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([a-z]{1,5}|[+-]\d{4})?\s*$)", boost::regex::icase);

	// 2003-12-13T18:30:02.25+01:00
	static const boost::regex atomReg(R"(^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?\s*$)", boost::regex::icase);

	static const string months = "janfebmaraprmayjunjulaugsepoctnovdec";
	static const map<string, int> zoneHours = {
		{ "est", -5 }, { "edt", -4 }, { "cst", -6 }, { "cdt", -5 }, { "mst", -7 }, { "mdt", -6 }, { "pst", -8 }, { "pdt", -7 }
	};

	try {
		const auto toInt = [](const auto& aMatch) { return aMatch.matched ? Util::toInt(aMatch.str()) : 0; };

		boost::smatch m;
		int year, month, day;
		if (boost::regex_match(aDate, m, rssReg)) {
			const auto monthPos = months.find(Text::toLower(m[2].str()));
			if (monthPos == string::npos || monthPos % 3 != 0) {
				return 0;
			}

			day = toInt(m[1]);
			month = static_cast<int>(monthPos / 3) + 1;
			year = toInt(m[3]);
			if (year < 100) {
				year += year < 70 ? 2000 : 1900;
			}
		} else if (boost::regex_match(aDate, m, atomReg)) {
			year = toInt(m[1]);
			month = toInt(m[2]);
			day = toInt(m[3]);
		} else {
			return 0;
		}

		const auto hour = toInt(m[4]), minute = toInt(m[5]), second = toInt(m[6]);
		if (hour > 23 || minute > 59 || second > 60) {
			return 0;
		}

		// Time zone
		auto offsetMinutes = 0;
		const auto zone = Text::toLower(m[7].str());
		if (!zone.empty() && (zone[0] == '+' || zone[0] == '-')) {
			offsetMinutes = Util::toInt(zone.substr(1, 2)) * 60 + Util::toInt(zone.substr(zone.length() - 2));
			if (zone[0] == '-') {
				offsetMinutes = -offsetMinutes;
			}
		} else if (auto i = zoneHours.find(zone); i != zoneHours.end()) {
			offsetMinutes = i->second * 60;
		}

		// Throws if the date is invalid
		using namespace boost::posix_time;
		const auto time = ptime(
			boost::gregorian::date(static_cast<unsigned short>(year), static_cast<unsigned short>(month), static_cast<unsigned short>(day)),
			hours(hour) + minutes(minute - offsetMinutes) + seconds(second)
		);

		return to_time_t(time);
	} catch (const std::exception&) {
		return 0;
	}
}

void RSSManager::parseAtomFeed(SimpleXML& xml, const RSSPtr& aFeed) {
	xml.stepIn();
		while (xml.findChild("entry")) {
			xml.stepIn();
			bool newdata = false;
			string title;
			string link;
			string date;

			if (xml.findChild("link")) {
				link = xml.getChildAttrib("href");
			}
			xml.resetCurrentChild();
			if (xml.findChild("title")) {
				title = xml.getChildData();
				newdata = checkTitle(aFeed, title);
			}
			xml.resetCurrentChild();
			if (xml.findChild("updated"))
				date = xml.getChildData();

			if (newdata) {
				addData(title, link, date, aFeed);
			}

			xml.resetCurrentChild();
			xml.stepOut();
		}
	xml.stepOut();
}

void RSSManager::parseRSSFeed(SimpleXML& xml, const RSSPtr& aFeed) {
	xml.stepIn();
	if (xml.findChild("channel")) {
		xml.stepIn();
		while (xml.findChild("item")) {
			xml.stepIn();
			bool newdata = false;
			string title;
			string link;
			string date;
			if (xml.findChild("title")) {
				title = xml.getChildData();
				newdata = checkTitle(aFeed, title);
			}
			xml.resetCurrentChild();

			if (newdata) {
				if (xml.findChild("link")) {
					link = xml.getChildData();
					//temp fix for some urls
					if (strncmp(link.c_str(), "//", 2) == 0)
						link = "https:" + link;
				}

				xml.resetCurrentChild();
				if (xml.findChild("pubDate"))
					date = xml.getChildData();

				addData(title, link, date, aFeed);
				xml.resetCurrentChild();
			}

			xml.stepOut();
		}
		xml.stepOut();
	}
	xml.stepOut();
}

void RSSManager::downloadComplete(const RSSPtr& aFeed) noexcept {
	auto download = std::move(aFeed->rssDownload);
	if (!download || getFeedByToken(aFeed->getToken()) != aFeed) {
		// Removed
		return;
	}

	string error;
	if (download->buf.empty()) {
		error = download->status;
	} else {
		try {
			SimpleXML xml;
			xml.fromXML(download->buf);

			auto supported = false;
			if(xml.findChild("rss")) {
				supported = true;
				parseRSSFeed(xml, aFeed);
			}
			xml.resetCurrentChild();
			if (xml.findChild("feed")) {
				supported = true;
				parseAtomFeed(xml, aFeed);
			}

			if (supported) {
				removeOldData(aFeed);
			} else {
				error = "RSS or Atom feed was not found";
			}
		} catch(const Exception& e) {
			error = e.getError();
		}

		if (!error.empty()) {
			Lock l(cs);
			error = STRING_F(ERROR_UPDATING_FEED, aFeed->getUrl()) + " : " + error;
		}
	}

	if (!error.empty()) {
		log(error, LogMessage::SEV_ERROR);
	}

	{
		Lock l(cs);
		aFeed->setLastError(error);
	}

	fire(RSSManagerListener::RSSFeedUpdated(), aFeed);
}


void RSSManager::log(const string& aMsg, LogMessage::Severity aSeverity) noexcept {
	LogManager::getInstance()->message(aMsg, aSeverity, STRING(RSS_FEEDS));
}

bool RSSManager::checkTitle(const RSSPtr& aFeed, string& aTitle) {
	if (aTitle.empty())
		return false;
	boost::algorithm::trim_if(aTitle, boost::is_space() || boost::is_any_of("\r\n"));
	Lock l(cs);
	auto i = aFeed->getFeedData().find(aTitle);
	if (i == aFeed->getFeedData().end()) {
		return true;
	}

	i->second->setLastSeen(GET_TIME());
	aFeed->setDirty(true);
	return false;
}

void RSSManager::removeOldData(const RSSPtr& aFeed) noexcept {
	vector<RSSDataPtr> removed;

	{
		Lock l(cs);
		auto& entries = aFeed->getFeedData();
		for (const auto& data : entries | views::values) {
			if (data->getLastSeen() + ENTRY_RETENTION_SECONDS < GET_TIME()) {
				removed.push_back(data);
			}
		}

		for (const auto& data : removed) {
			entries.erase(data->getTitle());
			aFeed->setDirty(true);
		}
	}

	for (const auto& data : removed) {
		fire(RSSManagerListener::RSSDataRemoved(), data);
	}
}

void RSSManager::addData(const string& aTitle, const string& aLink, const string& aDate, const RSSPtr& aFeed) {
	if (matchRemoveFilters(aFeed, aTitle)) {
		return;
	}

	auto data = make_shared<RSSData>(aTitle, aLink, aDate, aFeed);
	{
		Lock l(cs);
		aFeed->getFeedData().emplace(data->getTitle(), data);
		aFeed->setDirty(true);
	}

	fire(RSSManagerListener::RSSDataAdded(), data);
	matchFilters(aFeed, data);
}

void RSSManager::matchFilters(const RSSPtr& aFeed) {
	if (aFeed) {
		vector<RSSDataPtr> entries;
		{
			Lock l(cs);
			ranges::copy(aFeed->getFeedData() | views::values, back_inserter(entries));
		}

		ranges::for_each(entries, [&](const RSSDataPtr& data) { matchFilters(aFeed, data); });
	}
}

bool RSSManager::matchRemoveFilters(const RSSPtr& aFeed, const string& aTitle) const noexcept {
	Lock l(cs);
	return ranges::any_of(aFeed->getRssFilterList(), [&](const RSSFilter& aFilter) {
		return aFilter.getFilterAction() == RSSFilter::REMOVE && aFilter.match(aTitle);
	});
}

void RSSManager::matchFilters(const RSSPtr& aFeed, const RSSDataPtr& aData) {
	
	//Match remove filters first, so it works kind of as a skiplist also
	if (matchRemoveFilters(aFeed, aData->getTitle())) {
		tasks.addTask([=, this] { removeFeedData(aFeed, aData); });
		return;
	}

	optional<RSSFilter> filter;
	{
		Lock l(cs);
		const auto& filters = aFeed->getRssFilterList();
		auto i = ranges::find_if(filters, [&](const RSSFilter& aFilter) { return aFilter.match(aData->getTitle()); });
		if (i == filters.end()) {
			return;
		}

		//One match is enough
		filter = *i;
	}

	// The lock must not be held here as the other managers and the listeners have their own ones
	if (filter->skipDupes) {
		if (ShareManager::getInstance()->getAdcDirectoryDupe(aData->getTitle(), 0) != DUPE_NONE)
			return;
		if (QueueManager::getInstance()->getAdcDirectoryDupe(aData->getTitle(), 0) != DUPE_NONE)
			return;
	}

	addAutoSearchItem(*filter, aData);
}

bool RSSManager::addAutoSearchItem(const RSSFilter& aFilter, const RSSDataPtr& aData) noexcept {
	if (!AutoSearchManager::getInstance()->validateAutoSearchStr(aData->getTitle())) {
		return false;
	}

	time_t expireTime = aFilter.getExpireDays() > 0 ? GET_TIME() + aFilter.getExpireDays() * 24 * 60 * 60 : 0;

	AutoSearchPtr as = std::make_shared<AutoSearch>(aFilter.getFilterAction() == RSSFilter::DOWNLOAD, aData->getTitle(), SEARCH_TYPE_DIRECTORY, AutoSearch::ACTION_DOWNLOAD, true, aFilter.getDownloadTarget(),
		aFilter.getAsExactMatch() ? StringMatch::EXACT : StringMatch::PARTIAL, Util::emptyString, Util::emptyString, expireTime, true, true, false, Util::emptyString, AutoSearch::RSS_DOWNLOAD, false);

	//format time params, befora adding to autosearch, so we can use RSS date for folder
	if(aFilter.getFormatTimeParams())
		as->setTarget(Util::formatTime(aFilter.getDownloadTarget(), GET_TIME()));

	as->setGroup(aFilter.getAutosearchGroup());

	/*
	a hack, try to avoid growing autosearch list, allow adding max 5 items to internal searchqueue directly... will result in ~2 minute searchqueue time.
	Hopefylly most of these will get hits so we dont need to search them again.
	*/
	bool search = (aFilter.getFilterAction() == RSSFilter::DOWNLOAD) && ClientManager::getInstance()->getMaxSearchQueueSize() < 5;
	AutoSearchManager::getInstance()->addAutoSearch(as, search, false);
	return true;
}

void RSSManager::updateFeedItem(RSSPtr& aFeed, const string& aUrl, const string& aName, int aUpdateInterval, bool aEnable) noexcept {
	bool added = false;
	{
		Lock l(cs);
		aFeed->setUrl(aUrl);
		aFeed->setFeedName(aName);
		aFeed->setUpdateInterval(aUpdateInterval);
		aFeed->setEnable(aEnable);

		auto r = find_if(rssList.begin(), rssList.end(), [aFeed](const RSSPtr& a) { return aFeed->getToken() == a->getToken(); });
		if (r == rssList.end()) {
			added = true;
			rssList.emplace_back(aFeed);
		}
	}

	if(added)
		fire(RSSManagerListener::RSSFeedAdded(), aFeed);
	else
		fire(RSSManagerListener::RSSFeedChanged(), aFeed);

}

void RSSManager::updateFilterList(const RSSPtr& aFeed, vector<RSSFilter>& aNewList) {
	Lock l(cs);
	aFeed->rssFilterList = aNewList;
	for_each(aFeed->rssFilterList.begin(), aFeed->rssFilterList.end(), [&](RSSFilter& i) { i.prepare(); });
}

void RSSManager::enableFeedUpdate(const RSSPtr& aFeed, bool enable) noexcept {
	{
		Lock l(cs);
		aFeed->setEnable(enable);
	}

	fire(RSSManagerListener::RSSFeedChanged(), aFeed);
}

void RSSManager::removeFeedItem(const RSSPtr& aFeed) noexcept {
	{
		Lock l(cs);
		auto [first, last] = ranges::remove_if(rssList, [aFeed](const RSSPtr& a) { return aFeed->getToken() == a->getToken(); });
		rssList.erase(first, last);
	}

	fire(RSSManagerListener::RSSFeedRemoved(), aFeed);

	// The entries have a reference to the feed
	Lock l(cs);
	aFeed->getFeedData().clear();
	File::deleteFile(getDatabasePath(aFeed));
}

void RSSManager::renameAutoSearchGroup(const string& aName, const string& aNewName) noexcept {
	Lock l(cs);
	for (const auto& feed : rssList) {
		for (auto& filter : feed->getRssFilterList()) {
			if (filter.getAutosearchGroup() == aName) {
				filter.setAutosearchGroup(aNewName);
			}
		}
	}
}

void RSSManager::removeFeedData(const RSSPtr& aFeed, const RSSDataPtr& aData) {
	{
		Lock l(cs);
		if (!aFeed->getFeedData().erase(aData->getTitle())) {
			return;
		}

		aFeed->setDirty(true);
	}

	fire(RSSManagerListener::RSSDataRemoved(), aData);
}

void RSSManager::downloadFeed(const RSSPtr& aFeed, bool verbose/*false*/) noexcept {
	if (!aFeed)
		return;

	tasks.addTask([=, this] {
		if (aFeed->rssDownload && aFeed->downloadStarted + DOWNLOAD_TIMEOUT_TICKS > GET_TICK()) {
			// Updating already
			return;
		}

		string url;
		{
			Lock l(cs);
			url = aFeed->getUrl();
		}

		if(verbose)
			log(STRING(UPDATING) + " " + url, LogMessage::SEV_INFO);

		// The circular reference keeps the feed until the download has finished, even if it's removed
		aFeed->downloadStarted = GET_TICK();
		aFeed->rssDownload = make_unique<HttpDownload>(url, [=, this] {
			tasks.addTask([=, this] { downloadComplete(aFeed); });
		});
	});

	//Lets resort the list to get a better chance for all other items to update and not end up updating the same one.
	Lock l(cs);
	aFeed->setLastUpdate(GET_TIME());
	sort(rssList.begin(), rssList.end(), [](const RSSPtr& a, const RSSPtr& b) { return a->getLastUpdate() < b->getLastUpdate(); });
}

RSSPtr RSSManager::getUpdateItem() const noexcept {
	for (auto i : rssList) {
		if (i->allowUpdate())
			return i;
	}
	return nullptr;
}


void RSSManager::on(TimerManagerListener::Second, uint64_t aTick) noexcept {
	Lock l(cs);
	if (rssList.empty())
		return;

	if (nextUpdate < aTick) {
		downloadFeed(getUpdateItem());
		nextUpdate = GET_TICK() + 1 * 60 * 1000; //Minute between item updates for now, TODO: handle intervals smartly :)
	} else if ((lastXmlSave + 15000) < aTick) {
		for_each(rssList.begin(), rssList.end(), [&](RSSPtr r) { if (r->getDirty()) tasks.addTask([=, this] { savedatabase(r); }); });
		lastXmlSave = aTick;
	}
}

class RSSLoader : public SimpleXMLReader::CallBack {
public:
	RSSLoader(){ }
	~RSSLoader() { }
	void startTag(const string& aName, StringPairList& attribs, bool) {
		if (aName == "Data") {
			int version = Util::toInt(getAttrib(attribs, "Version", 0));
			if (version == 0 || version > Util::toInt(DATABASE_VERSION))
				throw Exception("Non-supported RSS database version");
			
			const string& token = getAttrib(attribs, "Token", 1);
			aFeed = RSSManager::getInstance()->getFeedByToken(Util::toInt(token));
			if (!aFeed)
				throw Exception("No Feed associated with data");
			
		} else if (aName == "item") {
			const string& title = getAttrib(attribs, "title", 0);
			const string& link = getAttrib(attribs, "link", 1);
			const string& pubdate = getAttrib(attribs, "pubdate", 2);
			const string& dateadded = getAttrib(attribs, "dateadded", 3);
			const string& lastseen = getAttrib(attribs, "lastseen", 4);

			Lock l(RSSManager::getInstance()->getCS());
			auto rd = make_shared<RSSData>(title, link, pubdate, aFeed, Util::toInt64(dateadded));
			if (!lastseen.empty()) {
				rd->setLastSeen(Util::toInt64(lastseen));
			}

			aFeed->getFeedData().emplace(rd->getTitle(), rd);
		}
	}

private:
	RSSPtr aFeed;
};

void RSSManager::load() {
	SettingsManager::loadSettingFile(CONFIG_DIR, CONFIG_NAME, [this](SimpleXML& xml) {
		if (xml.findChild("RSS")) {
			xml.stepIn();

			while (xml.findChild("Settings"))
			{
				auto feed = std::make_shared<RSS>(xml.getChildAttrib("Url"),
					xml.getChildAttrib("Name"),
					xml.getBoolChildAttrib("Enable"),
					Util::toInt64(xml.getChildAttrib("LastUpdate")),
					xml.getIntChildAttrib("UpdateInterval"),
					xml.getIntChildAttrib("Token"));
				xml.stepIn();

				loadFilters(xml, feed->rssFilterList);

				xml.resetCurrentChild();
				xml.stepOut();

				Lock l(cs);
				for_each(feed->rssFilterList.begin(), feed->rssFilterList.end(), [&](RSSFilter& i) { i.prepare(); });
				rssList.emplace_back(feed);
			}
			xml.resetCurrentChild();
			xml.stepOut();
		}
	});

	try {
		StringList fileList = File::findFiles(DATABASE_DIR, "RSSDataBase*", File::TYPE_FILE);
		parallel_for_each(fileList.begin(), fileList.end(), [&](const string& path) {
			if (PathUtil::getFileExt(path) == ".xml") {
				try {
					RSSLoader loader;

					File f(path, File::READ, File::OPEN, File::BUFFER_SEQUENTIAL, true);
					SimpleXMLReader(&loader).parse(f);
				}
				catch (const Exception& e) {
					log(e.getError(), LogMessage::SEV_INFO);
					File::deleteFile(path);
				}
			}
		});
	} catch (...) { }

	nextUpdate = GET_TICK() + 120 * 1000; //start after 120 seconds
	TimerManager::getInstance()->addListener(this);

}

void RSSManager::loadFilters(SimpleXML& xml, vector<RSSFilter>& aList) {
	if (xml.findChild("Filters")) {
		xml.stepIn();
		while (xml.findChild("Filter")) {
			aList.emplace_back(
				xml.getChildAttrib("FilterPattern"),
				xml.getChildAttrib("DownloadTarget"),
				Util::toInt(xml.getChildAttrib("Method", "1")),
				xml.getChildAttrib("AutoSearchGroup"),
				xml.getBoolChildAttrib("SkipDupes"),
				Util::toInt(xml.getChildAttrib("FilterAction", "0")),
				Util::toInt(xml.getChildAttrib("ExpireDays", "3")),
				xml.getBoolChildAttrib("FormatTimeParams"),
				Util::toInt(xml.getChildAttrib("AsExactMatch", "1")) > 0); // SoporEDIT
		}
		xml.stepOut();
	}
}

void RSSManager::save(bool aSaveDatabase/*false*/) {
	SimpleXML xml;
	xml.addTag("RSS");
	xml.stepIn();
	Lock l(cs);
	vector<RSSPtr> saveList;
	for (auto r : rssList) {
		xml.addTag("Settings");
		xml.addChildAttrib("Url", r->getUrl());
		xml.addChildAttrib("Name", r->getFeedName());
		xml.addChildAttrib("Enable", r->getEnable());
		xml.addChildAttrib("LastUpdate", Util::toString(r->getLastUpdate()));
		xml.addChildAttrib("UpdateInterval", Util::toString(r->getUpdateInterval()));
		xml.addChildAttrib("Token", Util::toString(r->getToken()));
		
		xml.stepIn();
		saveFilters(xml, r->getRssFilterList());
		xml.stepOut();
		if (aSaveDatabase && r->getDirty())
			saveList.push_back(r);
	}
	xml.stepOut();
	SettingsManager::saveSettingFile(xml, CONFIG_DIR, CONFIG_NAME);
	for_each(saveList.begin(), saveList.end(), [&](RSSPtr r) { savedatabase(r); });

}

void RSSManager::saveFilters(SimpleXML& aXml, const vector<RSSFilter>& aList) {
	if (!aList.empty()) {
		aXml.addTag("Filters");
		aXml.stepIn();
		for (auto f : aList) {
			aXml.addTag("Filter");
			aXml.addChildAttrib("FilterPattern", f.getFilterPattern());
			aXml.addChildAttrib("DownloadTarget", f.getDownloadTarget());
			aXml.addChildAttrib("Method", f.getMethod());
			aXml.addChildAttrib("AutoSearchGroup", f.getAutosearchGroup());
			aXml.addChildAttrib("SkipDupes", f.skipDupes);
			aXml.addChildAttrib("FilterAction", f.getFilterAction());
			aXml.addChildAttrib("ExpireDays", f.getExpireDays());
			aXml.addChildAttrib("FormatTimeParams", f.getFormatTimeParams());
			aXml.addChildAttrib("AsExactMatch", f.getAsExactMatch()); // SoporEDIT
		}
		aXml.stepOut();
	}
}

#define LITERAL(n) n, sizeof(n)-1

void RSSManager::savedatabase(const RSSPtr& aFeed) {
	Lock l(cs);
	if (ranges::find(rssList, aFeed) == rssList.end()) {
		// Removed
		return;
	}

	aFeed->setDirty(false);

	string path = getDatabasePath(aFeed);
	try {
		{
			string indent, tmp;

			File ff(path + ".tmp", File::WRITE, File::TRUNCATE | File::CREATE, File::BUFFER_WRITE_THROUGH);
			BufferedOutputStream<false> xmlFile(&ff);

			xmlFile.write(SimpleXML::utf8Header);
			xmlFile.write(LITERAL("<Data Version=\"" DATABASE_VERSION));
			xmlFile.write(LITERAL("\" Token=\""));
			xmlFile.write(SimpleXML::escape(Util::toString(aFeed->getToken()), tmp, true));
			xmlFile.write(LITERAL("\">\r\n"));
			indent += '\t';

			for (const auto& r : aFeed->getFeedData() | views::values) {
				xmlFile.write(indent);
				xmlFile.write(LITERAL("<item title=\""));
				xmlFile.write(SimpleXML::escape(r->getTitle(), tmp, true));

				xmlFile.write(LITERAL("\" link=\""));
				xmlFile.write(SimpleXML::escape(r->getLink(), tmp, true));

				xmlFile.write(LITERAL("\" pubdate=\""));
				xmlFile.write(SimpleXML::escape(r->getPubDate(), tmp, true));

				xmlFile.write(LITERAL("\" dateadded=\""));
				xmlFile.write(SimpleXML::escape(Util::toString(r->getDateAdded()), tmp, true));

				xmlFile.write(LITERAL("\" lastseen=\""));
				xmlFile.write(SimpleXML::escape(Util::toString(r->getLastSeen()), tmp, true));

				xmlFile.write(LITERAL("\"/>\r\n"));
			}
			xmlFile.write(LITERAL("</Data>"));
		}

		File::deleteFile(path);
		File::renameFile(path + ".tmp", path);
	}
	catch (Exception& e) {
		log("Saving RSSDatabase failed: " + e.getError(), LogMessage::SEV_WARNING);
	}
	
}

}
