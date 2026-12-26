const { api, nonce, error } = require("../../utils/api");
const { roundStatus, settlementView } = require("../../utils/settlement-view");
const {
  FU,
  points,
  targetPoints,
  abortOptions,
} = require("../../utils/scoring");
const { themedPage } = require("../../theme");
themedPage(Page, wx, {
  data: {
    room: null,
    kind: "win",
    method: "",
    fu: FU,
    yakumans: [
      "普通符番",
      "役满",
      "2倍役满",
      "3倍役满",
      "4倍役满",
      "5倍役满",
      "6倍役满",
    ],
    han: 3,
    fuIndex: 2,
    winners: [],
    winForms: [],
    winnerFlags: [],
    offender: -1,
    loser: -1,
    riichi: [],
    tenpai: [],
    nagashi: [],
    nagashiFlags: [],
    maxWinners: 2,
    abortReason: "",
    showReasons: false,
    showNagashi: false,
    yakuman: 0,
    saving: false,
    preview: null,
  },
  onLoad(o) {
    this.id = o.id;
    this.load();
  },
  backToTable() {
    wx.navigateBack();
  },
  async load() {
    try {
      const room = await api("/api/rooms/" + this.id);
      if (
        room.finished ||
        room.members.some((m) => !m) ||
        room.dealerSelected === false
      ) {
        this.setData({
          blocked: room.finished
            ? "这场牌局已结束。"
            : "请先坐满并选择起庄玩家。",
        });
        return;
      }
      const ranked = !!targetPoints(room.rules);
      this.setData({
        room,
        ranked,
        maxWinners: ranked ? room.rules.players - 1 : 2,
        abortOptions: abortOptions(room.rules.players),
        status: roundStatus(room),
        names: room.members.map((m) => m?.name || "空位"),
        winForms: room.members.map((_, seat) => ({
          seat,
          han: 3,
          fuIndex: 2,
          yakuman: 0,
        })),
      });
      this.refresh();
    } catch (e) {
      this.setData({ loadError: e.message || "牌桌加载失败" });
    }
  },
  choose(e) {
    if (
      e.currentTarget.dataset.key === "method" &&
      e.currentTarget.dataset.value === "tsumo" &&
      this.data.winners.length > 1
    )
      return;
    this.setData({
      [e.currentTarget.dataset.key]: e.currentTarget.dataset.value,
    });
    this.nonce = null;
    this.refresh();
  },
  selectWinner(e) {
    const seat = Number(e.currentTarget.dataset.seat),
      d = this.data;
    let winners;
    if (d.winners.includes(seat)) winners = d.winners.filter((s) => s !== seat);
    else if (d.winners.length < d.maxWinners) winners = [...d.winners, seat];
    else return;
    this.setData({
      winners,
      loser: winners.includes(d.loser) ? -1 : d.loser,
      method: winners.length > 1 && d.method === "tsumo" ? "ron" : d.method,
    });
    this.nonce = null;
    this.refresh();
  },
  selectLoser(e) {
    const loser = Number(e.currentTarget.dataset.seat);
    if (this.data.winners.includes(loser)) return;
    this.setData({ loser });
    this.nonce = null;
    this.refresh();
  },
  chooseYakuman(e) {
    const { seat, value } = e.currentTarget.dataset;
    this.setData({ ["winForms[" + seat + "].yakuman"]: Number(value) });
    this.nonce = null;
    this.refresh();
  },
  stepHan(e) {
    const { seat, step } = e.currentTarget.dataset;
    const han = Math.max(
      1,
      Math.min(100, this.data.winForms[seat].han + Number(step)),
    );
    this.setData({ ["winForms[" + seat + "].han"]: han });
    this.nonce = null;
    this.refresh();
  },
  chooseFu(e) {
    const { seat, index } = e.currentTarget.dataset;
    if (!this.data.fuChoices[seat][index].valid) return;
    this.setData({ ["winForms[" + seat + "].fuIndex"]: Number(index) });
    this.nonce = null;
    this.refresh();
  },
  toggleRiichi(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const riichi = this.data.riichi.includes(seat)
      ? this.data.riichi.filter((s) => s !== seat)
      : [...this.data.riichi, seat];
    this.setData({
      riichi,
      riichiFlags: this.data.names.map((_, i) => riichi.includes(i)),
    });
    this.nonce = null;
    this.refresh();
  },
  toggleNagashi(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const selected = this.data.nagashi;
    const nagashi = selected.includes(seat)
      ? selected.filter((i) => i !== seat)
      : [...selected, seat];
    this.setData({
      nagashi,
      nagashiFlags: this.data.names.map((_, i) => nagashi.includes(i)),
    });
    this.nonce = null;
    this.refresh();
  },
  toggleReasons() {
    this.setData({ showReasons: !this.data.showReasons });
  },
  toggleNagashiOptions() {
    this.setData({ showNagashi: !this.data.showNagashi });
  },
  setAbort(e) {
    const reason = e.currentTarget.dataset.reason;
    this.setData({
      showReasons: false,
      abortReason: this.data.abortReason === reason ? "" : reason,
    });
    this.nonce = null;
    this.refresh();
  },
  toggleTenpai(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const tenpai = this.data.tenpai.includes(seat)
      ? this.data.tenpai.filter((s) => s !== seat)
      : [...this.data.tenpai, seat];
    this.setData({
      tenpai,
      tenpaiFlags: this.data.names.map((_, i) => tenpai.includes(i)),
    });
    this.nonce = null;
    this.refresh();
  },
  event() {
    const d = this.data;
    if (d.kind === "chombo") {
      if (d.offender < 0) throw Error("请选择违规玩家");
      return { kind: d.kind, offender: d.offender };
    }
    if (d.kind === "draw")
      return {
        kind: d.kind,
        tenpai: d.tenpai,
        riichi: d.riichi,
        ...(d.ranked ? { nagashi: d.nagashi } : {}),
      };
    if (d.kind === "abort")
      return {
        kind: d.kind,
        riichi: d.abortReason === "四家立直" ? [0, 1, 2, 3] : d.riichi,
        ...(d.abortReason ? { abortReason: d.abortReason } : {}),
      };
    if (d.kind === "win") {
      if (!d.winners.length) throw Error("请选择和牌玩家");
      if (!d.method) throw Error("请选择自摸或荣和");
      if (d.method === "ron" && d.loser < 0) throw Error("请选择放铳玩家");
    }
    return {
      kind: d.kind,
      method: d.method,
      loser: d.loser,
      riichi: d.riichi,
      tenpai: d.tenpai,
      winners: d.winners.map((seat) => ({
        seat,
        han: d.winForms[seat].han,
        fu: d.fu[d.winForms[seat].fuIndex],
        yakuman: d.winForms[seat].yakuman,
      })),
    };
  },
  refresh() {
    const method = this.data.method;
    const fuChoices = this.data.winForms.map((form, seat) => {
      const valid = (fu) => {
        try {
          points({ han: form.han, fu, method });
          return true;
        } catch {
          return false;
        }
      };
      if (!valid(FU[form.fuIndex]))
        this.setData({ ["winForms[" + seat + "].fuIndex"]: 2 });
      return FU.map((fu, index) => ({ fu, index, valid: valid(fu) }));
    });
    this.setData({
      fuChoices,
      winnerFlags:
        this.data.names?.map((_, i) => this.data.winners.includes(i)) || [],
    });
    try {
      const event = this.event();
      const details = settlementView(this.data.room, event);
      this.setData({
        preview: details.rows,
        details,
        error: "",
      });
    } catch (e) {
      this.setData({
        preview: null,
        details: null,
        error: e.message,
      });
    }
  },
  async save() {
    if (this.data.blocked || this.data.saving || !this.data.preview) return;
    this.nonce = this.nonce || nonce();
    this.setData({ saving: true });
    try {
      await api("/api/rooms/" + this.id + "/events", "POST", {
        action: "record",
        version: this.data.room.version,
        nonce: this.nonce,
        event: this.event(),
      });
      wx.navigateBack();
    } catch (e) {
      if ([403, 404, 409].includes(e.status)) {
        this.setData({
          blocked: "牌桌已变化，本次未提交。请返回核对最新记录。",
          preview: null,
          details: null,
        });
      } else error(e);
    } finally {
      this.setData({ saving: false });
    }
  },
});
