#!/bin/sh

# Build the Web UI from airdcpp-webui/

uiDir=./airdcpp-webui

if [ ! -f $uiDir/package.json ]; then
  echo "Web UI sources were not found from $uiDir"
  exit 1
fi

cd $uiDir || exit 1

# Skip the build if there are no changes after the previous one
# Local modifications are always built
stampFile=./node_modules/.airdcpp-build-version
version=$(git rev-parse HEAD:./ 2> /dev/null) # Changes only when the Web UI changes
if [ -n "$version" ] && [ -z "$(git status --porcelain .)" ] && [ -f ./dist/index.html ] && [ "$(cat $stampFile 2> /dev/null)" = "$version" ]; then
  echo "Web UI is up to date"
  exit 0
fi

echo "Building Web UI"
npm ci --loglevel=error && npm run build || exit 1

if [ -n "$version" ] && [ -z "$(git status --porcelain .)" ]; then
  echo "$version" > $stampFile
fi

echo "Web UI was built successfully"
