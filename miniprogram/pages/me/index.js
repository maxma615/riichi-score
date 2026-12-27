const { api, error } = require("../../utils/api");
const {
  gameRows,
  groupResult,
  reviewModel,
  localStamp,
} = require("../../utils/score-history");
const { THEMES, saveTheme, themedPage } = require("../../theme");

themedPage(Page, wx, {
  data: {
    themes: THEMES,
    focusOptions: [
      { key: "", text: "全部" },
      { key: "win", text: "和牌" },
      { key: "loss", text: "放铳" },
      { key: "paid", text: "被自摸" },
      { key: "reach", text: "立直" },
      { key: "mangan", text: "满贯+" },
      { key: "draw", text: "流局" },
    ],
    analysisTab: "trend",
    peerSort: "net",
    range: "month",
    byHand: false,
    focus: "",
    refine: false,
    compact: false,
    month: "",
    games: [],
    topPeers: [],
    sortedPeers: [],
    query: "",
    players: 0,
    rounds: 0,
    status: "",
    all: false,
    limit: 16,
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
  chooseTheme(e) {
    try {
      saveTheme(wx, this, e.currentTarget.dataset.theme);
    } catch {
      error(Error("主题保存失败，请检查设备存储空间"));
    }
  },
  month(e) {
    const [year, month] = this.data.month.split("-").map(Number);
    const d = new Date(
      Date.UTC(year, month - 1 + Number(e.currentTarget.dataset.step), 1),
    );
    this.selectMonth(d.toISOString().slice(0, 7));
  },
  selectMonth(month) {
    this.setData({
      month,
      range: "month",
      all: false,
      picking: false,
      limit: 16,
    });
    this.refresh();
  },
  pickMonth(e) {
    const m = e.currentTarget.dataset.month;
    if (m === "__all__") {
      this.setData({ range: "all", all: true, picking: false, limit: 16 });
      this.refresh();
    } else this.selectMonth(m);
  },
  picker() {
    this.setData({ picking: !this.data.picking });
  },
  switchAnalysisTab(e) {
    this.setData({ analysisTab: e.currentTarget.dataset.tab });
  },
  sortPeers(e) {
    this.setData({ peerSort: e.currentTarget.dataset.sort });
    this.refresh();
  },
  filterPeer(e) {
    const name = e.currentTarget.dataset.name;
    this.setData({
      query: name,
      refine: true,
      analysisTab: "trend",
      limit: 16,
    });
    this.refresh();
  },
  quickPeer(e) {
    const name = e.currentTarget.dataset.name;
    const cur = this.data.query.trim().split(/\s+/).filter(Boolean);
    const idx = cur.findIndex((t) => t.toLowerCase() === name.toLowerCase());
    if (idx >= 0) cur.splice(idx, 1);
    else cur.push(name);
    this.setData({ query: cur.join(" "), limit: 16 });
    this.refresh();
  },
  refresh() {
    const {
      query,
      players,
      rounds,
      status,
      month,
      range,
      all,
      limit,
      peerSort,
    } = this.data;
    const effectiveRange = all ? "all" : range;
    const days =
      effectiveRange === "30d" ? 30 : effectiveRange === "90d" ? 90 : 0;
    const rows = gameRows(this.rows || [], {
      query,
      players,
      rounds,
      status,
      month: effectiveRange === "month" ? month : "",
      days,
    });
    const { points, entries, ...report } = reviewModel(
      rows,
      this.data.byHand,
      this.data.focus,
    );
    for (const v of points) {
      v.shortDate = effectiveRange === "all" ? v.at.slice(0, 10) : v.at.slice(5);
      v.key = v.id + "-" + v.index;
    }
    this.points = points;
    this.selected = points.length - 1;
    const segments = [];
    if (points.length === 1) {
      const v = points[0];
      const dx = v.x * 5.34,
        dy = v.y * 1.9 - report.zero * 1.9;
      segments.push({
        x: 0,
        y: report.zero * 1.9,
        width: Math.hypot(dx, dy) + 1,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    } else {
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
    }
    const sortedPeers = [...(report.peers || [])].sort((a, b) =>
      peerSort === "direct"
        ? b.directNet - a.directNet || b.net - a.net
        : peerSort === "hands"
          ? b.hands - a.hands || b.net - a.net
          : b.net - a.net || a.name.localeCompare(b.name),
    );
    const hasFilter = !!(query.trim() || players || rounds || status);
    const scopeLabel =
      effectiveRange === "all"
        ? "全部"
        : effectiveRange === "30d"
          ? "近30天"
          : effectiveRange === "90d"
            ? "近90天"
            : month;
    this.setData({
      report,
      sortedPeers,
      segments,
      point: points[points.length - 1] || null,
      plays: this.data.byHand ? entries.slice(0, limit) : [],
      visibleCount: this.data.byHand ? entries.length : rows.length,
      games: rows
        .slice(0, limit)
        .map(({ events, names, memberIds, ...game }) => ({
          ...game,
          lengthLabel:
            game.rounds === 1 ? "·东风" : game.rounds === 2 ? "·半庄" : "",
          shortDate:
            effectiveRange === "all"
              ? game.date
              : game.date.slice(5) + " " + game.time,
        })),
      count: rows.length,
      scopeLabel,
      hasFilter,
      group: hasFilter ? groupResult(rows) || `已筛选 · 命中 ${rows.length} 场` : "",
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
    if (key === "range")
      this.setData({ range: value, all: value === "all", picking: false });
    if (key === "view") this.setData({ byHand: value === "hand", focus: "" });
    if (key === "focus") this.setData({ focus: value });
    if (key === "players") this.setData({ players: Number(value) });
    if (key === "rounds") this.setData({ rounds: Number(value) });
    if (key === "review")
      this.setData(
        this.data.status === "review"
          ? { status: "" }
          : {
              status: "review",
              range: "all",
              all: true,
              query: "",
              players: 0,
              rounds: 0,
            },
      );
    if (key === "status")
      this.setData({ status: this.data.status === value ? "" : value });
    if (key === "all")
      this.setData({
        all: !this.data.all,
        range: !this.data.all ? "all" : "month",
      });
    if (key === "clear")
      this.setData({ players: 0, rounds: 0, status: "", query: "" });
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
      const games = cachedGames ?? (await api("/api/rooms?review=1"));
      if (epoch !== this.epoch) return;
      if (
        !this.rows &&
        games.length &&
        !games.some((g) =>
          localStamp(g.updatedAt ?? null).startsWith(this.data.month),
        )
      )
        this.setData({ range: "all", all: true });
      this.rows = games;
      const peerFreq = new Map();
      for (const g of games) {
        (g.names || []).forEach((name, idx) => {
          if (idx === g.mySeat || !name || name === "空位") return;
          peerFreq.set(name, (peerFreq.get(name) || 0) + 1);
        });
      }
      const topPeers = [...peerFreq.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 6)
        .map(([name]) => name);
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
      const autoAll =
        this.data.all ||
        (!games.some((g) => g.updatedAt) && games.length > 0);
      this.setData({
        loaded: true,
        hasGames: games.length > 0,
        reviewTables: games.filter((g) => g.reviewCount).length,
        months,
        topPeers,
        all: autoAll,
        range: autoAll ? "all" : this.data.range,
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
