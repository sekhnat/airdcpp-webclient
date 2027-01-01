/*
* Copyright (C) 2011-2024 AirDC++ Project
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

#ifndef DCPLUSPLUS_DCPP_RSSAPI_H
#define DCPLUSPLUS_DCPP_RSSAPI_H

#ifdef HAVE_CORE_MODULES

#include <api/AutoSearchUtils.h>
#include <api/RssUtils.h>

#include <api/common/ListViewController.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/modules/AutoSearchManagerListener.h>
#include <airdcpp/queue/QueueManagerListener.h>


namespace webserver {
	class RssApi : public SubscribableApiModule, private RSSManagerListener, private AutoSearchManagerListener, private QueueManagerListener {
	public:
		explicit RssApi(Session* aSession);
		~RssApi() override;
	private:
		api_return handleGetFeeds(ApiRequest& aRequest);
		api_return handleAddFeed(ApiRequest& aRequest);
		api_return handleGetFeed(ApiRequest& aRequest);
		api_return handleUpdateFeed(ApiRequest& aRequest);
		api_return handleRemoveFeed(ApiRequest& aRequest);

		api_return handleRefreshFeed(ApiRequest& aRequest);
		api_return handleMatchFilters(ApiRequest& aRequest);
		api_return handleClearEntries(ApiRequest& aRequest);

		api_return handleGetEntries(ApiRequest& aRequest);
		api_return handleGetFeedEntries(ApiRequest& aRequest);

		// Throws if there is no such feed
		static RSSPtr parseFeedParam(ApiRequest& aRequest);

		// Updates the properties that exist in the JSON (and adds new feeds)
		static void updateFeed(RSSPtr& aFeed, const json& aJson, bool aIsNew);

		static vector<RSSDataPtr> getEntries() noexcept;

		// Newest first
		static json serializeEntries(vector<RSSDataPtr>&& aEntries, int aMaxCount) noexcept;
		static json serializeFeed(const RSSPtr& aFeed) noexcept;

		void onFeedUpdated(const RSSPtr& aFeed) noexcept;

		// Queue or auto search has changed
		void onTitleUpdated(const string& aTitle, const PropertyIdSet& aUpdatedProperties) noexcept;

		void on(RSSManagerListener::RSSDataAdded, const RSSDataPtr& aData) noexcept override;
		void on(RSSManagerListener::RSSDataRemoved, const RSSDataPtr& aData) noexcept override;
		void on(RSSManagerListener::RSSDataCleared, const RSSPtr& aFeed) noexcept override;
		void on(RSSManagerListener::RSSFeedAdded, const RSSPtr& aFeed) noexcept override;
		void on(RSSManagerListener::RSSFeedRemoved, const RSSPtr& aFeed) noexcept override;
		void on(RSSManagerListener::RSSFeedChanged, const RSSPtr& aFeed) noexcept override;
		void on(RSSManagerListener::RSSFeedUpdated, const RSSPtr& aFeed) noexcept override;

		void on(AutoSearchManagerListener::ItemAdded, const AutoSearchPtr& aItem) noexcept override;
		void on(AutoSearchManagerListener::ItemRemoved, const AutoSearchPtr& aItem) noexcept override;

		void on(QueueManagerListener::BundleAdded, const BundlePtr& aBundle) noexcept override;
		void on(QueueManagerListener::BundleRemoved, const BundlePtr& aBundle) noexcept override;
		void on(QueueManagerListener::BundleStatusChanged, const BundlePtr& aBundle) noexcept override;

		using RssFeedView = ListViewController<RSSPtr, RssFeedUtils::PROP_LAST>;
		RssFeedView feedView;

		using RssEntryView = ListViewController<RSSDataPtr, RssEntryUtils::PROP_LAST>;
		RssEntryView entryView;
	};
}

#endif // HAVE_CORE_MODULES

#endif
