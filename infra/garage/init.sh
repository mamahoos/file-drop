#!/bin/sh
set -eu

i=0
while [ "$i" -lt 40 ]; do
  if /garage status >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 2
done

NODE_ID="$(/garage node id -q | cut -c1-16)"
if ! /garage layout show 2>/dev/null | grep -q "$NODE_ID"; then
  /garage layout assign -z dc1 -c 1G "$NODE_ID"
  /garage layout apply --version 1 || true
fi

if ! /garage bucket list 2>/dev/null | grep -q "${GARAGE_BUCKET}"; then
  /garage bucket create "${GARAGE_BUCKET}"
fi

/garage key import -n fus-app "${GARAGE_KEY_ID}" "${GARAGE_SECRET}" 2>/dev/null || true
/garage bucket allow --read --write --owner "${GARAGE_BUCKET}" --key "${GARAGE_KEY_ID}" || true
echo "garage init done"
