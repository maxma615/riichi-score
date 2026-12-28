import { CalendarDays } from "lucide-react";
import { signed } from "../../score-history.js";
import type { ActivityCalendarResult } from "../../stats-analytics.js";
import { toneClass } from "../types";

interface ActivityHeatmapProps {
  calendar: ActivityCalendarResult;
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

const WEEKDAY_TICKS: Array<[number, string]> = [
  [0, "一"],
  [1, ""],
  [2, "三"],
  [3, ""],
  [4, "五"],
  [5, ""],
  [6, "日"],
];

export function ActivityHeatmap({
  calendar,
  selectedDate,
  onSelectDate,
}: ActivityHeatmapProps) {
  const monthByCol = new Map(calendar.monthLabels.map((m) => [m.col, m.label]));
  const selectedCell = selectedDate
    ? calendar.days.find((d) => d.date === selectedDate)
    : null;

  return (
    <div className="heatmap-section" data-activity-heatmap="">
      <div className="heatmap-head">
        <h3>
          <CalendarDays
            className="vis-ico"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <span>打牌热力日历</span>
        </h3>
        <div className="heatmap-legend" aria-hidden="true">
          <span>亏</span>
          <i className="hm-swatch hm-lv-n3" />
          <i className="hm-swatch hm-lv-n2" />
          <i className="hm-swatch hm-lv-n1" />
          <i className="hm-swatch hm-lv-0" />
          <i className="hm-swatch hm-lv-p1" />
          <i className="hm-swatch hm-lv-p2" />
          <i className="hm-swatch hm-lv-p3" />
          <span>盈</span>
        </div>
      </div>

      <div className="heatmap-kpis">
        <span>
          活跃 <b>{calendar.activeDays}</b> 天
        </span>
        <span className="hm-dot">·</span>
        <span>
          最佳日{" "}
          <b className={calendar.bestDay ? toneClass(calendar.bestDay.net) : "muted"}>
            {calendar.bestDay ? signed(calendar.bestDay.net) : "—"}
          </b>
        </span>
        <span className="hm-dot">·</span>
        <span>
          最多连打 <b>{calendar.longestStreak}</b> 天
        </span>
      </div>

      <div className="heatmap-scroll">
        <div className="heatmap-board">
          <div className="heatmap-weekdays" aria-hidden="true">
            <span className="hm-corner" />
            {WEEKDAY_TICKS.map(([dow, label]) => (
              <span key={dow} className="hm-dow">
                {label}
              </span>
            ))}
          </div>
          <div className="heatmap-weeks">
            {calendar.columns.map((colDays, colIdx) => {
              const monthLabel = monthByCol.get(colIdx) || "";
              return (
                <div key={colIdx} className="hm-col">
                  <span className="hm-month" aria-hidden="true">
                    {monthLabel}
                  </span>
                  {colDays.map((day) => {
                    const lvClass = day.future
                      ? "hm-future"
                      : !day.active
                        ? "hm-empty"
                        : day.level === 0
                          ? "hm-lv-even"
                          : day.level > 0
                            ? `hm-lv-p${day.level}`
                            : `hm-lv-n${Math.abs(day.level)}`;
                    const isSelected = selectedDate === day.date;
                    const tip = day.active
                      ? `${day.date} · ${day.gamesCount} 场 ${day.handsCount} 局 · ${signed(day.net)}`
                      : day.date;

                    if (day.active && !day.future) {
                      return (
                        <button
                          key={day.date}
                          type="button"
                          className={`hm-cell ${lvClass}${isSelected ? " is-selected" : ""}`}
                          data-hm-date={day.date}
                          data-hm-level={day.level}
                          aria-pressed={isSelected}
                          aria-label={`筛选 ${tip}`}
                          title={tip}
                          onClick={() =>
                            onSelectDate(isSelected ? "" : day.date)
                          }
                        />
                      );
                    }
                    return (
                      <span
                        key={day.date}
                        className={`hm-cell ${lvClass}`}
                        data-hm-date={day.date}
                        title={tip}
                        aria-hidden="true"
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {selectedDate && (
        <div className="heatmap-selection" role="status">
          <span>
            已选日期 <b>{selectedDate}</b>
            {selectedCell && selectedCell.active && (
              <>
                {" · "}
                {selectedCell.gamesCount} 场 {selectedCell.handsCount} 局 ·{" "}
                <b className={toneClass(selectedCell.net)}>
                  {signed(selectedCell.net)}
                </b>
              </>
            )}
          </span>
          <button
            type="button"
            className="hm-clear-btn"
            onClick={() => onSelectDate("")}
          >
            清除
          </button>
        </div>
      )}
    </div>
  );
}
