import type { FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { gameRows, localStamp, type GameRow } from "../../score-history.js";
import { toneClass, type EntryOptions, type PastGame, type User } from "../types";
import {
  HeroTableSvg,
  RoundModeSvg,
  TableModeSvg,
  WindTile,
} from "../components/Visuals";

const currentYear = () => localStamp().slice(0, 4);

interface HomeViewProps {
  user: User | null;
  joinCode: string | null;
  sessionGen: number;
  nameDraft: string;
  onChangeNameDraft: (name: string) => void;
  entryOptions: EntryOptions;
  onChangeEntryOptions: (next: EntryOptions) => void;
  past: PastGame[];
  busy: boolean;
  onSubmitEntry: (name: string) => void;
  onOpenExisting: () => void;
  onOpenAllGames: () => void;
  onOpenNightSettle: () => void;
  onOpenRoom: (id: string, live: boolean) => void;
}

export function RecentGameButton({
  g,
  onClick,
}: {
  g: GameRow;
  onClick: () => void;
}) {
  const lengthLabel = g.rounds === 1 ? "东风" : g.rounds === 2 ? "半庄" : "";
  const dateLabel = g.date.startsWith(currentYear()) ? g.date.slice(5) : g.date;
  return (
    <button
      type="button"
      className="recent-game"
      data-open={g.id}
      data-live={String(!g.finished)}
      onClick={onClick}
    >
      <span className={`place ${g.rank === 1 ? "first" : ""}`}>
        {g.rank ? `${g.rank}位` : g.finished ? "结束" : "继续"}
      </span>
      <span className="game-copy">
        <span className="game-time" title={g.state}>
          {`${dateLabel} ${g.time}　${g.players === 3 ? "三麻" : "四麻"}${lengthLabel ? "·" + lengthLabel : ""} · ${g.hands}局${g.penalties ? " · 罚付" + g.penalties + "次" : ""}${g.finished ? "" : " · " + g.state.split(" · ")[0]}`}
          {g.reviewCount > 0 && (
            <b className="negative"> · 待核对 {g.reviewCount} 局</b>
          )}
        </span>
        <span className="names" title={g.namesText}>
          {g.namesText}
        </span>
      </span>
      <strong className={toneClass(g.net)}>{g.netText}</strong>
      <span className="chevron" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

export function HomeView({
  user,
  joinCode,
  sessionGen,
  nameDraft,
  onChangeNameDraft,
  entryOptions,
  onChangeEntryOptions,
  past,
  busy,
  onSubmitEntry,
  onOpenExisting,
  onOpenAllGames,
  onOpenNightSettle,
  onOpenRoom,
}: HomeViewProps) {
  const latest = user && !joinCode ? gameRows(past).slice(0, 5) : [];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitEntry(user ? user.name : nameDraft);
  };

  return (
    <>
      <div className="welcome">
        <div className="welcome-copy">
          <h1>
            {joinCode ? "加入牌桌" : "日麻记分"}
            <span className="seal" aria-hidden="true">
              立直
            </span>
          </h1>
          {!joinCode && (
            <div className="winds" aria-label={`${entryOptions.players}人桌座风`}>
              {Array.from("東南西北")
                .slice(0, entryOptions.players)
                .map((w) => (
                  <WindTile key={w} wind={w} />
                ))}
            </div>
          )}
        </div>
        {!joinCode && (
          <HeroTableSvg
            players={entryOptions.players}
            rounds={entryOptions.rounds}
          />
        )}
      </div>

      <div className="card setup">
        <form id="entry" key={sessionGen} onSubmit={handleSubmit}>
          <label hidden={!!(user && !joinCode)}>
            我的昵称
            <input
              id="name"
              placeholder="输入你的昵称"
              autoComplete="username"
              maxLength={24}
              required
              readOnly={!!user}
              value={user ? user.name : nameDraft}
              onChange={(e) => onChangeNameDraft(e.target.value)}
            />
          </label>
          {!joinCode && (
            <>
              <div className="settings">
                <div>
                  <h3>桌型</h3>
                  <div className="choice-row entry-choices">
                    {[
                      { value: 4, label: "四人日麻", sub: "25,000" },
                      { value: 3, label: "三人日麻", sub: "35,000" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-entry-key="players"
                        data-entry-value={opt.value}
                        className={
                          entryOptions.players === opt.value
                            ? "selected"
                            : undefined
                        }
                        aria-pressed={entryOptions.players === opt.value}
                        onClick={() =>
                          onChangeEntryOptions({
                            ...entryOptions,
                            players: opt.value,
                          })
                        }
                      >
                        <TableModeSvg players={opt.value} />
                        <span className="choice-text">
                          {opt.label}
                          <small>{opt.sub}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3>场长</h3>
                  <div className="choice-row entry-choices">
                    {[
                      { value: 1, label: "东风场" },
                      { value: 2, label: "半庄 · 东南场" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-entry-key="rounds"
                        data-entry-value={opt.value}
                        className={
                          entryOptions.rounds === opt.value
                            ? "selected"
                            : undefined
                        }
                        aria-pressed={entryOptions.rounds === opt.value}
                        onClick={() =>
                          onChangeEntryOptions({
                            ...entryOptions,
                            rounds: opt.value,
                          })
                        }
                      >
                        <RoundModeSvg rounds={opt.value} />
                        <span className="choice-text">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="rule-options">
                {(
                  [
                    ["kiriage", "切上满贯", "4番30符 / 3番60符"],
                    ["kazoe", "累计役满", "13番起"],
                  ] as const
                ).map(([key, name, note]) => (
                  <button
                    key={key}
                    type="button"
                    className={`rule-option ${entryOptions[key] ? "is-on" : ""}`}
                    data-entry-key={key}
                    data-entry-value={String(!entryOptions[key])}
                    aria-pressed={entryOptions[key]}
                    onClick={() =>
                      onChangeEntryOptions({
                        ...entryOptions,
                        [key]: !entryOptions[key],
                      })
                    }
                  >
                    <span className="rule-copy">
                      <span className="rule-name">{name}</span>
                      <span className="rule-note">{note}</span>
                    </span>
                    <span className="rule-switch">
                      {entryOptions[key] ? "开启" : "关闭"}
                      <span className="switch-track" />
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="launch">
            {!joinCode && (
              <small>
                一位未满 {entryOptions.players === 4 ? "30,000" : "40,000"} 点则
                {entryOptions.rounds === 1 ? "南" : "西"}入 · 负分击飞
              </small>
            )}
            <button className="primary" type="submit" data-submit="" disabled={busy}>
              {joinCode ? "加入牌桌" : "创建牌桌"}
              <ArrowRight strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </form>
        {!user && !joinCode && (
          <button
            type="button"
            id="existing"
            className="text-button"
            onClick={onOpenExisting}
          >
            已有昵称？登录查看战绩 ›
          </button>
        )}
      </div>

      {user && !joinCode && (
        <section className="card recent">
          <div className="between">
            <h2>最近牌桌</h2>
            <div className="recent-head-actions">
              <button
                type="button"
                className="text-button"
                id="home-night-settle"
                onClick={onOpenNightSettle}
              >
                今晚合算
              </button>
              <span className="head-sep" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                className="text-button"
                id="all-games"
                onClick={onOpenAllGames}
              >
                全部战绩 ›
              </button>
            </div>
          </div>
          {latest.length ? (
            latest.map((g) => (
              <RecentGameButton
                key={g.id}
                g={g}
                onClick={() => onOpenRoom(g.id, !g.finished)}
              />
            ))
          ) : (
            <p className="empty">还没有牌桌。开桌后可以在这里继续记分。</p>
          )}
        </section>
      )}
    </>
  );
}
