cmake_minimum_required(VERSION 3.16)

if(CMAKE_SOURCE_DIR STREQUAL CMAKE_CURRENT_SOURCE_DIR)
  project(airdcpp-webapi-tests LANGUAGES CXX)
  enable_testing()
endif()

add_executable(npm_version_test NpmVersionTest.cpp)
target_compile_features(npm_version_test PRIVATE cxx_std_20)
target_include_directories(npm_version_test PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/..")

if(TARGET nlohmann_json::nlohmann_json)
  target_link_libraries(npm_version_test PRIVATE nlohmann_json::nlohmann_json)
else()
  # Allow focused tests without the daemon's networking/database dependencies.
  find_path(NLOHMANN_JSON_INCLUDE_DIR nlohmann/json.hpp)
  if(NOT NLOHMANN_JSON_INCLUDE_DIR)
    message(FATAL_ERROR "nlohmann/json.hpp is required; set NLOHMANN_JSON_INCLUDE_DIR")
  endif()
  target_include_directories(npm_version_test PRIVATE "${NLOHMANN_JSON_INCLUDE_DIR}")
endif()

add_test(NAME npm_version_selection COMMAND npm_version_test)

# Requires the core library, not available when building only the focused tests
if(TARGET airdcpp)
  add_executable(dispatcher_queue_test DispatcherQueueTest.cpp)
  target_link_libraries(dispatcher_queue_test PRIVATE airdcpp)
  add_test(NAME dispatcher_queue COMMAND dispatcher_queue_test)

  add_executable(user_command_test UserCommandTest.cpp)
  target_link_libraries(user_command_test PRIVATE airdcpp)
  target_include_directories(user_command_test PRIVATE "$<TARGET_PROPERTY:airdcpp,SOURCE_DIR>/airdcpp")
  add_test(NAME user_commands COMMAND user_command_test)

  # Uses the setting definitions of the API
  find_package(ZLIB REQUIRED)
  add_executable(settings_test SettingsTest.cpp)
  target_link_libraries(settings_test PRIVATE airdcpp-webapi airdcpp ZLIB::ZLIB)
  add_test(NAME settings COMMAND settings_test)

  add_executable(server_test ServerTest.cpp)
  target_link_libraries(server_test PRIVATE airdcpp-webapi airdcpp)
  add_test(NAME server COMMAND server_test)

  set_tests_properties(dispatcher_queue user_commands settings server PROPERTIES TIMEOUT 60)

  if(BUILD_CORE_MODULES)
    add_executable(auto_search_test AutoSearchTest.cpp)
    target_link_libraries(auto_search_test PRIVATE airdcpp)
    target_include_directories(auto_search_test PRIVATE "$<TARGET_PROPERTY:airdcpp,SOURCE_DIR>/airdcpp")
    add_test(NAME auto_search COMMAND auto_search_test)

    add_executable(module_test ModuleTest.cpp)
    target_link_libraries(module_test PRIVATE airdcpp)
    target_include_directories(module_test PRIVATE "$<TARGET_PROPERTY:airdcpp,SOURCE_DIR>/airdcpp")
    add_test(NAME modules COMMAND module_test)

    set_tests_properties(auto_search modules PROPERTIES TIMEOUT 60)
  endif()
endif()
