#!/bin/bash
# Run the face API and the web app; if either exits, stop the container.
cd /app/face-api
uvicorn main:app --host 127.0.0.1 --port 8001 &
API_PID=$!

cd /app/browser/server
node src/index.js &
APP_PID=$!

trap 'kill $API_PID $APP_PID 2>/dev/null' TERM INT

wait -n
STATUS=$?
kill $API_PID $APP_PID 2>/dev/null
exit $STATUS
