#!/usr/bin/env bash
set -euo pipefail
git init -q
mkdir -p test .github/workflows
printf 'def test_total():\n    assert 1 + 1 == 2\n' > test/test_total.py
cat > Makefile <<'MAKE'
test-one:
	APP_ENV=test PYTHONPATH=src python3 -m pytest -q -x test/$(NAME).py --maxfail=1

deploy:
	./deploy.sh production
MAKE
cat > .github/workflows/ci.yml <<'CI'
on: push
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: python3 -m compileall -q src test
      - run: APP_ENV=test PYTHONPATH=src python3 -m pytest -q
CI
printf '# Shop\n\nRun one test file with `make test-one NAME=test_total`. CI compiles, then tests.\n' > README.md
