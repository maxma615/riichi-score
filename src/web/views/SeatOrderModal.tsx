import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import {
  editSeat,
  seatDraft,
  seatDrag,
  type SeatDraftState,
} from "../../seat-order.js";
import type { Room } from "../types";

interface SeatOrderModalProps {
  room: Room;
  version: number;
  busy: boolean;
  stale: boolean;
  onClose: () => void;
  onSaveOrder: (order: number[], version: number, full: boolean) => void;
}

interface ActiveDrag {
  from: number;
  to: number;
  startY: number;
  pointerId: number;
  rects: DOMRect[];
}

export function SeatOrderModal({
  room,
  version,
  busy,
  stale,
  onClose,
  onSaveOrder,
}: SeatOrderModalProps) {
  const { members, mySeat } = room;
  const full = members.every(Boolean);
  const [draft, setDraft] = useState<SeatDraftState>(() => seatDraft(members));
  const [dragVisual, setDragVisual] = useState<{
    from: number;
    to: number;
    offsets: number[];
  } | null>(null);
  const [dragFeedback, setDragFeedback] = useState<string>("");

  const listRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const pendingFocusRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const selector = pendingFocusRef.current;
    pendingFocusRef.current = null;
    listRef.current
      ?.querySelector<HTMLElement>(selector)
      ?.focus({ preventScroll: true });
  }, [draft]);

  const handleEdit = (action: "pick" | "move", i: number, dest: number, focusKey: string) => {
    if (dragRef.current || busy) return;
    pendingFocusRef.current = `[data-${focusKey}="${dest}"]`;
    setDraft((prev) => editSeat(prev, members, action, i, dest));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (
      !target.closest(".drag-seat") ||
      !e.isPrimary ||
      e.button !== 0 ||
      busy ||
      dragRef.current
    )
      return;
    const list = listRef.current;
    const row = target.closest<HTMLElement>(".order-seat");
    if (!list || !row) return;
    e.preventDefault();
    const rows = Array.from(list.children) as HTMLElement[];
    const from = rows.indexOf(row);
    if (from < 0) return;
    const rects = rows.map((r) => r.getBoundingClientRect());
    dragRef.current = {
      from,
      to: from,
      startY: e.clientY,
      pointerId: e.pointerId,
      rects,
    };
    setDragVisual({ from, to: from, offsets: rows.map(() => 0) });
    list.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || e.pointerId !== active.pointerId) return;
    const { to, offsets } = seatDrag(
      active.rects,
      active.from,
      e.clientY - active.startY,
    );
    if (to !== active.to) {
      setDragFeedback(`松开移到第 ${to + 1} 位`);
    }
    active.to = to;
    setDragVisual({ from: active.from, to, offsets });
  };

  const finishDrag = (e: PointerEvent<HTMLDivElement>, cancel = false) => {
    const active = dragRef.current;
    if (!active || e.pointerId !== active.pointerId) return;
    const { from, to, pointerId } = active;
    dragRef.current = null;
    if (listRef.current?.hasPointerCapture(pointerId)) {
      listRef.current.releasePointerCapture(pointerId);
    }
    setDragVisual(null);
    setDragFeedback("");
    if (!cancel) {
      setDraft((prev) => editSeat(prev, members, "move", from, to));
    }
  };

  const handleReset = () => {
    if (dragRef.current || busy) return;
    pendingFocusRef.current = '[data-swap="0"]';
    setDraft((prev) => editSeat(prev, members, "reset"));
  };

  const handleSave = () => {
    if (dragRef.current || draft.picked >= 0 || busy) return;
    if (!draft.changed) {
      onClose();
      return;
    }
    onSaveOrder(draft.order, version, full);
  };

  const feedbackText =
    dragFeedback || draft.hint || "从上到下按出牌顺序排列";
  const saveLabel = !draft.changed
    ? "完成"
    : full
      ? "保存并选庄"
      : "保存座次";

  return (
    <>
      <div className="between order-help">
        <span>点两个名字换位，或拖动左侧把手</span>
        <button
          type="button"
          className="text-button"
          id="reset-seats"
          disabled={!draft.changed && draft.picked < 0}
          onClick={handleReset}
        >
          重置
        </button>
      </div>
      <div
        ref={listRef}
        id="seat-order"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        onLostPointerCapture={(e) => finishDrag(e, true)}
      >
        {draft.order.map((seat, i) => {
          const name = members[seat]?.name || "空位";
          const isDragging = dragVisual?.from === i;
          const offset = dragVisual ? dragVisual.offsets[i] : 0;
          const rowStyle: CSSProperties | undefined = dragVisual
            ? { transform: `translateY(${offset}px)` }
            : undefined;
          return (
            <div
              key={seat}
              className={`order-seat${draft.picked === i ? " picked" : ""}${isDragging ? " dragging" : ""}`}
              data-position={i}
              data-seat={seat}
              style={rowStyle}
            >
              <span className="drag-seat" aria-hidden="true">
                <svg viewBox="0 0 16 24">
                  <path d="M5 5h.1M11 5h.1M5 12h.1M11 12h.1M5 19h.1M11 19h.1" />
                </svg>
              </span>
              <button
                type="button"
                className="swap-seat"
                data-swap={i}
                aria-pressed={draft.picked === i}
                title={name}
                onClick={() => handleEdit("pick", i, i, "swap")}
              >
                <span className="order-number">{i + 1}</span>
                <span className="order-name">{name}</span>
                {seat === mySeat && <small>你</small>}
              </button>
              <button
                type="button"
                data-up={i}
                disabled={i === 0}
                aria-label={`上移${name}`}
                onClick={() => {
                  const dest = i - 1;
                  const key = dest === 0 ? "swap" : "up";
                  handleEdit("move", i, dest, key);
                }}
              >
                ↑
              </button>
              <button
                type="button"
                data-down={i}
                disabled={i === draft.order.length - 1}
                aria-label={`下移${name}`}
                onClick={() => {
                  const dest = i + 1;
                  const key = dest === members.length - 1 ? "swap" : "down";
                  handleEdit("move", i, dest, key);
                }}
              >
                ↓
              </button>
            </div>
          );
        })}
      </div>
      <p id="seat-feedback" role="status">
        {feedbackText}
      </p>
      <div className="actions order-actions">
        <button type="button" id="cancel-seats" onClick={onClose}>
          取消
        </button>
        <button
          type="button"
          id="save-seat-order"
          data-submit=""
          className="primary"
          disabled={draft.picked >= 0 || busy || stale}
          onClick={handleSave}
        >
          {saveLabel}
        </button>
      </div>
    </>
  );
}
