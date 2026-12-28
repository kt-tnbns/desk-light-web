#!/bin/sh
# Builds the online demo into _site: the real page plus a simulated board.
set -e
cd "$(dirname "$0")/.."
rm -rf _site
cp -R public _site
cp demo/mock.js _site/
awk '/<script src="scene.js">/ { print "<script src=\"mock.js\"></script>"; found = 1 } { print } END { exit !found }' public/index.html > _site/index.html
