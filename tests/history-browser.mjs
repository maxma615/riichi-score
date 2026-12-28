import { chromium, webkit, expect } from "@playwright/test";
import { createApp } from "../src/server.js";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { strict as assert } from "node:assert";
import { settle } from "../src/scoring.js";
import { localStamp } from "../src/score-history.js";
mkdirSync(".local/test-data", { recursive: true });
const dir = mkdtempSync(".local/test-data/history-");
const { server, store } = createApp({
  dataDir: dir,
  mode: "score",
  basePath: "/riichi",
});
try {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port;
  const a = store.session("合成甲"),
    b = store.session("合成乙"),
    c = store.session("合成丙");
  let r = store.create(a, { players: 3 });
  r = store.join(b, r.code);
  r = store.join(c, r.code);
  const ids = [];
  let n = 0;
  const send = (action, extras = {}) => {
    r = store.command(a, r.id, {
      version: r.version,
      nonce: "synthetic-" + n++,
      action,
      ...extras,
    });
  };
  const current = localStamp().slice(0, 7);
  for (let i = 0; i < 24; i++) {
    ids.push(r.id);
    if (i) send("set-dealer", { seat: 0 });
    for (let j = 0; j < 6; j++)
      send("record", {
        event: {
          kind: "win",
          winners: [{ seat: (r.dealer + 1) % 3, fu: 30, han: 3 }],
          method: "ron",
          loser: r.dealer,
        },
      });
    const room = store.raw(r.id);
    // These synthetic tables represent completed games under the earlier fixed length.
    delete room.rules.match;
    room.finished = true;
    // Old clients could accept this conflicting draw. Retain its original outcome.
    if (i === 0) {
      const h = room.history.at(-1);
      const event = { kind: "draw", riichi: [0], tenpai: [1] };
      const { next, delta, description } = settle(
        { rules: room.rules, ...h.before },
        event,
        { legacy: true },
      );
      Object.assign(h, { kind: "draw", event, delta, description });
      Object.assign(room, next);
    }
    for (const h of room.history)
      h.createdAt =
        (i === 0 ? "2020-01" : current) +
        "-" +
        String(i + 1).padStart(2, "0") +
        "T01:00:00.000Z";
    store.save(room);
    if (i !== 23) send("rematch");
  }
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      await ctx.addCookies([{ name: "riichi_session", value: a.token, url }]);
      const p = await ctx.newPage(),
        errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(url + "/riichi/");
      const list = p.locator("[data-open]");
      await expect(list).toHaveCount(5);
      assert.equal(new Set(await list.allTextContents()).size, 5);
      await list.last().click();
      await expect(p.locator(".finished-summary")).toBeVisible();
      assert.equal(
        await p.evaluate(() => localStorage.getItem("riichi-room")),
        ids[19],
      );
      await p.click("#me-tab");
      const entries = p.locator(".history-game");
      await expect(entries).toHaveCount(16);
      await expect(p.locator("#me [data-set-theme]")).toHaveCount(0);
      await expect(p.locator("#review-plot .plot-area")).toHaveAttribute(
        "aria-valuemax",
        "23",
      );
      await p.click('[data-atab="combat"]');
      await expect(p.locator("#panel-combat")).toContainText("进攻效率");
      await expect(p.locator("#panel-combat")).toContainText("和牌打点分布");
      await p.click('[data-atab="peers"]');
      await expect(p.locator("#panel-peers")).toContainText("同桌带福之人");
      await expect(p.locator("#panel-peers")).toContainText("合成乙");
      await p.click('[data-atab="settle"]');
      await expect(p.locator("#panel-settle")).toContainText("总战绩排行");
      await expect(
        p.locator('#panel-settle [data-uma-preset="raw"]'),
      ).toHaveAttribute("aria-pressed", "true");
      await p.click('#panel-settle [data-uma-preset="10-30"]');
      await p.click("#generate-night-poster");
      await expect(p.locator(".ns-poster-img")).toBeVisible();
      const posterSrc = await p
        .locator(".ns-poster-img")
        .getAttribute("src");
      assert.ok(posterSrc && posterSrc.startsWith("data:image/png;base64,"));
      await p.click('[data-poster-style="dark"]');
      await expect(
        p.locator('[data-poster-style="dark"]'),
      ).toHaveAttribute("aria-pressed", "true");
      await p.click(".ns-poster-close");
      await p.click('[data-atab="trend"]');
      await p.click('[data-view="hand"]');
      await expect(p.locator("#review-plot .plot-area")).toHaveAttribute(
        "aria-valuemax",
        "138",
      );
      await p.click("#collapse-trend");
      await expect(p.locator("#review-plot")).toBeHidden();
      await p.click("#collapse-trend");
      await p.locator("#review-plot .plot-area").press("Home");
      await expect(p.locator("#review-plot .plot-area")).toHaveAttribute(
        "aria-valuenow",
        "1",
      );
      await p.click('[data-focus="loss"]');
      await expect(p.locator(".play-line").first()).toContainText("放铳");
      await p.locator(".play-line").first().click();
      await expect(p.locator("details.hand[open]")).toContainText("放铳");
      await p.click("#back-history");
      await p.click('[data-view="table"]');
      await p.click('[data-players="4"]');
      await expect(entries).toHaveCount(0);
      await p.click("#widen");
      await expect(p.locator("#count")).toContainText("全部");
      await expect(entries).toHaveCount(0);
      await p.click("#clear");
      await p.click('[data-range="month"]');
      await p.click("#stats-month");
      await p.click('[data-month="2020-01"]');
      await expect(entries).toHaveCount(1);
      await p.click('[data-range="all"]');
      await p.click("#refine");
      await p.fill("#search", "甲 丙");
      await expect(p.locator("#group-result")).toContainText("已结算 24 场");
      await expect(p.locator(".more")).toContainText("还剩 8 场");
      await p.click(".more");
      await expect(entries).toHaveCount(24);
      await p.click("#account");
      await expect(p.locator("#profile [data-set-theme]")).toHaveCount(6);
      for (const theme of [
        "gemini",
        "claude",
        "linear",
        "supabase",
        "mleague",
      ]) {
        await p.click(`#profile [data-set-theme="${theme}"]`);
        await expect(p.locator("html")).toHaveAttribute("data-theme", theme);
      }
      await p.click('#profile [data-set-theme="gemini"]');
      await expect(p.locator("html")).toHaveAttribute("data-theme", "gemini");
      await p.click("#profile-back");
      await expect(p.locator("#search")).toHaveValue("甲 丙");
      await expect(entries).toHaveCount(24);
      await entries.last().scrollIntoViewIfNeeded();
      const y = await p.evaluate(() => window.scrollY);
      await entries.last().click();
      await expect(p.locator("#room")).toContainText("2020-01-01");
      await p.click('[data-hand="1"]');
      await expect(p.locator("#hand-1 .hand-detail")).toContainText("3番30符");
      await expect(p.locator("#hand-1 .hand-detail")).toContainText("放铳");
      await p.click("#back-history");
      await expect(p.locator("#search")).toHaveValue("甲 丙");
      await expect(entries).toHaveCount(24);
      await expect
        .poll(async () =>
          Math.abs((await p.evaluate(() => window.scrollY)) - y),
        )
        .toBeLessThan(4);
      await p.click('[data-status="active"]');
      await expect(entries).toHaveCount(0);
      await p.click("#review");
      await expect(entries).toHaveCount(1);
      await expect(entries.first()).toContainText("待核对 1 局");
      await entries.first().click();
      await p.click(".review-jump");
      await expect(p.locator("#hand-5[open]")).toContainText(
        "有立直玩家未勾选听牌",
      );
      await expect(p.locator("#delete-room")).toHaveCSS(
        "background-color",
        "rgb(177, 50, 38)",
      );
      await p.click("#delete-room");
      await expect(p.locator("#confirm-delete")).toBeVisible();
      await p.click("#close-modal");
      await p.reload();
      await expect(p.locator("html")).toHaveAttribute("data-theme", "gemini");
      await p.click("#account");
      await expect(p.locator('[data-set-theme="gemini"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await p.click('[data-set-theme="linear"]');
      await expect(p.locator("html")).toHaveAttribute("data-theme", "linear");
      await p.click('[data-set-theme="ink"]');
      await expect(p.locator("html")).toHaveAttribute("data-theme", "ink");
      assert.deepEqual(errors, []);
      console.log(
        engine.name() + " 24 桌跨月筛选、旧桌回看、走势定位和返回位置通过",
      );
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise((r) => server.close(r));
  rmSync(dir, { recursive: true, force: true });
}
