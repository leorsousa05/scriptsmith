import { expect, test } from "bun:test";
import { signature } from "../src/signature";

const same = (a: string, b: string) => {
  expect(signature(a)).not.toBeNull();
  expect(signature(a)).toBe(signature(b));
};

test("same shape with different values matches", () => {
  same(`curl -s -H "A: 1" https://a.io/x | jq .items`, `curl -s -H "A: 2" https://b.io/y | jq .rows`);
  same(`python3 -c 'print(1)'`, `python3 -c 'print("two")'`);
  same(`TOKEN=abc ./deploy.sh --env dev --tag v1`, `TOKEN=xyz ./deploy.sh --env prod --tag v2`);
  same("python3 <<'EOF'\nprint(1); x && y\nEOF", "python3 <<'EOF'\nprint(2)\nEOF");
  same("docker build -t a . 2>&1 && docker push a", "docker build -t b .  &&  docker push b > out.log");
});

test("trivial and git bookkeeping commands are not counted", () => {
  for (const command of [
    "ls -la", "cd /tmp && ls", "git status", "cat a.txt | grep x", "bun test", "bun test > out.log 2>&1",
    `echo "a && b; c | d"`, "git add -A && git commit -m x && git push", "",
  ]) {
    expect({ command, signature: signature(command) }).toEqual({ command, signature: null });
  }
});

test("different subcommands do not match", () => {
  expect(signature("docker build -t a . && docker push a")).not.toBe(signature("docker build -t a . && docker run a"));
});

test("quoted separators do not create steps", () => {
  expect(signature(`jq "a && b; c | d" f.json`)).toBeNull();
});

test("unrelated inline scripts do not match", () => {
  const heredoc = (body: string) => signature(`python3 - <<EOF\n${body}\nEOF`);
  expect(heredoc("print(1)")).not.toBe(heredoc("import os\nos.listdir()"));
  expect(signature(`python3 -c 'print(1)'`)).not.toBe(signature(`python3 -c 'import os'`));
  expect(signature("bash <<EOF\nmake build\nEOF")).not.toBe(signature("bash <<EOF\nterraform plan\nEOF"));
});

test("inline scripts with the same imports and calls match across values", () => {
  same(`python3 - <<EOF\nimport csv\nrows = csv.reader(open("a.csv"))\nEOF`,
    `python3 - <<EOF\nimport csv\ndata = csv.reader(open("b(1).csv"))  # other()\nEOF`);
});
