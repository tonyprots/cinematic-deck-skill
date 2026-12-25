#!/bin/bash
# Runs a measurement alone: see slot.sh.
QUIET=1 exec "$(dirname "$0")/slot.sh" "$@"
