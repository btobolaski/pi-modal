import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import {
  createEventBus,
  SessionManager,
  type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import modal from "./index.ts";
import {
  captureConsole,
  nativeFixture,
  query,
  savedChoices,
} from "./test-helpers.ts";
test("query is silent before initialization and rejects malformed/wrong-session requests", async (t) => {
  const bus = createEventBus();
  // SAFETY: initialization only registers hooks/command/query; session-bound API methods are never called.
  modal({
    events: bus,
    on: () => () => {},
    registerCommand: () => {},
    registerFlag: () => {},
  } as unknown as ExtensionAPI);
  let responses = 0;
  bus.emit("pi-modal:query", {
    sessionId: "not-initialized",
    respond: () => responses++,
  });
  assert.equal(responses, 0);
  const f = await nativeFixture(t);
  const id = f.sm.getSessionId();
  assert.equal(query(f, "wrong-session"), undefined);
  for (const request of [
    null,
    { sessionId: id },
    Object.assign([], { sessionId: id, respond: () => responses++ }),
  ])
    f.bus.emit("pi-modal:query", request);
  assert.equal(responses, 0);
});
const writeDataMode = (agentDir: string, id: string, mapping: string) =>
  writeFile(
    join(agentDir, "modes", `${id}.md`),
    `---\nreplace_mode: Append\ndata: ${mapping}\n---\n${id}\n`,
  );

test("ready snapshots expose data only when the selected mode declares it", async (t) => {
  const f = await nativeFixture(t);
  await writeDataMode(f.agentDir, "populated", '{"example/style": "brief"}');
  await writeDataMode(f.agentDir, "empty", "{}");
  for (const [id, pairs] of [
    ["populated", [["example/style", "brief"]]],
    ["empty", []],
    ["none", undefined],
  ] as const) {
    await f.session.prompt(`/mode ${id}`);
    const snapshot = query(f)!;
    assert.equal(snapshot.ready, true);
    assert.equal(snapshot.id, id);
    assert.deepEqual(
      Object.keys(snapshot).sort(),
      pairs ? ["data", "id", "ready", "sessionId"] : ["id", "ready", "sessionId"],
    );
    if (pairs) assert.deepEqual(Object.entries(snapshot.data!), pairs);
  }
});
test("query copies are frozen and detached across consumers and concurrent sessions", async (t) => {
  const f = await nativeFixture(t);
  const auto = query(f)!;
  assert.deepEqual(Object.keys(auto).sort(), ["id", "ready", "sessionId"]);
  assert.equal(Object.isFrozen(auto), true);
  assert.equal(Reflect.set(auto, "id", "corrupt"), false);
  assert.notEqual(query(f), auto);
  assert.deepEqual(query(f), auto);
  await writeDataMode(f.agentDir, "A", '{"__proto__": "literal", style: brief}');
  await writeDataMode(f.agentDir, "B", "{style: detailed}");
  await f.session.prompt("/mode A");
  const other = await f.open(SessionManager.inMemory(f.cwd));
  await other.session.prompt("/mode B");
  const a = query(f)!;
  assert.equal(a.id, "A");
  assert.equal(a.ready, true);
  assert.equal(a.data?.["__proto__"], "literal");
  assert.equal(a.data?.["toString"], undefined);
  assert.equal(a.data?.style, "brief");
  assert.equal(Reflect.set(a.data!, "style", "corrupt"), false);
  const aAgain = query(f)!;
  const b = query(other)!;
  assert.equal(aAgain.ready, true);
  assert.equal(aAgain.data?.style, "brief");
  assert.equal(b.id, "B");
  assert.equal(b.ready, true);
  assert.equal(b.data?.style, "detailed");
  assert.equal(query(other, f.sm.getSessionId()), undefined);
  assert.equal(auto.id, "auto");
});
test("switching modes replaces the selected data instead of merging it", async (t) => {
  const f = await nativeFixture(t);
  await writeDataMode(f.agentDir, "A", "{old: value, style: brief}");
  await writeDataMode(f.agentDir, "B", "{style: detailed}");
  await f.session.prompt("/mode A");
  const a = query(f)!;
  assert.equal(a.ready, true);
  assert.equal(a.data?.old, "value");
  await f.session.prompt("/mode B");
  const b = query(f)!;
  assert.equal(b.id, "B");
  assert.equal(b.ready, true);
  assert.deepEqual(Object.entries(b.data!), [["style", "detailed"]]);
});
test("reload replaces query listeners and shutdown disposes them without mutating old snapshots", async (t) => {
  captureConsole(t, "error");
  const f = await nativeFixture(t);
  const id = f.sm.getSessionId();
  await writeDataMode(f.agentDir, "A", "{style: brief}");
  await f.session.prompt("/mode A");
  const a = query(f)!;
  assert.equal(a.ready, true);
  assert.equal(a.data?.style, "brief");
  assert.deepEqual(savedChoices(f.sm).map((entry) => entry.data), [{ id: "A" }]);

  await writeDataMode(f.agentDir, "A", "{style: detailed}");
  await f.session.reload();
  let responses = 0;
  f.bus.emit("pi-modal:query", { sessionId: id, respond: () => responses++ });
  assert.equal(responses, 1);
  const fresh = query(f)!;
  assert.equal(fresh.id, a.id);
  assert.equal(fresh.ready, true);
  assert.equal(fresh.data?.style, "detailed");
  assert.equal(a.data?.style, "brief");
  await rm(join(f.agentDir, "modes/A.md"));
  await f.session.reload();
  const unavailable = query(f)!;
  assert.deepEqual(Object.keys(unavailable).sort(), [
    "id",
    "ready",
    "reason",
    "sessionId",
  ]);
  assert.equal(unavailable.ready, false);
  assert.ok(unavailable.reason?.length);
  assert.equal(a.ready, true);
  await f.session.extensionRunner.emit({
    type: "session_shutdown",
    reason: "quit",
  });
  assert.equal(query(f), undefined);
  assert.equal(a.id, "A");
});
test("README query consumer runs unchanged and exposes only the documented snapshot", async (t) => {
  const readme = await readFile(
    new URL("./README.md", import.meta.url),
    "utf8",
  );
  const code = readme.match(/```typescript\n([\s\S]*?)\n```/)![1];
  const directory = await mkdtemp(join(tmpdir(), "pi-modal-consumer-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "selected-mode.ts");
  await writeFile(path, code);
  const consumer = (await import(pathToFileURL(path).href)).default;
  const output = captureConsole(t, "info");
  captureConsole(t, "error");
  const f = await nativeFixture(t, [consumer]);
  await f.session.prompt("/selected-mode");
  const [autoSnapshot, autoStyle] = output.at(-1)!.split("\n");
  assert.deepEqual(JSON.parse(autoSnapshot), {
    sessionId: f.sm.getSessionId(),
    id: "auto",
    ready: true,
  });
  assert.equal(autoStyle, "Style: default");
  for (const style of ["brief", ""]) {
    await writeDataMode(
      f.agentDir,
      "configured",
      JSON.stringify({ "example/style": style }),
    );
    await f.session.prompt("/mode configured");
    await f.session.prompt("/selected-mode");
    const [configuredSnapshot, configuredStyle] = output.at(-1)!.split("\n");
    assert.deepEqual(JSON.parse(configuredSnapshot), {
      sessionId: f.sm.getSessionId(),
      id: "configured",
      ready: true,
      data: { "example/style": style },
    });
    assert.equal(configuredStyle, `Style: ${style}`);
  }
  f.sm.appendCustomEntry("pi-modal:mode", { id: "review" });
  await f.session.extensionRunner.emit({
    type: "session_tree",
    oldLeafId: null,
    newLeafId: f.sm.getLeafId(),
    fromExtension: false,
  });
  await f.session.prompt("/selected-mode");
  const unavailable = JSON.parse(output.at(-1)!);
  assert.deepEqual(Object.keys(unavailable).sort(), [
    "id",
    "ready",
    "reason",
    "sessionId",
  ]);
  assert.equal(unavailable.ready, false);
  assert.equal(unavailable.id, "review");
  assert.match(unavailable.reason, /\/mode auto/);
  await f.session.extensionRunner.emit({
    type: "session_shutdown",
    reason: "quit",
  });
  await f.session.prompt("/selected-mode");
  assert.equal(output.at(-1), "Mode unavailable: no response");
});
