// Keep original seat IDs throughout editing, even for empty seats or duplicate names.
export function seatDraft(members) {
  return {
    order: members.map((_, i) => i),
    picked: -1,
    changed: false,
    hint: "",
  };
}

export function editSeat(draft, members, action, from, to) {
  if (action === "reset") return seatDraft(members);
  const order = [...draft.order];
  if (!Number.isInteger(from) || order[from] === undefined) return draft;
  const name = (i) => members[order[i]]?.name || "空位";
  let hint;
  if (action === "pick") {
    if (from === draft.picked) return { ...draft, picked: -1, hint: "" };
    if (draft.picked < 0)
      return { ...draft, picked: from, hint: "再点一个名字换位，点原位取消" };
    to = draft.picked;
    hint = `已交换第 ${to + 1} 位和第 ${from + 1} 位`;
    [order[from], order[to]] = [order[to], order[from]];
  } else {
    if (
      action !== "move" ||
      !Number.isInteger(to) ||
      order[to] === undefined ||
      from === to
    )
      return draft;
    hint = `${name(from)} 已移到第 ${to + 1} 位`;
    order.splice(to, 0, ...order.splice(from, 1));
  }
  const changed = order.some(
    (seat, i) => seat !== i && (members[i] || members[seat]),
  );
  return { order, picked: -1, changed, hint: changed ? hint : "已恢复原顺序" };
}

export function seatDrag(rows, from, delta) {
  const dy = Math.max(
    rows[0].top - rows[from].top,
    Math.min(delta, rows[rows.length - 1].top - rows[from].top),
  );
  const center = (i) => (rows[i].top + rows[i].bottom) / 2;
  const distance = (i) => Math.abs(center(i) - center(from) - dy);
  const to = rows.reduce(
    (best, _, i) => (distance(i) < distance(best) ? i : best),
    from,
  );
  const offsets = rows.map((r, i) => {
    if (i === from) return dy;
    if (from < i && i <= to) return rows[i - 1].top - r.top;
    if (to <= i && i < from) return rows[i + 1].top - r.top;
    return 0;
  });
  return { to, offsets };
}
