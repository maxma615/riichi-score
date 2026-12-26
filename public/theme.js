// Run before CSS so the saved theme is used on the first paint.
(() => {
  const key = "riichi-score-theme";
  const themes = [
    {
      id: "ink",
      name: "松间水墨",
      note: "宣纸 · 松绿",
      color: "#f6f2e8",
      dark: false,
    },
    {
      id: "gemini",
      name: "Gemini",
      note: "暖白 · 天空蓝",
      color: "#faf9f9",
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
      color: "#08090a",
      dark: true,
    },
    {
      id: "supabase",
      name: "Supabase",
      note: "夜翠桌 · 翡翠",
      color: "#121212",
      dark: true,
    },
  ];
  const byId = Object.fromEntries(themes.map((t) => [t.id, t]));
  window.RIICHI_THEMES = themes;

  function apply(value) {
    const meta = byId[value] || byId.ink;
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
    apply("ink");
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
