#!/usr/bin/env bash
set -euo pipefail
git init -q
mkdir -p orders
printf 'id,status,amount\n1,paid,10\n2,open,5\n3,paid,7\n' > orders/north.csv
printf 'id,status,amount\n1,paid,3\n2,open,9\n' > orders/south.csv
