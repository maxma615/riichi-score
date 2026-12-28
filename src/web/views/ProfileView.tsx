import { useEffect, useState } from "react";
import { Palette, Pencil } from "lucide-react";
import type { ThemeMeta, User } from "../types";
import { AccountNameForm } from "../components/AccountNameForm";
import { ThemePreviewSvg } from "../components/Visuals";

const FALLBACK_THEMES: ThemeMeta[] = [
  { id: "gemini", name: "Google 浅白", note: "纯白 · 谷歌蓝", color: "#ffffff", dark: false },
  { id: "ink", name: "松间水墨", note: "宣纸 · 松绿", color: "#f8f6f0", dark: false },
  { id: "claude", name: "Claude", note: "象牙纸 · 陶土", color: "#faf9f5", dark: false },
  { id: "linear", name: "Linear", note: "深空夜 · 紫蓝", color: "#0c0d0f", dark: true },
  { id: "supabase", name: "Supabase", note: "夜翠桌 · 翡翠", color: "#121212", dark: true },
  { id: "mleague", name: "M-League 演播室", note: "纯黑 · 演播金", color: "#090b10", dark: true },
];

interface ProfileViewProps {
  active: boolean;
  user: User | null;
  onBack: () => void;
  onEditProfile: () => void;
  onAccountChanged: (profile: User) => Promise<void>;
}

export function ProfileView({
  active,
  user,
  onBack,
  onEditProfile,
  onAccountChanged,
}: ProfileViewProps) {
  const choices = window.RIICHI_THEMES || FALLBACK_THEMES;
  const [selectedTheme, setSelectedTheme] = useState(
    () => document.documentElement.dataset.theme || "gemini",
  );
  const [themeStatus, setThemeStatus] = useState("点选即刻切换，保存于本机");

  useEffect(() => {
    if (active) {
      setSelectedTheme(document.documentElement.dataset.theme || "gemini");
    }
  }, [active]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "riichi-score-theme" || e.key === null) {
        setSelectedTheme(document.documentElement.dataset.theme || "gemini");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <>
      <div className="between page-heading profile-heading">
        <button
          type="button"
          id="profile-back"
          className="text-button"
          onClick={onBack}
        >
          ‹ 返回
        </button>
        <h1 className="ledger-title">我的</h1>
        <span className="profile-spacer" aria-hidden="true" />
      </div>
      <section className="profile-band" aria-label="个人资料">
        {user ? (
          <>
            <div className="band-head">
              <h2>账号</h2>
              <small className="muted">所有牌桌同步此昵称</small>
            </div>
            <div className="identity-line">
              <div className="identity-user">
                <span className="avatar-badge" aria-hidden="true">
                  {user.name.slice(0, 1)}
                </span>
                <div>
                  <b>{user.name}</b>
                  <small className="muted">本机已登录</small>
                </div>
              </div>
              <button
                type="button"
                id="edit-profile"
                aria-haspopup="dialog"
                onClick={onEditProfile}
              >
                <Pencil strokeWidth={1.6} aria-hidden="true" />
                改昵称
              </button>
            </div>
          </>
        ) : (
          <div id="profile-login">
            {active && <AccountNameForm onChanged={onAccountChanged} />}
          </div>
        )}
      </section>
      <section className="profile-band" aria-label="界面主题">
        <div className="band-head">
          <h2>
            <Palette className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            <span>界面主题</span>
          </h2>
          <p id="theme-status" className="muted" role="status">
            {themeStatus}
          </p>
        </div>
        <div className="theme-options">
          {choices.map(({ id, name, note }) => (
            <button
              key={id}
              type="button"
              data-set-theme={id}
              aria-pressed={selectedTheme === id}
              aria-label={name}
              onClick={() => {
                setSelectedTheme(id);
                setThemeStatus(`已切换为「${name}」，保存于本机。`);
              }}
            >
              <ThemePreviewSvg id={id} />
              <span className="theme-caption">
                {name}
                <small>{note}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
