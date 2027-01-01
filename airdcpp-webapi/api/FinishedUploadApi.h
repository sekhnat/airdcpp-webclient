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

#ifndef DCPLUSPLUS_DCPP_FINISHEDUPLOADAPI_H
#define DCPLUSPLUS_DCPP_FINISHEDUPLOADAPI_H

#ifdef HAVE_CORE_MODULES

#include <api/common/ListViewController.h>

#include <airdcpp/core/header/typedefs.h>
#include <airdcpp/modules/FinishedManagerListener.h>


namespace webserver {
	class FinishedUploadApi : public SubscribableApiModule, private FinishedManagerListener {
	public:
		explicit FinishedUploadApi(Session* aSession);
		~FinishedUploadApi() override;
	private:
		static const PropertyList properties;
		static const PropertyItemHandler<FinishedItemPtr> propertyHandler;

		enum Properties {
			PROP_TOKEN = -1,
			PROP_NAME,
			PROP_PATH,
			PROP_TYPE,
			PROP_USER,
			PROP_HUBS,
			PROP_SIZE,
			PROP_SPEED,
			PROP_TIME_FINISHED,
			PROP_LAST
		};

		static json serializeProperty(const FinishedItemPtr& aItem, int aPropertyName) noexcept;
		static int compareItems(const FinishedItemPtr& a, const FinishedItemPtr& b, int aPropertyName) noexcept;
		static std::string getStringInfo(const FinishedItemPtr& aItem, int aPropertyName) noexcept;
		static double getNumericInfo(const FinishedItemPtr& aItem, int aPropertyName) noexcept;

		api_return handleGetItems(ApiRequest& aRequest);
		api_return handleClear(ApiRequest& aRequest);
		api_return handleRemoveItem(ApiRequest& aRequest);

		void on(FinishedManagerListener::AddedUl, const FinishedItemPtr& aItem) noexcept override;
		void on(FinishedManagerListener::RemovedUl, const FinishedItemPtr& aItem) noexcept override;
		void on(FinishedManagerListener::ClearedUl) noexcept override;

		using FinishedUploadView = ListViewController<FinishedItemPtr, PROP_LAST>;
		FinishedUploadView view;
	};
}

#endif // HAVE_CORE_MODULES

#endif
