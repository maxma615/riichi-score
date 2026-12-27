import { useState } from "react";
import { searchYaku } from "../../yaku.js";
import { MahjongTile, type TileCode } from "../components/MahjongTile";
import { YAKU_HANDS } from "../data/yakuHands";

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
          items.map((y) => {
            const hand = YAKU_HANDS[y.name];
            return (
              <article key={y.name} className="yaku-item">
                <div>
                  <h3>{y.name}</h3>
                  <span>
                    门清 {y.closedLabel} ·{" "}
                    {y.open === null ? y.openLabel : `副露 ${y.openLabel}`}
                  </span>
                </div>
                <p>{y.description}</p>
                {hand && (
                  <div className="yaku-hand-wrap">
                    <div
                      className="mj-hand-strip yaku-hand-strip"
                      aria-label={`${y.name} 例牌`}
                    >
                      <div className="mj-closed-group">
                        {hand.closed.map((code, idx) => (
                          <MahjongTile
                            key={`c-${idx}`}
                            code={code}
                            size="xs"
                          />
                        ))}
                      </div>
                      <MahjongTile code={hand.win} size="xs" winning />
                      {hand.melds && hand.melds.length > 0 && (
                        <div className="mj-melds-group">
                          {hand.melds.map((meld, mi) => (
                            <div key={`m-${mi}`} className="mj-meld-group">
                              {meld.tiles.map((t, ti) => {
                                const isBack =
                                  meld.closedKan &&
                                  (ti === 0 || ti === meld.tiles.length - 1);
                                const isSideways =
                                  !meld.closedKan && meld.calledIndex === ti;
                                return (
                                  <MahjongTile
                                    key={`mt-${ti}`}
                                    code={(isBack ? "back" : t) as TileCode}
                                    size="xs"
                                    sideways={isSideways}
                                  />
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {hand.badge && (
                      <span className="yaku-hand-badge">{hand.badge}</span>
                    )}
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <p>没有找到，换个关键词试试。</p>
        )}
      </div>
      <p className="muted">宝牌、赤宝牌、里宝牌、拔北宝牌各加1番，和牌须另有役。</p>
    </div>
  );
}
