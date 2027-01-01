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

#ifndef DCPLUSPLUS_DCPP_HUBLIST_MANAGER_H
#define DCPLUSPLUS_DCPP_HUBLIST_MANAGER_H

#include <airdcpp/forward.h>

#include "HublistManagerListener.h"
#include "HublistEntry.h"

#include <airdcpp/connection/http/HttpDownload.h>
#include <airdcpp/core/Singleton.h>
#include <airdcpp/core/Speaker.h>
#include <airdcpp/core/queue/DispatcherQueue.h>
#include <airdcpp/core/thread/CriticalSection.h>

#include <atomic>


namespace dcpp {

	/**
	* Several lists can be loaded at the same time. Downloads and files are handled in the task thread of the manager.
	*
	* The functions using a selected list are for clients that show a single list at a time.
	*/
	class HublistManager : public Speaker<HublistManagerListener>, public Singleton<HublistManager>
	{
	public:
		enum class State {
			IDLE,
			DOWNLOADING,
			FAILED,
		};

		struct ListInfo {
			// Stays the same until the list is removed or the application is closed
			int id = 0;

			string url;
			State state = State::IDLE;

			// Error from the last download
			string error;

			// 0 if the list hasn't been downloaded
			time_t lastUpdate = 0;
			size_t hubCount = 0;
		};

		HublistManager();
		~HublistManager() override;

		// All configured lists
		vector<ListInfo> getLists() noexcept;
		optional<ListInfo> getList(int aId) noexcept;
		HublistEntry::List getHubs(int aId) const noexcept;

		// Only HTTP/HTTPS addresses are supported
		static bool isValidUrl(const string& aUrl) noexcept;
		void setHubLists(const StringList& aUrls) noexcept;
		void resetHubLists() noexcept;

		// Use the cached list if it's not older than the maximum age (0 = use it always), download it otherwise
		void loadList(const string& aUrl, bool aForceDownload, time_t aMaxAge = 0) noexcept;

		static constexpr size_t MAX_HUBS = 50000;


		// Selected list
		StringList getHubLists() noexcept;
		void setHubList(int aHubList) noexcept;
		int getSelectedHubList() const noexcept { return lastServer; }
		void refresh(bool forceDownload = false) noexcept;
		HublistEntry::List getPublicHubs() const noexcept;
		bool isDownloading() const noexcept;
	private:
		struct HubList {
			ListInfo info;
			HublistEntry::List hubs;

			// Used only by the task thread
			unique_ptr<HttpDownload> download;
			uint64_t downloadStarted = 0;
		};
		using HubListPtr = shared_ptr<HubList>;

		static string getHublistPath() noexcept;
		static string getCachePath(const string& aUrl) noexcept;

		// Throws on errors
		static HublistEntry::List parseHubs(const string& aData);

		HubListPtr getListUnsafe(const string& aUrl) noexcept;
		HubListPtr findListUnsafe(const string& aUrl) const noexcept;
		bool isSelected(const string& aUrl) const noexcept;

		void loadListImpl(const string& aUrl, bool aForceDownload, time_t aMaxAge) noexcept;
		bool loadCache(const HubListPtr& aList) noexcept;
		void downloadComplete(const HubListPtr& aList) noexcept;

		mutable SharedMutex cs;
		unordered_map<string, HubListPtr> hubLists;
		int listIdCounter = 0;

		string publicListServer;
		std::atomic<int> lastServer = 0;

		DispatcherQueue tasks;
	};

} // namespace dcpp

#endif // !defined(FAVORITE_MANAGER_H)