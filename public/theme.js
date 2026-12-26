// Run before CSS so the saved theme is used on the first paint.
(() => {
  const key = "riichi-score-theme";
  function apply(value) {
    const theme = value === "gemini" ? "gemini" : "ink";
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content =
      theme === "ink" ? "#f6f3eb" : "#ffffff";
    for (const button of document.querySelectorAll("[data-set-theme]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.setTheme === theme),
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
    const theme = button.dataset.setTheme;
    apply(theme);
    const status = document.getElementById("theme-status");
    try {
      localStorage.setItem(key, theme);
      status.textContent = "已保存到当前浏览器。";
    } catch {
      status.textContent = "浏览器禁止保存设置，主题仅在本页生效。";
    }
  });
})();
