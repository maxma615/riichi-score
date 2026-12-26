import { chromium, webkit, expect } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import net from "node:net";
import path from "node:path";

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";
const testRoot = path.resolve(".local/test-data");
mkdirSync(testRoot, { recursive: true });
const out = path.resolve(".local/browser");
mkdirSync(out, { recursive: true });
const results = [];
for (const engine of [chromium, webkit])
  for (const mobile of [false, true])
    for (const basePath of ["", "/riichi"]) {
      const probe = net.createServer();
      await new Promise((r) => probe.listen(0, "127.0.0.1", r));
      const port = probe.address().port;
      await new Promise((r) => probe.close(r));
      const origin = `http://127.0.0.1:${port}`,
        dataDir = mkdtempSync(path.join(testRoot, "riichi-browser-synthetic-")),
        { server } = createApp({ dataDir, origin, basePath });
      await new Promise((r) => server.listen(port, "127.0.0.1", r));
      const entry = origin + basePath + "/";
      const browser = await engine.launch({ headless: true });
      const tag = `${engine.name()}-${mobile ? "mobile" : "desktop"}-${basePath ? "prefix" : "root"}`;
      try {
        const host = await browser.newContext({
            viewport: mobile
              ? { width: 390, height: 844 }
              : { width: 1440, height: 1000 },
            hasTouch: mobile,
          }),
          page = await host.newPage(),
          errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        let releaseSession;
        const sessionGate = new Promise((resolve) => { releaseSession = resolve; });
        await page.route("**/api/session", async (route) => {
          if (route.request().method() === "GET") await sessionGate;
          await route.continue();
        });
        await page.goto(entry, { waitUntil: "commit" });
        await page.locator("#entry").waitFor();
        await page.locator("#entry").evaluate((form) => { form.dataset.ruleDraftCheck = "pending"; });
        await page.locator("#name").fill("先填写的昵称");
        await page.locator('[data-entry-key="kiriage"]').click();
        await page.locator('[data-entry-key="kazoe"]').click();
        releaseSession();
        await expect(page.locator("#entry")).not.toHaveAttribute("data-rule-draft-check", "pending");
        await expect(page.locator("#name")).toHaveValue("先填写的昵称");
        await expect(page.locator('[data-entry-key="kiriage"]')).toHaveAttribute("aria-pressed","true");
        await expect(page.locator('[data-entry-key="kazoe"]')).toHaveAttribute("aria-pressed","false");
        await page.locator("#name").fill("");
        await page.locator('[data-entry-key="kiriage"]').click();
        await page.locator('[data-entry-key="kazoe"]').click();
        await expect(page.locator("#room")).toBeVisible();
        await page.locator('[data-entry-key="players"][data-entry-value="3"]').click();
        await expect(page.locator(".winds .wind-tile")).toHaveText(["東","南","西"]);
        await page.locator('[data-entry-key="players"][data-entry-value="4"]').click();
        await expect(page.locator(".winds .wind-tile")).toHaveText(["東","南","西","北"]);
        await expect(page.locator("#quick")).not.toBeVisible();
        assert.equal(
          await page.locator(".bottom-nav button").first().getAttribute("id"),
          "room-tab",
        );
        await page
          .getByRole("button", { name: "符番速查", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: "符番速查", exact: true }),
        ).toBeVisible();
        const bottomNav = page.getByRole("navigation", { name: "功能" });
        await expect(bottomNav).toBeVisible();
        const bounds = await bottomNav.boundingBox();
        assert.ok(bounds.y + bounds.height <= page.viewportSize().height + 1);
        if (mobile) {
          assert.ok(bounds.y >= page.viewportSize().height - 120);
          await expect(page.locator("#rail-toggle")).toBeHidden();
        } else {
          const toggle = page.locator("#rail-toggle");
          assert.equal(bounds.x, 0);
          assert.ok(bounds.width < 100);
          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          const expanded = await bottomNav.boundingBox();
          assert.ok(expanded.width > bounds.width);
          assert.ok(expanded.width <= (await page.locator("#quick").boundingBox()).x);
          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
        }
        await page.screenshot({
          path: path.join(out, `${tag}-bottom-nav.png`),
        });
        await expect(page.locator("#open-fu")).toHaveCount(0);
        await page.locator("#open-yaku").click();
        await page.locator("#yaku-query").fill("三色");
        await expect(page.locator(".yaku-item")).toHaveCount(2);
        await expect(
          page.locator(".yaku-item").filter({ hasText: "三色同顺" }),
        ).toContainText("副露 1番");
        await page.locator("#yaku-query").fill("");
        await page.locator('[data-group="役满"]').click();
        await expect(page.locator("#yaku-list")).toContainText("国士无双");
        await page.locator("#back-points").click();
        await expect(page.locator(".quick-context")).toBeVisible();
        const contextBounds = await page
          .locator(".quick-context")
          .boundingBox();
        const seatBounds = await page.locator(".lookup-switches").boundingBox();
        assert.ok(contextBounds.y < seatBounds.y);
        await page
          .getByRole("button", { name: "增加一本场", exact: true })
          .click();
        await expect(page.locator("#quick .result")).toContainText("1,300");
        await page
          .getByRole("button", { name: "减少一本场", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: "减少一本场", exact: true }),
        ).toBeDisabled();
        await expect(page.locator("#quick-honba")).toHaveCount(0);
        await expect(
          page.locator('.point-matrix [data-fu="20"][data-han="1"]'),
        ).toBeDisabled();
        await page
          .locator('.point-matrix [data-fu="40"][data-han="3"]')
          .click();
        await expect(page.locator("#quick .result")).toContainText("3番40符");
        await expect(page.locator("#quick .result")).toContainText("5,200");
        await expect(
          page.locator('.point-matrix [data-fu="40"][data-han="3"]'),
        ).toHaveAttribute("aria-pressed", "true");
        const matrixBounds = await page.locator(".point-matrix").boundingBox();
        assert.ok(matrixBounds.y < (mobile ? 540 : 600));
        await page
          .locator('.limit-matrix [data-han="5"][data-yakuman="0"]')
          .click();
        await expect(page.locator("#quick .result")).toContainText(
          "5番 · 满贯",
        );
        await expect(page.locator("#quick .result")).toContainText("8,000");
        await page.getByRole("button", { name: "庄家", exact: true }).click();
        await expect(page.locator("#quick .result")).toContainText("12,000");
        await page.getByRole("button", { name: "闲家", exact: true }).click();
        await page
          .locator('.point-matrix [data-fu="30"][data-han="1"]')
          .click();
        await page.getByRole("button", { name: "算符", exact: true }).click();
        await expect(page.locator(".fu-result")).toContainText("30符");
        const assertFuVisible = async () => {
          const result = await page.locator(".fu-result").boundingBox();
          const nav = await bottomNav.boundingBox();
          assert.ok(
            result.y >= 0 && result.y + result.height <= (mobile ? nav.y : page.viewportSize().height) && (mobile || result.x >= nav.x + nav.width),
            JSON.stringify({ tag, result, nav }),
          );
          const action = await page.locator("#use-fu").boundingBox();
          assert.ok(action.height >= 44);
        };
        await assertFuVisible();
        await page.click("#add-meld");
        await page.click("#reset-fu");
        await expect(page.locator(".fu-meld")).toHaveCount(0);
        await expect(page.locator(".fu-result")).toContainText("30符");
        await expect(page.locator("#fu")).toContainText("门前清荣和");
        await expect(
          page.getByRole("heading", { name: "听牌形", exact: true }),
        ).toBeVisible();
        await expect(page.locator("#fu")).not.toContainText("等待");
        await page
          .getByRole("button", { name: "自摸 +2符", exact: true })
          .click();
        await page
          .getByRole("button", { name: "添加刻子 / 杠子", exact: true })
          .click();
        await page.locator('[data-meld="0"][data-value="closedKan"]').click();
        await page.locator('[data-terminal="0"][data-value="true"]').click();
        await expect(page.locator(".fu-result")).toContainText("60符");
        await page.locator("#add-meld").scrollIntoViewIfNeeded();
        await assertFuVisible();
        await page.screenshot({
          path: path.join(out, `${tag}-compact-fu.png`),
        });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.getByRole("button", { name: "门前清", exact: true }).click();
        await page
          .getByRole("button", { name: "平和自摸 20符", exact: true })
          .click();
        await expect(page.locator(".fu-result")).toContainText("20符");
        await page
          .getByRole("button", { name: "用这个符数查点", exact: true })
          .click();
        await page
          .locator('.point-matrix [data-fu="30"][data-han="3"]')
          .click();
        await page.getByRole("button", { name: "荣和", exact: true }).click();
        await expect(
          page.getByRole("heading", {
            name: "5番及以上 · 满贯与役满",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole("row").filter({ hasText: "13番及以上" }),
        ).toContainText("32,000");
        await expect(
          page.getByRole("row").filter({ hasText: "5番" }),
        ).toContainText("8,000");
        await page
          .locator('.point-matrix [data-fu="30"][data-han="3"]')
          .click();
        await expect(page.locator("#quick .result")).toContainText("3,900");
        await page.getByRole("button", { name: "自摸", exact: true }).click();
        await expect(page.locator("#quick .result")).toContainText(
          "庄家付 2,000 点",
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.screenshot({
          path: path.join(out, `${tag}-quick.png`),
          fullPage: true,
        });
        await page
          .getByRole("button", { name: "线下牌桌", exact: true })
          .click();
        await page.locator("#name").fill("测试桌主");
        await page
          .getByRole("button", { name: "创建牌桌", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: /东1局/ }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "扫码入桌", exact: true })
          .click();
        await page.locator(".qr").waitFor();
        await expect(page.locator(".qr")).toBeVisible();
        await page.locator(".qr").evaluate((img) => img.decode());
        const png = PNG.sync.read(await page.locator(".qr").screenshot()),
          decoded = jsQR(
            new Uint8ClampedArray(png.data),
            png.width,
            png.height,
          );
        assert.ok(decoded);
        assert.match(
          decoded.data,
          new RegExp(
            `^${(origin + basePath).replaceAll(".", "\\.")}/\\?join=[a-f0-9]{32}$`,
          ),
        );
        await page.getByRole("button", { name: "关闭", exact: true }).click();
        const guest = await browser.newContext({
            viewport: { width: 390, height: 844 },
            hasTouch: true,
          }),
          other = await guest.newPage();
        await other.goto(decoded.data);
        await other.locator("#name").fill("测试南家");
        await other
          .getByRole("button", { name: "加入牌桌", exact: true })
          .click();
        await expect(other.getByRole("button", {name:"记一局",exact:true})).toBeDisabled();
        await page.reload();
        await expect(
          page.getByText("测试南家", { exact: false }).first(),
        ).toBeVisible();
        for (const [index, name] of [
          [0, "测试西家"],
          [0, "测试北家"],
        ]) {
          await page
            .getByRole("button", { name: "填写玩家", exact: true })
            .nth(index)
            .click();
          await page.locator("#player-name").fill(name);
          await page.getByRole("button", { name: "保存", exact: true }).click();
          await expect(page.locator("#modal")).not.toBeVisible();
        }
        await page.locator("#sort-seats").click();
        const pick = (i) => page.locator(`[data-swap="${i}"]`);
        await pick(0).click();
        await expect(page.locator("#save-seat-order")).toBeDisabled();
        await pick(3).click();
        await expect(pick(0)).toContainText("测试北家");
        await expect(pick(3)).toContainText("测试桌主");
        await page.locator("#reset-seats").click();
        await page.locator('[data-down="0"]').click();
        await expect(pick(1)).toContainText("测试桌主");
        await page.locator("#cancel-seats").click();
        await page.locator("#sort-seats").click();
        await expect(pick(0)).toContainText("测试桌主");
        const source=page.locator(".drag-seat").nth(0),dest=page.locator(".order-seat").nth(1);
        const from=await source.boundingBox(),to=await dest.boundingBox();
        await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
        await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:5});
        await expect(page.locator(".order-seat.dragging")).toHaveCount(1);
        assert.ok(await page.locator(".order-seat.dragging").evaluate(el=>Math.abs(new DOMMatrix(getComputedStyle(el).transform).m42)>20));
        await page.mouse.up();
        await expect(page.locator(".order-seat").first()).toContainText("测试南家");
        await page.locator('[data-up="1"]').click();
        await expect(page.locator(".order-seat").first()).toContainText("测试桌主");
        await page.locator("#save-seat-order").click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await page.getByRole("button",{name:"选择起庄玩家",exact:true}).click();
        await page.locator('[data-dealer="0"]').click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await page.locator("#sort-seats").click();
        await page.locator("#save-seat-order").click();
        await expect(page.locator("#record")).toBeEnabled();
        await other.reload();
        await expect(other.getByRole("button",{name:"记一局",exact:true})).toBeEnabled();
        await other.getByRole("button",{name:"记一局",exact:true}).click();
        await expect(other.locator("#record-form")).toBeVisible();
        await expect(page.locator(".round-status")).toContainText("首次坐庄");
        await page.getByRole("button", { name: "记一局", exact: true }).click();
        await expect(page.getByRole("heading",{name:"谁和牌了？"})).toBeVisible();
        await expect(page.locator("#record-form select")).toHaveCount(0);
        await expect(page.locator("#method-choice")).not.toBeVisible();
        await page.locator('[data-winner-seat="1"]').click();
        await page.locator('[data-winner-seat="2"]').click();
        await expect(page.locator('[data-method="tsumo"]')).toBeDisabled();
        await page.locator('[data-method="ron"]').click();
        await expect(page.locator('[data-loser-seat="1"]')).toBeDisabled();
        await expect(page.locator('[data-loser-seat="2"]')).toBeDisabled();
        await page.locator('[data-loser-seat="0"]').click();
        await expect(page.locator(".winner:visible")).toHaveCount(2);
        await page.locator('.winner[data-seat="1"] [data-han-step="1"]').click();
        await page.click('[data-result="draw"]');
        await page.click('[data-tenpai-seat="2"]');
        await page.click('[data-result="win"]');
        await expect(page.locator('.winner[data-seat="1"] .han')).toContainText("4 番");
        await page.click('[data-result="draw"]');
        await expect(page.locator('[data-tenpai-seat="2"]')).toHaveAttribute("aria-pressed","true");
        await page.click('[data-result="win"]');
        await page.click('[data-winner-seat="3"]');
        await expect(page.locator(".winner:visible")).toHaveCount(3);
        await page.click('[data-winner-seat="3"]');
        await expect(page.locator("#preview")).toContainText("本局收支");
        await page.screenshot({path:path.join(out,`${tag}-winner-picker.png`)});
        await page.locator('[data-winner-seat="1"]').click();
        await page.locator('[data-winner-seat="1"]').click();
        await expect(page.locator('.winner[data-seat="1"] .han')).toContainText("4 番");
        await page.locator('[data-winner-seat="1"]').click();
        await page.locator('[data-winner-seat="2"]').click();
        await page.locator('[data-winner-seat="0"]').click();
        await expect(page.locator("#winning-details")).not.toBeVisible();
        await page.locator('[data-method="tsumo"]').click();
        await expect(page.locator(".record-status")).toContainText("0 本场");
        await expect(
          page.locator("#record-fields input[type=number]"),
        ).toHaveCount(0);
        await expect(page.locator("#record-fields select.fu")).toHaveCount(0);
        await page
          .getByRole("button", { name: "增加一番", exact: true })
          .click();
        await expect(page.locator(".winner:visible .han")).toContainText("4 番");
        await page.locator('.winner:visible [data-fu-choice="40"]').click();
        await expect(page.locator('.winner:visible [data-fu-choice="40"]')).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        await expect(
          page
            .locator("#preview .payment-table tr")
            .filter({ hasText: "测试南家" }),
        ).toContainText("4,000");
        await page
          .getByRole("button", { name: "减少一番", exact: true })
          .click();
        await page.locator('.winner:visible [data-fu-choice="30"]').click();
        await expect(page.locator("#preview .payment-table")).toContainText(
          "基础点数",
        );
        await expect(page.locator("#preview .payment-table")).toContainText(
          "本场加点",
        );
        await expect(page.locator("#preview .next-round")).toContainText(
          "1 本场",
        );
        await page
          .getByRole("button", { name: "确认记分", exact: true })
          .click();
        await expect(page.locator(".round-status")).toContainText("连庄 1 次");
        await expect(
          page.getByRole("heading", { name: /东1局/ }),
        ).toBeVisible();
        await page.getByRole("button", { name: "记一局", exact: true }).click();
        await page.locator('[data-winner-seat="0"]').click();
        await page.locator('[data-method="tsumo"]').click();
        await expect(
          page
            .locator("#preview .payment-table tr")
            .filter({ hasText: "测试南家" }),
        ).toContainText("2,100");
        await expect(page.locator("#preview .next-round")).toContainText(
          "2 本场",
        );
        await page.locator("#preview .payment-table").scrollIntoViewIfNeeded();
        await expect(page.locator("#preview .payment-table")).toBeVisible();
        await page.screenshot({
          path: path.join(out, `${tag}-honba-payment.png`),
          fullPage: true,
        });
        await page
          .getByRole("button", { name: "确认记分", exact: true })
          .click();
        await expect(page.locator(".round-status")).toContainText("连庄 2 次");
        for (let i = 0; i < 2; i++) {
          await page
            .getByRole("button", { name: "撤回最近记录", exact: true })
            .click();
          await page.getByRole("button", { name: "确认撤回", exact: true }).click();
          await expect(page.locator("#modal")).not.toBeVisible();
        }
        await expect(page.locator(".round-status")).toContainText("首次坐庄");
        await page.getByRole("button", { name: "记一局", exact: true }).click();
        await page.locator('[data-winner-seat="1"]').click();
        await page.locator('[data-method="tsumo"]').click();
        await expect(
          page.locator("#preview .line").filter({ hasText: "测试南家" }),
        ).toContainText("+4,000");
        await page
          .getByRole("button", { name: "确认记分", exact: true })
          .click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await expect(
          page.getByRole("heading", { name: /东2局/ }),
        ).toBeVisible();
        await expect(page.locator(".seat").nth(1)).toContainText("29,000");
        await expect(page.locator(".score-grid .dealer .wind-tile")).toHaveText("東");
        await expect(page.locator(".score-grid .wind-tile")).toHaveText(["北","東","南","西"]);
        await other.reload();
        await expect(other.locator(".seat").nth(1)).toContainText("29,000");
        await page.getByRole("button", { name: "记一局", exact: true }).click();
        await page.locator('[data-winner-seat="0"]').click();
        await page.locator('[data-method="tsumo"]').click();
        const secondTab = await host.newPage();
        await secondTab.goto(entry);
        await secondTab
          .getByRole("button", { name: "记一局", exact: true })
          .click();
        await secondTab.locator('[data-result="abort"]').click();
        await secondTab
          .getByRole("button", { name: "确认记分", exact: true })
          .click();
        await expect(secondTab.locator("#modal")).not.toBeVisible();
        await page
          .getByRole("button", { name: "确认记分", exact: true })
          .click();
        await expect(page.locator("#modal-error")).toContainText("牌桌已更新");
        await expect(
          page.getByRole("button", { name: "确认记分", exact: true }),
        ).toBeDisabled();
        await page
          .getByRole("button", { name: "关闭并刷新牌桌", exact: true })
          .click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await secondTab.close();
        await page
          .getByRole("button", { name: "撤回最近记录", exact: true })
          .click();
        await page.getByRole("button", { name: "确认撤回", exact: true }).click();
        await expect(page.locator("#modal")).not.toBeVisible();

        await page
          .getByRole("button", { name: "撤回最近记录", exact: true })
          .click();
        await page.getByRole("button", { name: "确认撤回", exact: true }).click();
        await expect(
          page.getByRole("heading", { name: /东1局/ }),
        ).toBeVisible();
        await expect(page.locator(".seat").nth(1)).toContainText("25,000");
        await page.getByRole("button", { name: "记一局", exact: true }).click();
        await page.locator('[data-result="draw"]').click();
        await page.click(".nagashi summary");
        await page.click('[data-nagashi-seat="0"]');
        await expect(page.locator("#preview")).toContainText("流局满贯支付");
        await page.click('[data-nagashi-seat="0"]');
        await page.click('[data-result="abort"]');
        await expect(page.locator('[data-abort="四家立直"]')).toBeHidden();
        await expect(page.locator('#record-form [data-submit]')).toBeEnabled();
        await page.click('#abort-summary');
        await page.click('[data-abort="四杠流局"]');
        await expect(page.locator('#abort-summary')).toContainText("四杠流局");
        await page.click('#abort-summary');
        await page.click('[data-abort="四家立直"]');
        await expect(page.locator("#riichi-field")).toBeHidden();
        await expect(page.locator("#preview .line")).toHaveCount(4);
        await page.click('[data-result="draw"]');
        await page.locator('[data-tenpai-seat="0"]').click();
        await page.locator('[data-riichi-seat="1"]').click();
        await expect(page.locator("#preview")).toContainText("立直者须勾选听牌");
        await expect(page.locator("#record-form [data-submit]")).toBeDisabled();
        await page.locator('[data-tenpai-seat="1"]').click();
        await page
          .getByRole("button", { name: "确认记分", exact: true })
          .click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await expect(page.getByText(/供托 1 根/)).toBeVisible();
        await expect(page.locator(".seat").nth(0)).toContainText("26,500");
        await page.locator("#record").click();
        await page.locator('[data-riichi-seat="0"]').click();
        await page.locator('[data-result="chombo"]').click();
        await expect(page.locator("#riichi-field")).toBeHidden();
        await expect(page.locator("#record-form [data-submit]")).toBeDisabled();
        await page.locator('[data-offender="1"]').click();
        await expect(page.locator("#preview .payment-transfer")).toHaveCount(3);
        await expect(page.locator("#preview")).toContainText("-8,000");
        await expect(page.locator("#preview")).toContainText("原局重打");
        await page.locator("#record-form [data-submit]").click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await expect(page.locator(".seat").first()).toContainText("30,500");
        await expect(page.locator(".round-status")).toContainText("连庄 1 次");
        await expect(page.locator(".hand").first()).toContainText("诈胡罚付");
        await page.locator("#undo").click();
        await page.locator("#confirm-action").click();
        await expect(page.locator(".seat").first()).toContainText("26,500");
        await expect(page.getByText(/供托 1 根/)).toBeVisible();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.screenshot({
          path: path.join(out, `${tag}-table.png`),
          fullPage: true,
        });
        await page.getByRole("button", { name: "我的", exact: true }).click();
        await expect(page.locator("#me")).toContainText("净点数");
        await expect(page.locator("#me .seat").first()).toContainText("1,500");
        await expect(page.locator("#me")).toContainText("同桌收支");
        await expect(page.locator("#me")).toContainText("带福之人");
        await expect(page.locator("#me")).toContainText("带负之人");
        await expect(page.locator(".monthly-summary")).toContainText("放铳率");
        await expect(page.locator('select,input[type="checkbox"],input[type="radio"],input[type="month"]')).toHaveCount(0);
        await page.screenshot({
          path: path.join(out, `${tag}-stats.png`),
          fullPage: true,
        });
        await page
          .getByRole("button", { name: "线下牌桌", exact: true })
          .click();
        await other.reload();
        await other.getByRole("button",{name:"结束牌局",exact:true}).click();
        await other.getByRole("button",{name:"确认结束",exact:true}).click();
        await expect(other.getByRole("heading",{name:/牌局已结束/})).toBeVisible();
        await page.reload();
        await expect(
          page.getByRole("heading", { name: /牌局已结束/ }),
        ).toBeVisible();
        await page.getByRole("button",{name:"我的",exact:true}).click();
        await expect(page.getByRole("heading",{name:"对局历史记录",exact:true})).toBeVisible();
        await expect(page.locator(".history-game").first()).toContainText("已结束");
        await expect(page.locator(".history-game").first()).toContainText("测试南家");
        await page.locator(".history-game").first().click();
        await expect(page.getByRole("heading",{name:/牌局已结束/})).toBeVisible();
        await expect(page.getByRole("heading",{name:"逐局记录",exact:true})).toBeVisible();
        await expect(page.locator(".ranking-row")).toHaveCount(4);
        await expect(page.locator("#room .card").last()).toHaveClass(/room-management/);
        await page.screenshot({path:path.join(out,`${tag}-finished.png`),fullPage:true});
        const previousId=await page.evaluate(()=>localStorage.getItem("riichi-room"));
        await page.locator("#rematch").click();
        await expect(page.locator("#record")).toBeDisabled();
        await expect(page.locator("#room .score-grid")).toContainText("测试南家");
        await expect(page.locator("#room .score-grid")).toContainText("测试西家");
        await expect(page.locator("#room .score-grid")).toContainText("测试北家");
        await expect(page.locator(".seat").first()).toContainText("25,000");
        const nextId=await page.evaluate(()=>localStorage.getItem("riichi-room"));assert.notEqual(nextId,previousId);
        await other.bringToFront();
        await expect.poll(()=>other.evaluate(()=>localStorage.getItem("riichi-room")),{timeout:10000}).toBe(nextId);
        await expect(other.locator("#record")).toBeDisabled();
        await other.locator("#back-home").click();
        await expect(other.locator("#entry")).toBeVisible();
        assert.equal(await other.evaluate(()=>localStorage.getItem("riichi-room")),null);
        await other.locator(`[data-open="${nextId}"]`).click();
        await expect(other.locator("#record")).toBeDisabled();
        await other.getByRole("button",{name:"我的",exact:true}).click();
        await other.locator(`[data-history-room="${previousId}"]`).click();
        await expect(other.locator(".finished-summary")).toBeVisible();
        await expect.poll(()=>other.evaluate(()=>localStorage.getItem("riichi-room-mode"))).toBe("history");
        await other.reload();
        await expect(other.locator(".finished-summary")).toBeVisible();
        assert.equal(await other.evaluate(()=>localStorage.getItem("riichi-room")),previousId);
        await page.bringToFront();
        await page.click("#sort-seats");
        await pick(2).click();
        await pick(3).click();
        await page.click("#save-seat-order");
        await expect(page.locator('[data-dealer="2"]')).toContainText("测试北家");
        await page.click("#close-modal");
        await page.click("#sort-seats");
        await pick(3).click();
        await pick(2).click();
        await page.click("#save-seat-order");
        await expect(page.locator('[data-dealer="2"]')).toContainText("测试西家");
        await page.click("#close-modal");
        await page.locator('[data-remove="2"]').click();
        await page.locator("#confirm-action").click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await expect(page.locator("#pick-dealer")).toBeDisabled();
        await expect(page.locator(".setup-progress")).toContainText("还差 1 人");
        await page.locator('[data-add="2"]').click();await page.locator("#player-name").fill("换入玩家");
        await page.getByRole("button",{name:"保存",exact:true}).click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await page.locator('[data-length="1"]').click();
        await expect(page.locator('[data-length="1"]')).toHaveAttribute("aria-pressed","true");
        await page.getByRole("button",{name:"选择起庄玩家",exact:true}).click();await page.locator('[data-dealer="1"]').click();
        await expect(page.locator("#modal")).not.toBeVisible();
        for(let i=0;i<4;i++){
          await page.locator("#record").click();await page.locator('[data-result="draw"]').click();
          await page.getByRole("button",{name:"确认记分",exact:true}).click();await expect(page.locator("#modal")).not.toBeVisible();
        }
        await expect(page.locator(".match-rule")).toContainText("南入延长");
        await expect(page.locator("#room")).toContainText("南1局");
        await page.click("#record");
        await page.click('[data-winner-seat="1"]');
        await page.click('[data-method="ron"]');
        await page.click('[data-loser-seat="0"]');
        await page.locator('.winner:visible [data-han-step="1"]').click();
        await expect(page.locator("#preview")).toContainText("延长达标");
        await page.click("#record-form [data-submit]");
        await expect(page.locator(".finished-summary")).toContainText("本场结算");
        await expect(page.locator(".match-end")).toContainText("延长达标");
        await expect(page.locator("#rematch")).toBeVisible();
        await page.locator("#undo").click();await page.locator("#confirm-action").click();
        await expect(page.locator("#record")).toBeVisible();
        await page.getByRole("button",{name:"我的",exact:true}).click();
        await expect(page.locator("[data-delete-history]")).toHaveCount(0);
        await expect(page.locator(".history-game")).toHaveCount(2);
        await page.locator(".history-game").first().click();
        await page.locator("#delete-room").click();
        await expect(page.locator("#modal")).toContainText("相关统计");
        await page.locator("#confirm-delete").click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await page.getByRole("button",{name:"我的",exact:true}).click();
        await expect(page.locator(".history-game")).toHaveCount(1);
        await page.locator(".history-game").first().click();
        await page.locator("#delete-room").click();await page.locator("#confirm-delete").click();
        await expect(page.locator("#modal")).not.toBeVisible();
        await page.getByRole("button",{name:"我的",exact:true}).click();
        await expect(page.locator(".history-game")).toHaveCount(0);
        assert.deepEqual(errors, []);
        results.push({
          tag,
          quick: true,
          qrDecoded: true,
          independentGuest: true,
          record: true,
          undo: true,
          draw: true,
          reload: true,
          history: true,
          staleFormConflict: true,
        });
        await host.close();
        await guest.close();
      } finally {
        await browser.close();
        await new Promise((r) => server.close(r));
        rmSync(dataDir, { recursive: true, force: true });
      }
    }
writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
