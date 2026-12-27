import { useState } from "react";
import { searchYaku } from "../../yaku.js";

const GROUPS = ["全部", "1番", "2番", "3番", "6番", "役满"] as const;

interface YakuViewProps {
  onBack: () => void;
}

export function YakuView({ onBack }: YakuViewProps) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("全部");
  const items = searchYaku(query, group);

  return (
    <div className="card">
      <div className="lookup-heading">
        <h2>役种查番</h2>
        <button type="button" id="back-points" onClick={onBack}>
          查点数
        </button>
      </div>
      <label>
        搜索役名或条件
        <input
          id="yaku-query"
          type="search"
          placeholder="例如：门清、三色、字牌"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="choice-row" id="yaku-groups">
        {GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            data-group={g}
            aria-pressed={group === g}
            className={group === g ? "selected" : undefined}
            onClick={() => setGroup(g)}
          >
            {g}
          </button>
        ))}
      </div>
      <div id="yaku-list">
        {items.length ? (
          items.map((y) => (
            <article key={y.name} className="yaku-item">
              <div>
                <h3>{y.name}</h3>
                <span>
                  门清 {y.closedLabel} ·{" "}
                  {y.open === null ? y.openLabel : `副露 ${y.openLabel}`}
                </span>
              </div>
              <p>{y.description}</p>
            </article>
          ))
        ) : (
          <p>没有找到，换个关键词试试。</p>
        )}
      </div>
      <p className="muted">宝牌、赤宝牌、里宝牌、拔北宝牌各加1番，和牌须另有役。</p>
    </div>
  );
}
