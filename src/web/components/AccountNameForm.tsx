import { useState, type FormEvent } from "react";
import { api } from "../api";
import type { User } from "../types";

interface AccountNameFormProps {
  name?: string;
  onChanged: (profile: User) => Promise<void> | void;
}

export function AccountNameForm({ name, onChanged }: AccountNameFormProps) {
  const [value, setValue] = useState(name || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      if (name) {
        const result = await api<User>("/api/profile", { name: value });
        await onChanged(result);
      } else {
        const result = await api<{ user: User }>("/api/session", {
          name: value,
        });
        await onChanged(result.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "请求失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card">
      <h2>{name ? "我的名字" : "用户名登录"}</h2>
      <form id="account-name-form" onSubmit={handleSubmit}>
        <label>
          用户名 / 昵称
          <input
            name="username"
            required
            maxLength={24}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="输入中文或英文名字"
            autoComplete="username"
          />
        </label>
        <p className="muted">
          {name
            ? "改名后，其他浏览器用新名字登录。历史记录会同步显示新名字。"
            : "已有名字直接登录；新名字自动创建账号。"}
        </p>
        <button className="primary" type="submit" disabled={submitting}>
          {name ? "保存名字" : "登录 / 创建账号"}
        </button>
        <p role="status">{error}</p>
      </form>
    </div>
  );
}
