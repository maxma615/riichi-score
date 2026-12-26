const { api, avatar, error } = require("../../utils/api");
const {
  gameRows,
  groupResult,
  localStamp,
  signed,
} = require("../../utils/score-history");
const { THEMES, themedPage, saveTheme } = require("../../theme");
themedPage(Page, wx, {
  data: {
    themes: THEMES,
    month: "",
    stats: null,
    profile: null,
    games: [],
    query: "",
    players: 0,
    status: "",
    all: false,
    limit: 16,
    expanded: false,
    months: [],
    picking: false,
  },
  onLoad() {
    const today = localStamp().slice(0, 7);
    this.setData({ month: today, today });
  },
  onShow() {
    this.load();
  },
  month(e) {
    const [year, month] = this.data.month.split("-").map(Number);
    const d = new Date(
      Date.UTC(year, month - 1 + Number(e.currentTarget.dataset.step), 1),
    );
    this.selectMonth(d.toISOString().slice(0, 7));
  },
  selectMonth(month) {
    this.setData({ month, stats: null, all: false, picking: false, limit: 16 });
    this.refresh();
    this.load(this.rows);
  },
  pickMonth(e) {
    this.selectMonth(e.currentTarget.dataset.month);
  },
  picker() {
    this.setData({ picking: !this.data.picking });
  },
  expand() {
    this.setData({ expanded: !this.data.expanded });
  },
  refresh() {
    const { query, players, status, month, all, limit } = this.data;
    const rows = gameRows(this.rows || [], {
      query,
      players,
      status,
      month: all ? "" : month,
    });
    this.setData({
      games: rows.slice(0, limit),
      count: rows.length,
      group: query.trim() || status || players || all ? groupResult(rows) : "",
    });
  },
  filter(e) {
    const { key, value } = e.currentTarget.dataset;
    if (key === "players") this.setData({ players: Number(value) });
    if (key === "review")
      this.setData(
        this.data.status === "review"
          ? { status: "" }
          : { status: "review", all: true, query: "", players: 0 },
      );
    if (key === "status")
      this.setData({ status: this.data.status === value ? "" : value });
    if (key === "all") this.setData({ all: !this.data.all });
    if (key === "clear") this.setData({ players: 0, status: "", query: "" });
    this.setData({ limit: 16 });
    this.refresh();
  },
  more() {
    this.setData({ limit: this.data.limit + 16 });
    this.refresh();
  },
  search(e) {
    this.setData({ query: e.detail.value, limit: 16 });
    this.refresh();
  },
  async load(cachedGames) {
    const epoch = (this.epoch = (this.epoch || 0) + 1);
    try {
      const [profile, stats, games] = await Promise.all([
        api("/api/profile"),
        api("/api/stats?month=" + this.data.month),
        cachedGames ?? api("/api/rooms"),
      ]);
      if (epoch !== this.epoch) return;
      this.rows = games;
      profile.avatar = avatar(profile.avatar);
      stats.peers = stats.peers.map((p) => ({
        ...p,
        avatar: avatar(p.avatar),
      }));
      stats.total = signed(stats.net ?? 0);
      if (this.data.month !== this.data.today && stats.summary)
        stats.summary = stats.summary.replace("本月", "该月");
      const months = [
        ...new Set(
          [
            this.data.today,
            ...games.map((g) => localStamp(g.updatedAt ?? null).slice(0, 7)),
          ].filter(Boolean),
        ),
      ]
        .sort()
        .reverse();
      this.setData({
        profile,
        loaded: true,
        hasGames: games.length > 0,
        reviewTables: games.filter((g) => g.reviewCount).length,
        stats,
        months,
        all:
          this.data.all ||
          (!games.some((g) => g.updatedAt) && games.length > 0),
      });
      this.refresh();
    } catch (e) {
      if (epoch === this.epoch) error(e);
    }
  },
  firstGame() {
    wx.switchTab({ url: "/pages/room/index" });
  },
  openHistory(e) {
    wx.setStorageSync("roomId", e.currentTarget.dataset.id);
    wx.setStorageSync("roomMode", "history");
    wx.switchTab({ url: "/pages/room/index" });
  },
  chooseTheme(e) {
    try {
      saveTheme(wx, this, e.currentTarget.dataset.theme);
    } catch {
      error(Error("主题保存失败，请检查设备存储空间"));
    }
  },
  profile() {
    wx.navigateTo({ url: "/pages/profile/index" });
  },
});
