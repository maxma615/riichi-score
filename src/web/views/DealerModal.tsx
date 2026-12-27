import type { Room } from "../types";

interface DealerModalProps {
  room: Room;
  version: number;
  busy: boolean;
  stale: boolean;
  onPickDealer: (seat: number, version: number) => void;
}

export function DealerModal({
  room,
  version,
  busy,
  stale,
  onPickDealer,
}: DealerModalProps) {
  return (
    <>
      <p className="muted">起庄玩家坐东，其他人按当前顺序轮转。</p>
      <div className="dealer-choices">
        {room.members.map((m, i) => (
          <button
            key={i}
            type="button"
            data-dealer={i}
            data-submit=""
            disabled={busy || stale}
            onClick={() => onPickDealer(i, version)}
          >
            <span className="order-number">{i + 1}</span>
            {m?.name || `座位 ${i + 1}`}
            {i === room.mySeat ? " · 你" : ""}
          </button>
        ))}
      </div>
    </>
  );
}
