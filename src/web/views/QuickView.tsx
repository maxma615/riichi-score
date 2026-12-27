import { lookup, type LookupCell } from "../../lookup.js";
import type { QuickState } from "../types";
import {
  HonbaStickSvg,
  OutcomeIconSvg,
  TableModeSvg,
} from "../components/Visuals";
import { YakuView } from "./YakuView";

interface QuickViewProps {
  quick: QuickState;
  showYaku: boolean;
  onShowYaku: (open: boolean) => void;
  onChangeQuick: (next: QuickState) => void;
}

export function QuickView({
  quick,
  showYaku,
  onShowYaku,
  onChangeQuick,
}: QuickViewProps) {
  if (showYaku) {
    return (
      <YakuView
        onBack={() => {
          onShowYaku(false);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  const view = lookup(quick);

  const update = (patch: Partial<QuickState>) => {
    const next: QuickState = { ...quick, ...patch };
    if ("method" in patch && !lookup(next).result) {
      next.fu = 30;
    }
    onChangeQuick(next);
  };

  const renderCell = (c: LookupCell) => (
    <button
      type="button"
      className={`point-cell ${c.selected ? "chosen" : ""}`}
      data-fu={c.fu}
      data-han={c.han}
      data-yakuman={c.yakuman}
      disabled={!c.valid}
      aria-pressed={c.selected}
      aria-label={`${c.yakuman ? c.title : `${c.han}番${c.fu}符`} ${c.main}${c.sub ? " / " + c.sub : ""}`}
      onClick={() =>
        onChangeQuick({
          ...quick,
          fu: c.fu,
          han: c.han,
          yakuman: c.yakuman,
        })
      }
    >
      <span className="cell-main">{c.main}</span>
      {c.sub && <span className="cell-sub">{c.sub}</span>}
    </button>
  );

  return (
    <div className="card lookup-card">
      <div className="lookup-heading">
        <h2>符番速查</h2>
        <button
          id="open-yaku"
          type="button"
          onClick={() => {
            onShowYaku(true);
            window.scrollTo(0, 0);
          }}
        >
          查役种
        </button>
      </div>
      <div className="quick-context">
        <div>
          <span className="context-label">桌型</span>
          <div className="choice-row">
            {[4, 3].map((p) => (
              <button
                key={p}
                type="button"
                data-key="players"
                data-value={p}
                className={quick.players === p ? "selected" : undefined}
                aria-pressed={quick.players === p}
                onClick={() => update({ players: p })}
              >
                <TableModeSvg players={p} />
                <span>{p === 4 ? "四人" : "三人"}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="context-label">
            本场 <HonbaStickSvg />
          </span>
          <div className="counter" aria-label="调整本场">
            <button
              type="button"
              id="honba-minus"
              aria-label="减少一本场"
              disabled={quick.honba === 0}
              onClick={() =>
                update({ honba: Math.max(0, quick.honba - 1) })
              }
            >
              −
            </button>
            <strong>{quick.honba} 本场</strong>
            <button
              type="button"
              id="honba-plus"
              aria-label="增加一本场"
              disabled={quick.honba === 100}
              onClick={() =>
                update({ honba: Math.min(100, quick.honba + 1) })
              }
            >
              ＋
            </button>
          </div>
        </div>
      </div>
      <div className="lookup-switches">
        <div className="choice-row">
          {(
            [
              [false, "闲家"],
              [true, "庄家"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={String(val)}
              type="button"
              data-key="dealer"
              data-value={String(val)}
              className={quick.dealer === val ? "selected" : undefined}
              aria-pressed={quick.dealer === val}
              onClick={() => update({ dealer: val })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="choice-row">
          {(
            [
              ["ron", "荣和"],
              ["tsumo", "自摸"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              data-key="method"
              data-value={val}
              className={quick.method === val ? "selected" : undefined}
              aria-pressed={quick.method === val}
              onClick={() => update({ method: val })}
            >
              <OutcomeIconSvg kind={val} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="result lookup-result" aria-live="polite">
        {view.result ? (
          <>
            <div className="selection-label">
              {quick.dealer ? "庄家" : "闲家"} · {view.result.selection}
            </div>
            <strong>
              {view.result.totalText}
              <small> 点</small>
            </strong>
            <p>{view.result.payment}</p>
          </>
        ) : (
          <p>{view.error}</p>
        )}
      </div>
      <div className="table-caption">
        <span>{view.legend}</span>
        <span>
          {quick.players}人 · {quick.honba}本场
        </span>
      </div>
      <table className="point-matrix">
        <thead>
          <tr>
            <th>符 / 番</th>
            {view.columns.map((c) => (
              <th
                key={c.han}
                className={c.selected ? "axis-selected" : undefined}
              >
                {c.han}番
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row) => (
            <tr key={row.fu}>
              <th className={row.selected ? "axis-selected" : undefined}>
                {row.fu}符
              </th>
              {row.cells.map((c) => (
                <td
                  key={c.han}
                  className={
                    !quick.yakuman &&
                    quick.han <= 4 &&
                    (quick.fu === c.fu || quick.han === c.han)
                      ? "axis-tint"
                      : undefined
                  }
                >
                  {renderCell(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="limit-heading">5番及以上 · 满贯与役满</h3>
      <table className="limit-matrix">
        <tbody>
          {view.limits.map((c) => (
            <tr
              key={c.han}
              className={c.selected ? "limit-selected" : undefined}
            >
              <th>{c.title}</th>
              <td>{c.label}</td>
              <td>{renderCell(c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="lookup-more" open={quick.yakuman > 0 || undefined}>
        <summary>多倍役满</summary>
        <table className="limit-matrix">
          <tbody>
            {view.yakumans.map((c) => (
              <tr
                key={c.yakuman}
                className={c.selected ? "limit-selected" : undefined}
              >
                <th>{c.title}</th>
                <td>{renderCell(c)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
