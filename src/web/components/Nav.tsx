import {
  Calculator,
  Dices,
  Grid3x3,
  Menu,
  TrendingUp,
} from "lucide-react";
import type { TabKey } from "../types";

interface NavProps {
  activeTab: TabKey;
  railOpen: boolean;
  onToggleRail: () => void;
  onSelectTab: (tab: TabKey) => void;
}

export function Nav({
  activeTab,
  railOpen,
  onToggleRail,
  onSelectTab,
}: NavProps) {
  return (
    <>
      <button
        type="button"
        id="rail-toggle"
        aria-controls="navigation"
        aria-label={railOpen ? "收起导航" : "展开导航"}
        aria-expanded={railOpen}
        onClick={onToggleRail}
      >
        <Menu strokeWidth={1.6} aria-hidden="true" />
      </button>
      <nav id="navigation" className="bottom-nav" aria-label="功能">
        <button
          type="button"
          id="room-tab"
          className={activeTab === "room" ? "active" : undefined}
          aria-current={activeTab === "room" ? "page" : undefined}
          aria-label="线下牌桌"
          onClick={() => onSelectTab("room")}
        >
          <Dices strokeWidth={1.6} aria-hidden="true" />
          <span>记分</span>
        </button>
        <button
          type="button"
          id="me-tab"
          className={activeTab === "me" ? "active" : undefined}
          aria-current={activeTab === "me" ? "page" : undefined}
          onClick={() => onSelectTab("me")}
        >
          <TrendingUp strokeWidth={1.6} aria-hidden="true" />
          <span>战绩</span>
        </button>
        <button
          type="button"
          id="quick-tab"
          className={activeTab === "quick" ? "active" : undefined}
          aria-current={activeTab === "quick" ? "page" : undefined}
          onClick={() => onSelectTab("quick")}
        >
          <Grid3x3 strokeWidth={1.6} aria-hidden="true" />
          <span>符番速查</span>
        </button>
        <button
          type="button"
          id="fu-tab"
          className={activeTab === "fu" ? "active" : undefined}
          aria-current={activeTab === "fu" ? "page" : undefined}
          onClick={() => onSelectTab("fu")}
        >
          <Calculator strokeWidth={1.6} aria-hidden="true" />
          <span>算符</span>
        </button>
      </nav>
    </>
  );
}
