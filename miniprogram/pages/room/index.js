const { seatDraft, editSeat, seatDrag } = require("../../utils/seat-order");
const {
  gameRows,
  handRows,
  localStamp,
  scorePath,
} = require("../../utils/score-history");
const { api, nonce, avatar, error, apiBase } = require("../../utils/api");
const { parseInvite } = require("../../utils/invite");
const { roundStatus, matchInfo } = require("../../utils/settlement-view");
const winds = ["东", "南", "西", "北"];
const { themedPage } = require("../../theme");
themedPage(Page, wx, {
  data: {
    room: null,
    players: 4,
    expandedHand: -1,
    rooms: [],
    invite: null,
    code: "",
    profile: null,
    qr: "",
    loading: false,
    kiriage: false,
    kazoe: true,
    rounds: 2,
  },
  onLoad(o) {
    const code = parseInvite(o.scene || o.join || "");
    if (code) this.setData({ code });
  },
  onShow() {
    this.load();
    this.timer = setInterval(() => {
      if (this.data.room && !this.data.loading) this.refresh().catch(() => {});
    }, 2000);
  },
  onHide() {
    this.dragCancel();
    clearInterval(this.timer);
  },
  onUnload() {
    clearInterval(this.timer);
  },
  async load() {
    this.setData({ loading: true });
    try {
      const profile = await api("/api/profile");
      profile.avatar = avatar(profile.avatar);
      this.setData({ profile });
      if (this.data.code) {
        const invite = await api("/api/invite?code=" + this.data.code);
        invite.seats = invite.seats.map((s) => ({
          ...s,
          wind: winds[s.seat],
          avatar: avatar(s.avatar),
        }));
        this.setData({ invite });
        return;
      }
      const id = wx.getStorageSync("roomId");
      if (id) {
        try {
          await this.openRoom(id, wx.getStorageSync("roomMode") !== "history");
          const target=wx.getStorageSync("reviewHand");
          if(target?.id===id && this.data.inHistory) {
            wx.removeStorageSync("reviewHand");
            if (this.data.history.some(h=>h.index===target.index))
              this.jumpHand({currentTarget:{dataset:target}});
          }
          return;
        } catch (e) {
          if (e.status !== 404 && e.status !== 403) throw e;
          wx.removeStorageSync("roomId");
        }
      }
      this.setData({
        room: null,
        rooms: gameRows(await api("/api/rooms")).slice(0, 5),
      });
    } catch (e) {
      error(e);
    } finally {
      this.setData({ loading: false });
    }
  },
  view(r) {
    const members = r.members.map((m, seat) => ({
      ...(m || {}),
      seat,
      wind: winds[(seat - r.dealer + r.rules.players) % r.rules.players],
      avatar: avatar(m?.avatar),
      score: r.scores[seat],
      delta: r.scores[seat] - r.rules.start,
      empty: !m,
      dealer: r.dealerSelected !== false && seat === r.dealer,
    }));
    const history = handRows(r);
    const missing = members.filter((m) => m.empty).length;
    if (
      this.data.sorting &&
      (this.sortRoom.id !== r.id || this.sortRoom.version !== r.version)
    ) {
      this.drag = null;
      this.setData({ sorting: false });
      if (!this.data.loading)
        wx.showToast?.({ icon: "none", title: "牌桌已更新，请重新调整座位" });
    }
    const circle = new Map();
    for (const h of r.history) {
      if (h.kind === "finish") continue;
      const c = Math.floor(h.hand / r.rules.players);
      if (!circle.has(c)) circle.set(c, Array(r.rules.players).fill(0));
      h.delta.forEach((n, i) => (circle.get(c)[i] += n));
    }
    this.setData({
      room: r,
      missing,
      preparing:
        !r.history.length && (missing > 0 || r.dealerSelected === false),
      choosingDealer: false,
      status: roundStatus(r),
      match: matchInfo(r),
      members,
      ranking: [...members].sort(
        (a, b) => b.score - a.score || a.seat - b.seat,
      ),
      history,
      flagged: history
        .filter((h) => h.warning)
        .map((h) => ({ index: h.index, label: h.label, honba: h.honba })),
      path: scorePath(history),
      stamp: localStamp(
        r.history[r.history.length - 1]?.createdAt ?? r.createdAt ?? null,
      ),
      round:
        (["东", "南", "西", "北"][Math.floor(r.hand / r.rules.players)] ||
          "延长") +
        ((r.hand % r.rules.players) + 1) +
        "局",
      circles: [...circle].map(([c, values]) => ({
        label: (["东", "南", "西", "北"][c] || "延长") + "圈",
        changes: values.map((value, i) => ({
          name: members[i].name,
          value,
          positive: value >= 0,
        })),
      })),
    });
  },
  applyRoom(r, follow = wx.getStorageSync("roomMode") !== "history") {
    if (this.data.room?.id !== r.id) this.setData({ qr: "", expandedHand: -1 });
    this.setData({ inHistory: !follow });
    wx.setStorageSync("roomId", r.id);
    wx.setStorageSync("roomMode", follow ? "live" : "history");
    this.view(r);
  },
  async refresh(afterConflict = false) {
    const id = this.data.room?.id,
      mode = wx.getStorageSync("roomMode");
    if (!id) return;
    try {
      const r = await api(
        "/api/rooms/" + id + (mode !== "history" ? "?follow=1" : ""),
      );
      if (
        (this.data.loading && !afterConflict) ||
        this.data.room?.id !== id ||
        wx.getStorageSync("roomMode") !== mode
      )
        return;
      if (r.id === id && r.version <= this.data.room.version) return;
      this.applyRoom(r, mode !== "history");
    } catch (e) {
      if (e.status !== 404) throw e;
      if (this.data.room?.id !== id || (this.data.loading && !afterConflict))
        return;
      wx.removeStorageSync("roomId");
      this.drag = null;
      this.setData({ room: null, sorting: false, choosingDealer: false });
      await this.load();
    }
  },
  async openRoom(id, follow = true) {
    const epoch = (this.selectionEpoch = (this.selectionEpoch || 0) + 1);
    const r = await api("/api/rooms/" + id + (follow ? "?follow=1" : ""));
    if (this.selectionEpoch === epoch) this.applyRoom(r, follow);
  },
  open(e) {
    const id = e.currentTarget.dataset.id;
    this.openRoom(id, !this.data.rooms.find((g) => g.id === id)?.finished)
      .then(() => wx.pageScrollTo({ scrollTop: 0, duration: 0 }))
      .catch(error);
  },
  showHistory() {
    wx.switchTab({ url: "/pages/me/index" });
  },
  jumpHand(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({ expandedHand: index }, () =>
      wx.pageScrollTo({ selector: "#hand-" + index, duration: 200 }),
    );
  },
  toggleHand(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({
      expandedHand: this.data.expandedHand === index ? -1 : index,
    });
  },
  selectPlayers(e) {
    this.setData({ players: Number(e.currentTarget.dataset.players) });
  },
  create() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    api("/api/rooms", "POST", {
      players: this.data.players,
      chooseDealer: true,
      rounds: this.data.rounds,
      kiriage: this.data.kiriage,
      kazoe: this.data.kazoe,
    })
      .then((r) => {
        this.applyRoom(r, true);
      })
      .catch(error)
      .finally(() => this.setData({ loading: false }));
  },
  rule(e) {
    const key = e.currentTarget.dataset.key;
    if (!this.data.loading && ["kiriage", "kazoe"].includes(key))
      this.setData({ [key]: !this.data[key] });
  },
  scan() {
    wx.scanCode({
      success: (r) => {
        const code = parseInvite(r.path || r.result);
        if (!code) return error(Error("没有找到牌桌"));
        this.setData({ code, room: null, qr: "" });
        this.load();
      },
      fail: (r) => {
        if (!/cancel/.test(r.errMsg || "")) error(Error("扫码失败，请重试"));
      },
    });
  },
  async join(e) {
    if (this.data.loading) return;
    this.setData({ loading: true });
    try {
      const r = await api("/api/join", "POST", {
        code: this.data.code,
        seat: e.currentTarget.dataset.seat,
      });
      this.setData({ code: "", invite: null });
      this.applyRoom(r, true);
    } catch (e) {
      error(e);
    } finally {
      this.setData({ loading: false });
    }
  },
  cancelJoin() {
    this.setData({ code: "", invite: null });
    this.load();
  },
  profile() {
    wx.navigateTo({ url: "/pages/profile/index" });
  },
  record() {
    wx.navigateTo({ url: "/pages/record/index?id=" + this.data.room.id });
  },
  // A confirmation belongs to the table and version displayed when it opened.
  confirmCommand(action, options, fields = {}) {
    const { id, version } = this.data.room;
    wx.showModal({
      ...options,
      success: (r) => {
        if (!r.confirm) return;
        if (this.data.room?.id !== id || this.data.room.version !== version)
          return error(Error("牌桌已更新，请核对后重试"));
        if (options.editable && !r.content?.trim())
          return error(Error("请填写玩家昵称"));
        return this.command(action, {
          ...fields,
          version,
          ...(options.editable ? { name: r.content.trim() } : {}),
        });
      },
    });
  },
  add(e) {
    this.confirmCommand(
      "add-player",
      {
        title: "填写玩家",
        editable: true,
        placeholderText: "昵称",
        confirmText: "保存",
      },
      { seat: Number(e.currentTarget.dataset.seat) },
    );
  },
  async command(action, fields = {}) {
    if (this.data.loading) return;
    this.setData({ loading: true });
    return api("/api/rooms/" + this.data.room.id + "/events", "POST", {
      action,
      nonce: nonce(),
      version: this.data.room.version,
      ...fields,
    })
      .then((r) => {
        if (r.deleted) {
          wx.removeStorageSync("roomId");
          this.setData({ room: null });
          return this.load();
        }
        this.applyRoom(
          r,
          action === "rematch"
            ? true
            : wx.getStorageSync("roomMode") !== "history",
        );
        return r;
      })
      .catch((e) => {
        error(e);
        if (e.status === 409) {
          this.drag = null;
          this.setData({
            sorting: false,
            choosingDealer: false,
          });
          return this.refresh(true).catch(error);
        }
      })
      .finally(() => this.setData({ loading: false }));
  },
  deleteRoom() {
    this.confirmCommand("delete", {
      title: "删除这张牌局？",
      content: "所有成员的该桌记录和相关统计将一并删除，删除后不能恢复。",
      confirmText: "删除",
      confirmColor: "#b13226",
    });
  },
  sortSeats() {
    const r = this.data.room;
    if (!r || this.data.loading || r.finished || r.history?.length) return;
    this.sortRoom = r;
    this.drag = null;
    this.setData({ sorting: true, choosingDealer: false });
    this.drawOrder(seatDraft(r.members));
  },
  drawOrder(draft) {
    this.draft = draft;
    this.setData({
      dragging: -1,
      picked: draft.picked,
      orderChanged: draft.changed,
      orderHint: draft.hint || "从上到下按出牌顺序排列",
      seatOrder: draft.order.map((seat) => ({
        seat,
        name: this.sortRoom.members[seat]?.name || "空位",
        offset: 0,
      })),
    });
  },
  changeOrder(action, from, to) {
    if (this.drag || this.data.loading || !this.data.sorting) return;
    this.drawOrder(
      editSeat(this.draft, this.sortRoom.members, action, from, to),
    );
  },
  swapSeat(e) {
    this.changeOrder("pick", Number(e.currentTarget.dataset.index));
  },
  resetSeats() {
    this.changeOrder("reset");
  },
  sortUp(e) {
    const from = Number(e.currentTarget.dataset.index);
    this.changeOrder("move", from, from - 1);
  },
  sortDown(e) {
    const from = Number(e.currentTarget.dataset.index);
    this.changeOrder("move", from, from + 1);
  },
  dragStart(e) {
    if (this.data.loading || !this.data.sorting) return;
    if (e.touches.length !== 1 || this.drag) return this.dragCancel();
    const { identifier, clientY } = e.touches[0];
    const from = Number(e.currentTarget.dataset.index);
    const drag = { from, identifier, y: clientY, delta: 0 };
    this.drag = drag;
    this.setData({ dragging: from });
    wx.createSelectorQuery()
      .in(this)
      .selectAll(".order-seat")
      .boundingClientRect((rows) => {
        if (this.drag !== drag) return;
        if (!rows || rows.length !== this.draft.order.length)
          return this.dragCancel();
        drag.rows = rows;
        if (drag.released) return this.dragEnd();
        if (drag.delta) this.showDrag();
      })
      .exec();
  },
  dragMove(e) {
    if (!this.drag) return;
    if (
      e.touches.length !== 1 ||
      e.touches[0].identifier !== this.drag.identifier
    )
      return this.dragCancel();
    this.drag.delta = e.touches[0].clientY - this.drag.y;
    if (this.drag.rows) this.showDrag();
  },
  showDrag() {
    const d = this.drag;
    const { to, offsets } = seatDrag(d.rows, d.from, d.delta);
    const fields = { orderHint: "松开移到第 " + (to + 1) + " 位" };
    offsets.forEach((v, i) => {
      fields["seatOrder[" + i + "].offset"] = v;
    });
    this.setData(fields);
  },
  dragEnd(e) {
    if (!this.drag) return;
    const d = this.drag;
    const last = e?.changedTouches?.[0];
    if (last && last.identifier !== d.identifier) return this.dragCancel();
    if (last && Number.isFinite(last.clientY)) d.delta = last.clientY - d.y;
    if (!d.rows && d.delta) {
      d.released = true;
      return;
    }
    const from = d.from;
    const to = d.rows ? seatDrag(d.rows, from, d.delta).to : from;
    this.drag = null;
    this.changeOrder("move", from, to);
  },
  dragCancel() {
    if (!this.drag) return;
    this.drag = null;
    this.drawOrder(this.draft);
  },
  async saveOrder() {
    if (
      this.data.loading ||
      this.drag ||
      !this.data.sorting ||
      this.draft.picked >= 0
    )
      return;
    if (!this.draft.changed) return this.cancelOrder();
    const { room } = this.data;
    if (
      this.sortRoom.id !== room.id ||
      this.sortRoom.version !== room.version
    ) {
      this.cancelOrder();
      return error(Error("牌桌已更新，请重新调整座位"));
    }
    const updated = await this.command("reorder", {
      order: this.draft.order,
      version: this.sortRoom.version,
    });
    if (!updated) return;
    this.setData(
      { sorting: false, choosingDealer: updated.members.every(Boolean) },
      () => {
        if (this.data.choosingDealer)
          wx.pageScrollTo({ selector: "#choose-dealer", duration: 150 });
      },
    );
  },
  cancelOrder() {
    if (this.data.loading) return;
    this.drag = null;
    this.setData({ sorting: false });
  },
  length(e) {
    const rounds = Number(e.currentTarget.dataset.rounds);
    if (this.data.room) {
      if (rounds !== this.data.room.rules.rounds)
        this.command("set-length", { rounds });
    } else this.setData({ rounds });
  },
  removePlayer(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    this.confirmCommand(
      "remove-player",
      {
        title: "更换这位玩家？",
        content:
          "移出 " +
          this.data.room.members[seat].name +
          " 后，可以扫码加入或填写新玩家。",
        confirmText: "确认移出",
      },
      { seat },
    );
  },
  rematch() {
    return this.command("rematch").then(() => {
      this.setData({ qr: "" });
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    });
  },
  selectDealer() {
    const r = this.data.room;
    if (r.members.some((m) => !m))
      return error(Error("请先为所有座位添加成员"));
    this.setData({ choosingDealer: !this.data.choosingDealer }, () => {
      if (this.data.choosingDealer)
        wx.pageScrollTo({ selector: "#choose-dealer", duration: 150 });
    });
  },
  chooseDealerSeat(e) {
    return this.command("set-dealer", {
      seat: Number(e.currentTarget.dataset.seat),
    }).then((r) => {
      if (r) this.setData({ choosingDealer: false });
    });
  },
  undo() {
    const { history } = this.data.room,
      last = history[history.length - 1];
    if (!last) return;
    const end = last.kind === "finish";
    this.confirmCommand("undo", {
      title: end ? "撤回结束操作？" : "撤回最近记录？",
      content: end
        ? "恢复到结束前的牌桌，保留已记的每一局。"
        : (this.data.history[0]?.label || "") +
          " · " +
          last.honba +
          " 本场 · " +
          last.description +
          "。撤回后恢复此前的点数、庄家和供托。",
      confirmText: "确认撤回",
    });
  },
  finish() {
    this.confirmCommand("finish", {
      title: "结束这一场？",
      content: this.data.match?.target
        ? "提前结束本场。剩余供托归当前一位，续桌前可撤回。"
        : "保留所有记录和点数。未领走的立直供托仍单独显示，续桌前可以撤回结束操作。",
      confirmText: "确认结束",
    });
  },
  another() {
    this.selectionEpoch = (this.selectionEpoch || 0) + 1;
    wx.removeStorageSync("roomId");
    wx.removeStorageSync("roomMode");
    this.setData({
      room: null,
      qr: "",
      code: "",
      invite: null,
      choosingDealer: false,
      sorting: false,
    });
    this.load();
  },
  share() {
    if (this.data.qrLoading) return;
    const id = this.data.room.id;
    this.setData({ qrLoading: true });
    const done = () => this.setData({ qrLoading: false });
    wx.request({
      url: apiBase + "/api/rooms/" + id + "/wxcode",
      header: { Authorization: "Bearer " + wx.getStorageSync("session") },
      responseType: "arraybuffer",
      success: (r) => {
        if (this.data.room?.id !== id) return done();
        if (r.statusCode !== 200) {
          done();
          return error(Error("小程序码暂时不可用"));
        }
        const path = wx.env.USER_DATA_PATH + "/invite.png";
        wx.getFileSystemManager().writeFile({
          filePath: path,
          data: r.data,
          success: () => {
            if (this.data.room?.id !== id) return;
            this.setData({ qr: path }, () =>
              wx.pageScrollTo({ selector: "#invite-qr", duration: 150 }),
            );
          },
          complete: done,
          fail: () => error(Error("小程序码保存失败")),
        });
      },
      fail: () => {
        done();
        if (this.data.room?.id === id) error(Error("网络未连接"));
      },
    });
  },
  closeQr() {
    this.setData({ qr: "" });
  },
  onShareAppMessage() {
    return {
      title: "来一起打日麻",
      path: "/pages/room/index?scene=" + this.data.room?.code,
    };
  },
});
