import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import Majiang from "@kobalab/majiang-core";
import { YAKU } from "../src/yaku.js";
import { YAKU_HANDS } from "../src/web/data/yakuHands.ts";
import { evaluateHand } from "../src/hand-eval.js";

const TILE_SVG_MAP = {
  m1: "Man1.svg", m2: "Man2.svg", m3: "Man3.svg", m4: "Man4.svg", m5: "Man5.svg",
  m6: "Man6.svg", m7: "Man7.svg", m8: "Man8.svg", m9: "Man9.svg", m0: "Man5-Dora.svg",
  p1: "Pin1.svg", p2: "Pin2.svg", p3: "Pin3.svg", p4: "Pin4.svg", p5: "Pin5.svg",
  p6: "Pin6.svg", p7: "Pin7.svg", p8: "Pin8.svg", p9: "Pin9.svg", p0: "Pin5-Dora.svg",
  s1: "Sou1.svg", s2: "Sou2.svg", s3: "Sou3.svg", s4: "Sou4.svg", s5: "Sou5.svg",
  s6: "Sou6.svg", s7: "Sou7.svg", s8: "Sou8.svg", s9: "Sou9.svg", s0: "Sou5-Dora.svg",
  z1: "Ton.svg", z2: "Nan.svg", z3: "Shaa.svg", z4: "Pei.svg",
  z5: "Haku.svg", z6: "Hatsu.svg", z7: "Chun.svg",
  back: "Back.svg", blank: "Blank.svg",
};

const tilesDir = path.resolve("public/online/assets/tiles/regular");

function baseTileKey(code) {
  return code[0] !== "z" && code[1] === "0" ? `${code[0]}5` : code;
}

test("全部 38 个役种均配有合法 14 张实体牌例牌且对应 SVG 存在", () => {
  assert.equal(YAKU.length, 38);
  assert.equal(Object.keys(YAKU_HANDS).length, 38);

  for (const yaku of YAKU) {
    const example = YAKU_HANDS[yaku.name];
    assert.ok(example, `缺少役种例牌：${yaku.name}`);
    assert.ok(Array.isArray(example.closed), `${yaku.name} closed 必须是数组`);
    assert.ok(typeof example.win === "string", `${yaku.name} 缺少 win 牌`);

    const melds = example.melds ?? [];
    // Logical hand slot count: closed + win(1) + 3 per meld === 14
    const logicalCount = example.closed.length + 1 + melds.length * 3;
    assert.equal(
      logicalCount,
      14,
      `${yaku.name} 逻辑手牌张数应为 14，实际为 ${logicalCount}`,
    );

    const pool = new Map();
    const checkTile = (code) => {
      const svg = TILE_SVG_MAP[code];
      assert.ok(svg, `${yaku.name} 包含未知牌码: ${code}`);
      assert.ok(
        existsSync(path.join(tilesDir, svg)),
        `${yaku.name} 对应 SVG 不存在: ${svg}`,
      );
      const key = baseTileKey(code);
      const next = (pool.get(key) || 0) + 1;
      pool.set(key, next);
      assert.ok(
        next <= 4,
        `${yaku.name} 中 ${key} 超过 4 张（实际 ${next} 张）`,
      );
    };

    for (const t of example.closed) checkTile(t);
    checkTile(example.win);
    for (const m of melds) {
      assert.ok(
        m.tiles.length === 3 || m.tiles.length === 4,
        `${yaku.name} 副露长度应为 3 或 4`,
      );
      for (const t of m.tiles) checkTile(t);
    }

    // Also verify every example hand is a structurally valid winning shape in majiang-core!
    const evalMelds = melds.map((m) => {
      if (m.tiles.length === 4) {
        return { type: m.closedKan ? "closedKan" : "openKan", tiles: m.tiles };
      }
      const same = m.tiles.every((t) => baseTileKey(t) === baseTileKey(m.tiles[0]));
      return { type: same ? "pon" : "chi", tiles: m.tiles };
    });

    const evalRes = evaluateHand({
      closed: example.closed,
      melds: evalMelds,
      winTile: example.win,
      method: "tsumo",
      riichi: melds.some((m) => !m.closedKan) ? 0 : 1,
      roundWind: 0,
      seatWind: 0,
      haitei: yaku.name === "海底摸月",
      rinshan: yaku.name === "岭上开花",
      tenhou: yaku.name === "天和",
    });
    assert.equal(
      evalRes.ok,
      true,
      `${yaku.name} 例牌未通过 majiang-core 和牌结构校验: ${evalRes.error}`,
    );
  }
  assert.ok(Majiang.Shoupai);
});
