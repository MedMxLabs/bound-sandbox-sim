#!/bin/sh
# Serve the simulation locally: open http://localhost:8777/
cd "$(dirname "$0")/.." && python3 -m http.server 8777
