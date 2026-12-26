const key = "riichi-score-theme";
function readTheme(wx) {
  try {
    return wx.getStorageSync?.(key) === "gemini" ? "gemini" : "ink";
  } catch {
    return "ink";
  }
}

function applyTheme(wx, page, theme) {
  if (page.data.theme !== theme) page.setData({ theme });
  const blue = theme === "gemini";
  const backgroundColor = blue ? "#ffffff" : "#f6f3eb";
  wx.setNavigationBarColor?.({ frontColor: "#000000", backgroundColor });
  wx.setBackgroundColor?.({ backgroundColor });
  wx.setTabBarStyle?.({
    color: blue ? "#49576d" : "#5f655d",
    selectedColor: blue ? "#135ac2" : "#a83523",
    backgroundColor: blue ? "#ffffff" : "#fffcf5",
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
  if (theme !== "ink" && theme !== "gemini") return;
  wx.setStorageSync(key, theme);
  applyTheme(wx, page, theme);
}
module.exports = { themedPage, saveTheme };
