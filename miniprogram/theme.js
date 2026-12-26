const key = "riichi-score-theme";
const THEMES = [
  {
    id: "ink",
    name: "松间水墨",
    note: "宣纸 · 松绿",
    dark: false,
    bg: "#f6f2e8",
    tabBg: "#fffcf5",
    tabColor: "#5f655d",
    tabSelected: "#a83523",
  },
  {
    id: "gemini",
    name: "Gemini",
    note: "暖白 · 天空蓝",
    dark: false,
    bg: "#faf9f9",
    tabBg: "#ffffff",
    tabColor: "#444746",
    tabSelected: "#0b57d0",
  },
  {
    id: "claude",
    name: "Claude",
    note: "象牙纸 · 陶土",
    dark: false,
    bg: "#faf9f5",
    tabBg: "#faf9f5",
    tabColor: "#6c6a64",
    tabSelected: "#9c4b32",
  },
  {
    id: "linear",
    name: "Linear",
    note: "深空夜 · 紫蓝",
    dark: true,
    bg: "#08090a",
    tabBg: "#0c0d0f",
    tabColor: "#8a8f98",
    tabSelected: "#9fa8ff",
  },
  {
    id: "supabase",
    name: "Supabase",
    note: "夜翠桌 · 翡翠",
    dark: true,
    bg: "#121212",
    tabBg: "#161616",
    tabColor: "#9a9a9a",
    tabSelected: "#3ecf8e",
  },
];
const byId = Object.fromEntries(THEMES.map((t) => [t.id, t]));

function readTheme(wx) {
  try {
    const saved = wx.getStorageSync?.(key);
    return byId[saved] ? saved : "ink";
  } catch {
    return "ink";
  }
}

function applyTheme(wx, page, theme) {
  const meta = byId[theme] || byId.ink;
  if (page.data.theme !== meta.id) page.setData({ theme: meta.id });
  wx.setNavigationBarColor?.({
    frontColor: meta.dark ? "#ffffff" : "#000000",
    backgroundColor: meta.bg,
  });
  wx.setBackgroundColor?.({ backgroundColor: meta.bg });
  wx.setTabBarStyle?.({
    color: meta.tabColor,
    selectedColor: meta.tabSelected,
    backgroundColor: meta.tabBg,
    borderStyle: meta.dark ? "white" : "black",
    // Non-tab pages pick up the change when the tab becomes visible again.
    fail() {},
  });
}

function themedPage(Page, wx, options) {
  const show = options.onShow;
  options.data.theme = readTheme(wx);
  options.onShow = function (...args) {
    applyTheme(wx, this, readTheme(wx));
    return show?.apply(this, args);
  };
  Page(options);
}

function saveTheme(wx, page, theme) {
  if (!byId[theme]) return;
  wx.setStorageSync(key, theme);
  applyTheme(wx, page, theme);
}
module.exports = { THEMES, themedPage, saveTheme };
