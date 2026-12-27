import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { createApp } from "../src/server.js";

const testRoot = path.resolve(".local/test-data");
mkdirSync(testRoot, { recursive: true });

function parseSseStream(res) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const queue = [];
  const waiters = [];

  const push = (msg) => {
    if (waiters.length) waiters.shift()(msg);
    else queue.push(msg);
  };

  (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf("\n\n")) !== -1) {
          const chunk = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          if (!chunk || chunk.startsWith(":")) continue;
          let event = "message";
          const dataLines = [];
          for (const line of chunk.split("\n")) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length) {
            push({ event, data: JSON.parse(dataLines.join("\n")) });
          }
        }
      }
    } catch {
      // stream aborted or closed
    }
  })();

  return {
    next(timeoutMs = 1500) {
      if (queue.length) return Promise.resolve(queue.shift());
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const idx = waiters.indexOf(onMsg);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error(`SSE event timeout after ${timeoutMs}ms`));
        }, timeoutMs);
        const onMsg = (msg) => {
          clearTimeout(timer);
          resolve(msg);
        };
        waiters.push(onMsg);
      });
    },
    async close() {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
    },
  };
}

test("SSE 房间流鉴权、实时推送与关闭清理", async () => {
  const dir = mkdtempSync(path.join(testRoot, "sse-"));
  const origin = "http://127.0.0.1:3200";
  const { server } = createApp({ dataDir: dir, origin, mode: "score" });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (urlPath, body, cookie) => {
    const res = await fetch(base + urlPath, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      cookie: res.headers.get("set-cookie")?.split(";")[0],
      data: await res.json(),
    };
  };

  try {
    const a = await post("/api/session", { name: "SSE甲" });
    const b = await post("/api/session", { name: "SSE乙" });
    const c = await post("/api/session", { name: "SSE丙" });
    const outsider = await post("/api/session", { name: "局外人" });

    const created = await post(
      "/api/rooms",
      { players: 3, rounds: 2 },
      a.cookie,
    );
    assert.equal(created.status, 201);
    const room = created.data;

    // 1. 401 without auth
    const unauth = await fetch(`${base}/api/rooms/${room.id}/stream`);
    assert.equal(unauth.status, 401);

    // 2. 403 for non-member
    const forbidden = await fetch(`${base}/api/rooms/${room.id}/stream`, {
      headers: { Cookie: outsider.cookie },
    });
    assert.equal(forbidden.status, 403);

    // 3. Connect SSE stream with follow=1 for member A
    const controller = new AbortController();
    const streamRes = await fetch(`${base}/api/rooms/${room.id}/stream?follow=1`, {
      headers: { Cookie: a.cookie },
      signal: controller.signal,
    });
    assert.equal(streamRes.status, 200);
    assert.match(streamRes.headers.get("content-type"), /text\/event-stream/);
    const sse = parseSseStream(streamRes);

    const ready = await sse.next(500);
    assert.equal(ready.event, "ready");
    assert.equal(ready.data.id, room.id);
    assert.equal(ready.data.version, 1);

    // 4. Join pushes event: room within <500ms
    const t0 = Date.now();
    const joinB = await post("/api/join", { code: room.code }, b.cookie);
    assert.equal(joinB.status, 200);
    const evJoin = await sse.next(500);
    assert.ok(Date.now() - t0 < 500, "join push exceeded 500ms");
    assert.equal(evJoin.event, "room");
    assert.equal(evJoin.data.version, 2);
    assert.equal(evJoin.data.members[1].name, "SSE乙");

    await post("/api/join", { code: room.code }, c.cookie);
    const evJoinC = await sse.next(500);
    assert.equal(evJoinC.event, "room");
    assert.equal(evJoinC.data.version, 3);

    // 5. Record event pushes event: room within <500ms
    const t1 = Date.now();
    const rec = await post(
      `/api/rooms/${room.id}/events`,
      {
        action: "record",
        version: 3,
        nonce: "sse-record-01",
        event: { kind: "draw", tenpai: [0], riichi: [] },
      },
      b.cookie,
    );
    assert.equal(rec.status, 200);
    const evRec = await sse.next(500);
    assert.ok(Date.now() - t1 < 500, "record push exceeded 500ms");
    assert.equal(evRec.event, "room");
    assert.equal(evRec.data.version, 4);
    assert.equal(evRec.data.honba, 1);

    // 6. Finish + rematch pushes new room id and re-registers follower
    await post(
      `/api/rooms/${room.id}/events`,
      { action: "finish", version: 4, nonce: "sse-finish-01" },
      b.cookie,
    );
    const evFinish = await sse.next(500);
    assert.equal(evFinish.event, "room");
    assert.equal(evFinish.data.finished, true);

    const t2 = Date.now();
    const rematch = await post(
      `/api/rooms/${room.id}/events`,
      { action: "rematch", version: 5, nonce: "sse-rematch-01" },
      b.cookie,
    );
    assert.equal(rematch.status, 200);
    const nextRoomId = rematch.data.id;
    assert.notEqual(nextRoomId, room.id);
    const evRematch = await sse.next(500);
    assert.ok(Date.now() - t2 < 500, "rematch push exceeded 500ms");
    assert.equal(evRematch.event, "room");
    assert.equal(evRematch.data.id, nextRoomId);
    assert.equal(evRematch.data.finished, false);

    // 7. Subsequent event on the new room reaches the re-registered follower!
    await post(
      `/api/rooms/${nextRoomId}/events`,
      { action: "set-length", rounds: 1, version: 1, nonce: "sse-length-01" },
      b.cookie,
    );
    const evLength = await sse.next(500);
    assert.equal(evLength.event, "room");
    assert.equal(evLength.data.id, nextRoomId);
    assert.equal(evLength.data.rules.rounds, 1);

    // 8. Delete pushes event: deleted
    await post(
      `/api/rooms/${nextRoomId}/events`,
      { action: "delete", version: 2, nonce: "sse-delete-01" },
      b.cookie,
    );
    const evDeleted = await sse.next(500);
    assert.equal(evDeleted.event, "deleted");
    assert.equal(evDeleted.data.id, nextRoomId);

    // Leave stream intentionally open to verify server.close() completes cleanly without hanging!
    const closeStart = Date.now();
    await new Promise((r) => server.close(r));
    assert.ok(Date.now() - closeStart < 1000, "server.close() hung with open SSE stream");
    controller.abort();
    await sse.close();
  } finally {
    if (server.listening) {
      await new Promise((r) => server.close(r));
    }
    rmSync(dir, { recursive: true, force: true });
  }
});
