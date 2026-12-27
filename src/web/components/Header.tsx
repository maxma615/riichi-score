import { User as UserIcon } from "lucide-react";
import type { TabKey, User } from "../types";
import { BrandMarkSvg } from "./Visuals";

interface HeaderProps {
  user: User | null;
  activeTab: TabKey;
  onOpenProfile: () => void;
}

export function Header({ user, activeTab, onOpenProfile }: HeaderProps) {
  const isProfile = activeTab === "profile";
  return (
    <header>
      <a className="brand" href="./">
        <BrandMarkSvg />
        <span>雀叙牌谱</span>
      </a>
      <button
        type="button"
        id="account"
        aria-label="我的"
        className={isProfile ? "active" : undefined}
        aria-current={isProfile ? "page" : undefined}
        onClick={onOpenProfile}
      >
        <UserIcon strokeWidth={1.6} aria-hidden="true" />
        <span>我的</span>
        <span className="nickname">{user?.name || ""}</span>
      </button>
    </header>
  );
}
