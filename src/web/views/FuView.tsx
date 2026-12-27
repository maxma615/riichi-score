import { useEffect, useRef, useState } from "react";
import { calculateFu, type FuResult } from "../../fu.js";
import type { FuState, MeldType } from "../types";
import {
  MeldDiagramSvg,
  PairDiagramSvg,
  WaitDiagramSvg,
} from "../components/Visuals";
import {
  HandEvaluator,
  type HandApplyPayload,
} from "../components/HandEvaluator";

export function defaultFuState(): FuState {
  return {
    closed: true,
    method: "ron",
    special: "normal",
    pair: 0,
    wait: 0,
    melds: [],
  };
}

interface FuViewProps {
  onUseFu: (fu: number, method: "ron" | "tsumo") => void;
  onApplyHand?: (payload: HandApplyPayload) => void;
}

const MELD_OPTIONS: ReadonlyArray<[MeldType, string]> = [
  ["openTriplet", "明刻 2/4符"],
  ["closedTriplet", "暗刻 4/8符"],
  ["openKan", "明杠 8/16符"],
  ["closedKan", "暗杠 16/32符"],
];

export function FuView({ onUseFu, onApplyHand }: FuViewProps) {
  const [mode, setMode] = useState<"manual" | "tiles">("manual");
  const [form, setForm] = useState<FuState>(defaultFuState);
  const justAddedRef = useRef(false);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!justAddedRef.current) return;
    justAddedRef.current = false;
    const melds = hostRef.current?.querySelectorAll(".fu-meld");
    const last = melds?.[melds.length - 1];
    last?.scrollIntoView({ block: "nearest" });
    last?.querySelector("button")?.focus({ preventScroll: true });
  }, [form.melds.length]);

  let result: FuResult | null = null;
  let error = "";
  try {
    result = calculateFu(form);
  } catch (e) {
    error = e instanceof Error ? e.message : "算符选择无效";
  }

  return (
    <div ref={hostRef}>
      <div
        className="fu-mode-switch"
        role="group"
        aria-label="算符模式切换"
      >
        <button
          type="button"
          id="fu-mode-manual"
          className={mode === "manual" ? "selected" : undefined}
          aria-pressed={mode === "manual"}
          onClick={() => setMode("manual")}
        >
          手动算符
        </button>
        <button
          type="button"
          id="fu-mode-tiles"
          className={mode === "tiles" ? "selected" : undefined}
          aria-pressed={mode === "tiles"}
          onClick={() => setMode("tiles")}
        >
          点牌自动算
        </button>
      </div>

      {mode === "tiles" ? (
        <div className="card">
          <div className="between">
            <h2>点牌自动判番算符</h2>
            <small className="muted">本地算点引擎 · 自动识役</small>
          </div>
          <HandEvaluator
            applyLabel="带入符番速查"
            onApply={(payload) => {
              if (onApplyHand) onApplyHand(payload);
              else onUseFu(payload.fu, payload.method);
            }}
          />
        </div>
      ) : (
        <>
          <div className="fu-summary fu-result" aria-live="polite">
            {result ? (
              <>
                <div>
                  <strong>{result.fu}符</strong>
                  <p>
                    {result.raw}符 ·{" "}
                    {form.special === "normal" ? "向上取整" : "固定符数"}
                  </p>
                </div>
                <button
                  type="button"
                  id="use-fu"
                  className="primary"
                  onClick={() => onUseFu(result!.fu, form.method)}
                >
                  用这个符数查点
                </button>
              </>
            ) : (
              error
            )}
          </div>
          <div className="grid">
            <div className="card">
              <div className="between">
                <h2>选择牌型</h2>
                <button
                  type="button"
                  className="text-button"
                  id="reset-fu"
                  onClick={() => setForm(defaultFuState())}
                >
                  重置算符
                </button>
              </div>
              <div className="choice-row">
                {(
                  [
                    ["ron", "荣和"],
                    ["tsumo", "自摸 +2符"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    data-fu-key="method"
                    data-fu-value={JSON.stringify(val)}
                    className={form.method === val ? "selected" : undefined}
                    aria-pressed={form.method === val}
                    onClick={() => setForm((f) => ({ ...f, method: val }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="choice-row">
                {(
                  [
                    [true, form.method === "ron" ? "门前清荣和 +10符" : "门前清"],
                    [false, "副露"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={String(val)}
                    type="button"
                    data-fu-key="closed"
                    data-fu-value={JSON.stringify(val)}
                    className={form.closed === val ? "selected" : undefined}
                    aria-pressed={form.closed === val}
                    onClick={() => setForm((f) => ({ ...f, closed: val }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="choice-row">
                {(
                  [
                    ["normal", "普通牌型"],
                    ["chiitoitsu", "七对子 25符"],
                    [
                      "pinfu",
                      form.method === "tsumo" ? "平和自摸 20符" : "平和荣和 30符",
                    ],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    data-fu-key="special"
                    data-fu-value={JSON.stringify(val)}
                    className={form.special === val ? "selected" : undefined}
                    aria-pressed={form.special === val}
                    onClick={() => setForm((f) => ({ ...f, special: val }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {form.special === "normal" && (
                <>
                  <h3>雀头（对子）</h3>
                  <div className="choice-row">
                    {(
                      [
                        [0, "非役牌 +0符"],
                        [2, "役牌 +2符"],
                        [4, "连风（自风＋场风） +4符"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        data-fu-key="pair"
                        data-fu-value={JSON.stringify(val)}
                        className={form.pair === val ? "selected" : undefined}
                        aria-pressed={form.pair === val}
                        onClick={() => setForm((f) => ({ ...f, pair: val }))}
                      >
                        <PairDiagramSvg pair={val} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                  <h3>听牌形</h3>
                  <div className="choice-row">
                    {(
                      [
                        [0, "两面 / 双碰 +0符"],
                        [2, "边张 / 嵌张 / 单骑 +2符"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        data-fu-key="wait"
                        data-fu-value={JSON.stringify(val)}
                        className={form.wait === val ? "selected" : undefined}
                        aria-pressed={form.wait === val}
                        onClick={() => setForm((f) => ({ ...f, wait: val }))}
                      >
                        <WaitDiagramSvg wait={val} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                  <h3>刻子与杠子</h3>
                  {form.melds.map((m, i) => (
                    <div key={i} className="fu-meld">
                      <h3>第{i + 1}组</h3>
                      <div className="choice-grid meld-grid">
                        {MELD_OPTIONS.map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            className={`meld-btn${m.type === value ? " selected" : ""}`}
                            data-meld={i}
                            data-value={value}
                            aria-pressed={m.type === value}
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                closed:
                                  value === "openTriplet" || value === "openKan"
                                    ? false
                                    : f.closed,
                                melds: f.melds.map((item, idx) =>
                                  idx === i ? { ...item, type: value } : item,
                                ),
                              }))
                            }
                          >
                            <MeldDiagramSvg type={value} terminal={m.terminal} />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                      <div className="choice-row">
                        <button
                          type="button"
                          data-terminal={i}
                          data-value="false"
                          className={!m.terminal ? "selected" : undefined}
                          aria-pressed={!m.terminal}
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              melds: f.melds.map((item, idx) =>
                                idx === i ? { ...item, terminal: false } : item,
                              ),
                            }))
                          }
                        >
                          中张 · 二至八
                        </button>
                        <button
                          type="button"
                          data-terminal={i}
                          data-value="true"
                          className={m.terminal ? "selected" : undefined}
                          aria-pressed={m.terminal}
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              melds: f.melds.map((item, idx) =>
                                idx === i ? { ...item, terminal: true } : item,
                              ),
                            }))
                          }
                        >
                          幺九牌／字牌
                        </button>
                        <button
                          type="button"
                          data-remove={i}
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              melds: f.melds.filter((_, idx) => idx !== i),
                            }))
                          }
                        >
                          移除这组
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    id="add-meld"
                    disabled={form.melds.length === 4}
                    onClick={() => {
                      if (form.melds.length >= 4) return;
                      justAddedRef.current = true;
                      setForm((f) => ({
                        ...f,
                        closed: false,
                        melds: [
                          ...f.melds,
                          { type: "openTriplet", terminal: false },
                        ],
                      }));
                    }}
                  >
                    添加刻子 / 杠子
                  </button>
                </>
              )}
            </div>
            <div className="card">
              <h2>符数明细</h2>
              {result
                ? result.items.map((x, idx) => (
                    <div key={idx} className="line">
                      <span>{x.label}</span>
                      <strong>+{x.value}符</strong>
                    </div>
                  ))
                : error}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
