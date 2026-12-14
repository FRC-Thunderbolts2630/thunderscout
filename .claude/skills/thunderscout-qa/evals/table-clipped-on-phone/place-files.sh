#!/usr/bin/env bash
set -eu
git apply --whitespace=nowarn "$(dirname "$0")/files/change.patch"
