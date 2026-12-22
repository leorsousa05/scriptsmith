import { expect, test } from "bun:test";
import { parseHash, pick } from "../web/src/lib/route";

test("addresses become routes; other hashes are ignored", () => {
  expect(parseHash("")).toEqual({ page: "overview" });
  expect(parseHash("#scripts")).toEqual({ page: "scripts" });
  expect(parseHash("#script/global/a-b/2.0")).toEqual({ page: "script", key: "global/a-b", node: "2.0" });
  expect(parseHash("#script/project/a")).toEqual({ page: "script", key: "project/a", node: "0" });
  expect(parseHash("#main")).toBeNull();
});

test("a node id picks a step, a failure, or falls back to the first", () => {
  const steps = [{ kind: "read" as const, title: "R", note: "", start: 2, end: 4, stops: [{ line: 4, reason: "no file" }] }];
  expect(pick(steps, "0")).toMatchObject({ id: "0", from: 2, to: 4 });
  expect(pick(steps, "0.0")).toMatchObject({ id: "0.0", kind: "stop", note: "no file", from: 4 });
  expect(pick(steps, "9")).toMatchObject({ id: "0", title: "R" });
});
