import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { seatDraft, editSeat, seatDrag } from "../src/seat-order.js";
const mini = createRequire(import.meta.url)(
  "../miniprogram/utils/seat-order.js",
);

test("三四麻每个起止位置的点选互换与拖动插入，网页和微信一致", () => {
  for (const n of [3, 4]) {
    const members = Array.from({ length: n }, () => ({ name: "同名" }));
    const original = seatDraft(members);
    const rows = members.map((_, i) => ({
      top: 10 + i * 68,
      bottom: 70 + i * 68,
    }));
    for (let from = 0; from < n; from++)
      for (let to = 0; to < n; to++) {
        const picked = editSeat(original, members, "pick", from);
        const swapped = editSeat(picked, members, "pick", to);
        const expected = members.map((_, i) =>
          i === from ? to : i === to ? from : i,
        );
        assert.equal(swapped.picked, -1);
        assert.deepEqual(swapped.order, expected);
        assert.deepEqual(mini.editSeat(picked, members, "pick", to), swapped);
        const drag = seatDrag(rows, from, (to - from) * 68);
        assert.equal(drag.to, to);
        assert.deepEqual(mini.seatDrag(rows, from, (to - from) * 68), drag);
        const moved = editSeat(original, members, "move", from, to);
        assert.deepEqual(
          moved.order.map((i) => i * 68 + drag.offsets[i]),
          rows.map((_, i) => i * 68),
        );
        assert.deepEqual(editSeat(moved, members, "reset"), original);
      }
    assert.deepEqual(
      original.order,
      members.map((_, i) => i),
    );
  }
});
test("空位之间交换无须提交，手指拖出首尾时停在边界", () => {
  const members = [{ name: "甲" }, null, null];
  const draft = seatDraft(members);
  const empty = editSeat(
    editSeat(draft, members, "pick", 1),
    members,
    "pick",
    2,
  );
  assert.equal(empty.changed, false);
  const rows = members.map((_, i) => ({ top: i * 55, bottom: i * 55 + 50 }));
  assert.equal(seatDrag(rows, 1, -2000).offsets[1], -55);
  assert.equal(seatDrag(rows, 1, 2000).offsets[1], 55);
});
