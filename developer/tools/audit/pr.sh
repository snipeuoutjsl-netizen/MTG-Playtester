#!/bin/bash
cd /home/claude/mtg-playtester && node developer/build-src.js >/dev/null && cd developer/tests && python3 inject.py >/dev/null && NODE_PATH=/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules timeout 300 node -r /home/claude/tools/pwchrome.js /tmp/probe.js "$1" 2>&1 | tail -60
