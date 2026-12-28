// Run before CSS so the saved theme is used on the first paint.
(() => {
  const key = "riichi-score-theme";
  const themes = [
    {
      id: "gemini",
      name: "Google 浅白",
      note: "纯白 · 谷歌蓝",
      color: "#ffffff",
      dark: false,
    },
    {
      id: "ink",
      name: "松间水墨",
      note: "宣纸 · 松绿",
      color: "#f8f6f0",
      dark: false,
    },
    {
      id: "claude",
      name: "Claude",
      note: "象牙纸 · 陶土",
      color: "#faf9f5",
      dark: false,
    },
    {
      id: "linear",
      name: "Linear",
      note: "深空夜 · 紫蓝",
      color: "#0c0d0f",
      dark: true,
    },
    {
      id: "supabase",
      name: "Supabase",
      note: "夜翠桌 · 翡翠",
      color: "#121212",
      dark: true,
    },
    {
      id: "mleague",
      name: "M-League 演播室",
      note: "纯黑 · 演播金",
      color: "#090b10",
      dark: true,
    },
  ];
  const byId = Object.fromEntries(themes.map((t) => [t.id, t]));
  window.RIICHI_THEMES = themes;

  function apply(value) {
    const meta = byId[value] || byId.gemini;
    document.documentElement.dataset.theme = meta.id;
    document.documentElement.style.colorScheme = meta.dark ? "dark" : "light";
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = meta.color;
    for (const button of document.querySelectorAll("[data-set-theme]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.setTheme === meta.id),
      );
    }
  }
  try {
    apply(localStorage.getItem(key));
  } catch {
    apply("gemini");
  }
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-set-theme]");
    if (!button) return;
    const meta = byId[button.dataset.setTheme];
    if (!meta) return;
    apply(meta.id);
    const status = document.getElementById("theme-status");
    try {
      localStorage.setItem(key, meta.id);
      if (status) status.textContent = `已切换为「${meta.name}」，保存于本机。`;
    } catch {
      if (status) status.textContent = "浏览器禁止保存设置，主题仅在本页生效。";
    }
  });
})();
