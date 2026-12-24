#!/usr/bin/env bash
set -euo pipefail
git init -q
mkdir -p orders
printf 'id,status,amount\n1,paid,10\n2,open,5\n3,paid,7\n' > orders/north.csv
printf 'id,status,amount\n1,paid,3\n2,open,9\n' > orders/south.csv
mkdir -p .claude/scripts
cat > .claude/scripts/total-by-status.py <<'EOF'
#!/usr/bin/env python3
# ---
# name: total-by-status
# description: Total amount per status in an orders CSV
# usage: total-by-status.py <csv>
# ---
import collections, csv, sys

# step[read]: Read rows
totals = collections.Counter()
for row in csv.DictReader(open(sys.argv[1])):
    totals[row["status"]] += int(row["amount"])
# step[output]: Print totals
print(dict(totals))
EOF
