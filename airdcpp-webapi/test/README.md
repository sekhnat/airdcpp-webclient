# Version selection tests

The `npm_version_selection` CTest test calls the same selector used by
`NpmRepository`. It requires C++20 and nlohmann/json, but does not access the
registry, install extensions, or start the daemon.

It is included in the normal build unless `BUILD_TESTING=OFF`:

```sh
cmake --build build --target npm_version_test
ctest --test-dir build --output-on-failure -R npm_version_selection
```

To run only these tests without the daemon's other dependencies:

```sh
cmake -S airdcpp-webapi/test -B build-tests
cmake --build build-tests
ctest --test-dir build-tests --output-on-failure
```

If nlohmann/json is not in a system include directory, pass
`-DNLOHMANN_JSON_INCLUDE_DIR=/path/to/include` (the directory containing
`nlohmann/json.hpp`). Use the same JSON dependency as the application.

The tests cover numeric minor/patch/prerelease transitions, fresh installation,
stable/prerelease filters, same-major upgrades, the highest major notification,
equal precedence, and strict semver 1.0.1 parsing. Build metadata does not trigger
reinstallation; arbitrary prerelease labels obey the same installation filters.
The migration tests also cover case-sensitive identifiers, wider numeric
components, leading-zero rejection, and the parser's input limit. Each selection case
is serialized in both key orders before parsing. Invalid version keys propagate
errors, including keys that the old early return did not visit.

These are selector tests; they do not exercise HTTP callbacks, translated log
messages, downloading, or installation.

# Dispatcher queue tests

The `dispatcher_queue` CTest test checks that `DispatcherQueue` releases its tasks
and the stop function, including when the stop function holds the last reference to
the object that owns the queue (as with filelists). It requires the core library and
is included only when building the whole project:

```sh
cmake --build build --target dispatcher_queue_test
ctest --test-dir build --output-on-failure -R dispatcher_queue
```

# User command tests

The `user_commands` CTest test checks reordering of saved hub user commands, that hubs
can't remove the saved ones, and that commands can be added from several threads. It
also requires the core library:

```sh
cmake --build build --target user_command_test
ctest --test-dir build --output-on-failure -R user_commands
```

# Auto search tests

The `auto_search` CTest test checks the search times, expiry, number delay, groups and
saving of auto searches, and that the listeners can read the items while they are being
changed by several threads. It also checks that saved RSS entries aren't removed by their
age. It requires the core library built with the optional modules and uses a temporary
config directory:

```sh
cmake --build build --target auto_search_test
ctest --test-dir build --output-on-failure -R auto_search
```

# Module tests

The `modules` CTest test checks filelist rules (ADL search), including matching several
lists while the rules are being edited, loading of saved hub lists and the limit of
finished uploads. The requirements are the same as with the auto search tests:

```sh
cmake --build build --target module_test
ctest --test-dir build --output-on-failure -R modules
```
