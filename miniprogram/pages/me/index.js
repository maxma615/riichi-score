const { api, avatar, error } = require("../../utils/api");
const {
  gameRows,
  groupResult,
  reviewModel,
  localStamp,
  signed,
} = require("../../utils/score-history");
const { themedPage } = require("../../theme");
themedPage(Page, wx, {
  data: {
    focusOptions: [
      { key: "", text: "全部" },
      { key: "win", text: "和牌" },
      { key: "loss", text: "放铳" },
      { key: "paid", text: "被自摸" },
    ],
    byHand: false,
    focus: "",
    refine: false,
    compact: false,
    month: "",
    stats: null,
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
    const { points, entries, ...report } = reviewModel(
      rows,
      this.data.byHand,
      this.data.focus,
    );
    for (const v of points) {
      v.shortDate = all ? v.at.slice(0, 10) : v.at.slice(5);
      v.key = v.id + "-" + v.index;
    }
    this.points = points;
    this.selected = points.length - 1;
    // Cap chart nodes while preserving each bucket's high and low.
    const segments = [];
    let x = 0,
      y = report.zero * 1.9;
    const stride = Math.max(1, Math.ceil(points.length / 120));
    for (let i = 0; i < points.length; i += stride) {
      const part = points.slice(i, i + stride);
      const hi = part.reduce((a, b) => (a.y < b.y ? a : b));
      const lo = part.reduce((a, b) => (a.y > b.y ? a : b));
      for (const v of [...new Set([hi, lo, part[part.length - 1]])].sort(
        (a, b) => a.x - b.x,
      )) {
        const dx = v.x * 5.34 - x,
          dy = v.y * 1.9 - y;
        segments.push({
          x,
          y,
          width: Math.hypot(dx, dy) + 1,
          angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        });
        x += dx;
        y += dy;
      }
    }
    this.setData({
      report,
      segments,
      point: points[points.length - 1] || null,
      plays: this.data.byHand ? entries.slice(0, limit) : [],
      visibleCount: this.data.byHand ? entries.length : rows.length,
      games: rows
        .slice(0, limit)
        .map(({ events, names, ...game }) => ({
          ...game,
          shortDate: all ? game.date : game.date.slice(5) + " " + game.time,
        })),
      count: rows.length,
      group: query.trim() || status || players || all ? groupResult(rows) : "",
    });
  },
  toggleChart() {
    this.setData({ compact: !this.data.compact });
    this.refresh();
  },
  refine() {
    this.setData({ refine: !this.data.refine });
  },
  axis(e) {
    const touch = e.touches[0];
    if (!touch || !this.points?.length) return;
    const move = ({ left, width }) => {
      const i = Math.min(
        this.points.length - 1,
        Math.max(
          0,
          Math.round(((touch.clientX - left) * this.points.length) / width) - 1,
        ),
      );
      if (i !== this.selected) {
        this.selected = i;
        this.setData({ point: this.points[i] });
      }
    };
    if (e.type === "touchstart" || !this.box)
      wx.createSelectorQuery()
        .in(this)
        .select("#plot")
        .boundingClientRect((box) => {
          if (box) {
            this.box = box;
            move(box);
          }
        })
        .exec();
    else move(this.box);
  },
  filter(e) {
    const { key, value } = e.currentTarget.dataset;
    if (key === "view") this.setData({ byHand: value === "hand", focus: "" });
    if (key === "focus") this.setData({ focus: value });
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
      const [stats, games] = await Promise.all([
        api("/api/stats?month=" + this.data.month),
        cachedGames ?? api("/api/rooms?review=1"),
      ]);
      if (epoch !== this.epoch) return;
      if (
        !this.rows &&
        games.length &&
        !games.some((g) =>
          localStamp(g.updatedAt ?? null).startsWith(this.data.month),
        )
      )
        this.setData({ all: true });
      this.rows = games;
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
    const { id, index } = e.currentTarget.dataset;
    wx.setStorageSync(
      "reviewHand",
      index != null && index !== "" ? { id, index: Number(index) } : null,
    );
    wx.setStorageSync("roomId", id);
    wx.setStorageSync("roomMode", "history");
    wx.switchTab({ url: "/pages/room/index" });
  },
  profile() {
    wx.navigateTo({ url: "/pages/profile/index" });
  },
});
