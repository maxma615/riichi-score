import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { localStamp } from "../score-history.js";
import { targetPoints } from "../scoring.js";
import { ApiError, api, getBasePath, useRoomStream } from "./api";
import {
  roundLabel,
  type EntryOptions,
  type HistoryFilters,
  type ModalKind,
  type PastGame,
  type QuickState,
  type Room,
  type TabKey,
  type User,
} from "./types";
import { Header } from "./components/Header";
import { Nav } from "./components/Nav";
import { Modal } from "./components/Modal";
import { AccountNameForm } from "./components/AccountNameForm";
import { DeskBoardModal } from "./components/DeskBoardModal";
import { ReversalModal } from "./components/ReversalModal";
import { HomeView } from "./views/HomeView";
import { TableView } from "./views/TableView";
import { RecordModal } from "./views/RecordModal";
import { SeatOrderModal } from "./views/SeatOrderModal";
import { DealerModal } from "./views/DealerModal";
import { ShareModal } from "./views/ShareModal";
import { HistoryView } from "./views/HistoryView";
import { QuickView } from "./views/QuickView";
import { FuView } from "./views/FuView";
import { ProfileView } from "./views/ProfileView";

function readJoinCode(): string | null {
  return new URLSearchParams(location.search).get("join");
}

function initialFilters(): HistoryFilters {
  return {
    month: localStamp().slice(0, 7),
    range: "month",
    date: "",
    all: false,
    query: "",
    players: 0,
    rounds: 0,
    status: "",
    limit: 16,
    byHand: false,
    focus: "",
    refine: false,
    compact: false,
    point: null,
    analysisTab: "trend",
    peerSort: "net",
    initialized: false,
  };
}

function AddPlayerForm({
  busy,
  stale,
  onSave,
}: {
  busy: boolean;
  stale: boolean;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || stale) return;
    onSave(name);
  };

  return (
    <form id="add-player" onSubmit={handleSubmit}>
      <label>
        玩家昵称
        <input
          ref={inputRef}
          id="player-name"
          maxLength={24}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="actions">
        <button
          className="primary"
          type="submit"
          data-submit=""
          disabled={busy || stale}
        >
          保存
        </button>
      </div>
    </form>
  );
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>("room");
  const previousTabRef = useRef<TabKey>("room");
  const [railOpen, setRailOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [sessionGen, setSessionGen] = useState(0);
  const [joinCode, setJoinCode] = useState<string | null>(readJoinCode);
  const [nameDraft, setNameDraft] = useState("");
  const [entryOptions, setEntryOptions] = useState<EntryOptions>({
    players: 4,
    rounds: 2,
    kiriage: false,
    kazoe: true,
  });

  const [room, setRoom] = useState<Room | null>(null);
  const [followRoom, setFollowRoom] = useState(
    () => localStorage.getItem("riichi-room-mode") !== "history",
  );
  const [past, setPast] = useState<PastGame[]>([]);
  const [reviewGames, setReviewGames] = useState<PastGame[]>([]);
  const [filters, setFilters] = useState<HistoryFilters>(initialFilters);
  const [revealHandIndex, setRevealHandIndex] = useState<number | null>(null);

  const [quick, setQuick] = useState<QuickState>({
    fu: 30,
    han: 1,
    method: "ron",
    dealer: false,
    players: 4,
    honba: 0,
    yakuman: 0,
  });
  const [showYaku, setShowYaku] = useState(false);

  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const [modal, setModal] = useState<ModalKind>(null);
  const [modalError, setModalError] = useState("");
  const [modalStale, setModalStale] = useState(false);
  const [deskBoardOpen, setDeskBoardOpen] = useState(false);

  const historyScrollRef = useRef(0);
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const pendingFocusRecordRef = useRef(false);

  const closeModal = useCallback(() => {
    setModal(null);
    setModalError("");
    setModalStale(false);
  }, []);

  const openModal = useCallback((next: ModalKind) => {
    setModalError("");
    setModalStale(false);
    setModal(next);
  }, []);

  const rememberRoom = useCallback(
    (next: Room, follow: boolean = followRoom) => {
      setFollowRoom(follow);
      localStorage.setItem("riichi-room-mode", follow ? "live" : "history");
      setRoom(next);
      localStorage.setItem("riichi-room", next.id);
    },
    [followRoom],
  );

  const runTask = useCallback(async (fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      setNotice("");
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "请求失败";
      setNotice(msg);
      setModalError(msg);
      if (e instanceof ApiError && e.status === 409) {
        setModalStale(true);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const switchTab = useCallback((next: TabKey, scrollTop = true) => {
    if (next !== "profile") previousTabRef.current = next;
    setActiveTab(next);
    if (scrollTop) window.scrollTo(0, 0);
  }, []);

  const loadReviewGames = useCallback(async () => {
    const games = await api<PastGame[]>("/api/rooms?review=1");
    setReviewGames(games);
    setPast(games);
    setFilters((prev) => {
      if (prev.initialized || !games.length) return prev;
      const hasCurrentMonth = games.some((g) =>
        localStamp(g.updatedAt ?? null).startsWith(prev.month),
      );
      if (!hasCurrentMonth) {
        return { ...prev, range: "all", all: true, initialized: true };
      }
      return { ...prev, initialized: true };
    });
  }, []);

  // Sync body.rail-open class
  useEffect(() => {
    document.body.classList.toggle("rail-open", railOpen);
  }, [railOpen]);

  // Close DeskBoard automatically if room ends or disappears
  useEffect(() => {
    if (!room || room.finished) {
      setDeskBoardOpen(false);
    }
  }, [room]);

  // Initial session & saved room bootstrap
  useEffect(() => {
    void runTask(async () => {
      const sess = await api<{ user: User | null }>("/api/session");
      setUser(sess.user);
      setSessionGen((g) => g + 1);
      if (sess.user) {
        const list = await api<PastGame[]>("/api/rooms");
        setPast(list);
      }
      const code = readJoinCode();
      setJoinCode(code);
      if (code) {
        switchTab("room", false);
        return;
      }
      const savedId = localStorage.getItem("riichi-room");
      const savedFollow =
        localStorage.getItem("riichi-room-mode") !== "history";
      if (savedId) {
        try {
          const loaded = await api<Room>(
            `/api/rooms/${savedId}${savedFollow ? "?follow=1" : ""}`,
          );
          setFollowRoom(savedFollow);
          localStorage.setItem(
            "riichi-room-mode",
            savedFollow ? "live" : "history",
          );
          setRoom(loaded);
          localStorage.setItem("riichi-room", loaded.id);
          switchTab("room", false);
        } catch {
          localStorage.removeItem("riichi-room");
        }
      }
    });
  }, [runTask, switchTab]);

  // Restore history scroll position after returning from review
  useLayoutEffect(() => {
    if (activeTab === "me" && pendingScrollRestoreRef.current !== null) {
      const y = pendingScrollRestoreRef.current;
      pendingScrollRestoreRef.current = null;
      window.scrollTo(0, y);
    }
  }, [activeTab, reviewGames]);

  // Focus #record after selecting starting dealer
  useEffect(() => {
    if (!pendingFocusRecordRef.current || modal !== null) return;
    pendingFocusRecordRef.current = false;
    const btn = document.getElementById("record");
    btn?.focus({ preventScroll: true });
    btn?.scrollIntoView({ block: "nearest" });
  }, [modal, room]);

  // Real-time SSE room stream + visibility/focus fallback
  useRoomStream({
    roomId: room?.id ?? null,
    roomVersion: room?.version ?? 0,
    follow: followRoom,
    paused: busy || modal !== null,
    onRoom: (next) => {
      rememberRoom(next, followRoom);
    },
    onDeleted: () => {
      setRoom(null);
      localStorage.removeItem("riichi-room");
      if (user) {
        void api<PastGame[]>("/api/rooms")
          .then((list) => setPast(list))
          .catch(() => {});
      }
    },
  });

  const sendCommand = useCallback(
    async (
      body: Record<string, unknown>,
      version?: number,
      targetRoom: Room | null = room,
    ): Promise<Room> => {
      if (!targetRoom) throw new Error("牌桌不存在");
      const next = await api<Room>(`/api/rooms/${targetRoom.id}/events`, {
        ...body,
        version: version ?? targetRoom.version,
        nonce: crypto.randomUUID(),
      });
      const nextFollow = body.action === "rematch" ? true : followRoom;
      rememberRoom(next, nextFollow);
      return next;
    },
    [room, followRoom, rememberRoom],
  );

  const goHome = useCallback(async () => {
    setRoom(null);
    setFollowRoom(true);
    setJoinCode(null);
    localStorage.removeItem("riichi-room");
    localStorage.removeItem("riichi-room-mode");
    history.replaceState(null, "", getBasePath() + "/");
    if (user) {
      const list = await api<PastGame[]>("/api/rooms");
      setPast(list);
    }
    switchTab("room");
  }, [user, switchTab]);

  const showHistory = useCallback(
    (restore = false) => {
      void runTask(async () => {
        if (restore) {
          pendingScrollRestoreRef.current = historyScrollRef.current;
          switchTab("me", false);
        } else {
          switchTab("me", true);
        }
        if (user) {
          await loadReviewGames();
        }
        if (restore) {
          window.scrollTo(0, historyScrollRef.current);
        }
      });
    },
    [runTask, switchTab, user, loadReviewGames],
  );

  const handleAccountChanged = useCallback(
    async (profile: User) => {
      const nextUser: User = { name: profile.name };
      setUser(nextUser);
      closeModal();
      const list = await api<PastGame[]>("/api/rooms");
      setPast(list);
      const savedId = localStorage.getItem("riichi-room");
      if (savedId && list.some((g) => g.id === savedId)) {
        const loaded = await api<Room>(`/api/rooms/${savedId}`);
        rememberRoom(loaded, followRoom);
      } else {
        setRoom(null);
        localStorage.removeItem("riichi-room");
      }
      const games = await api<PastGame[]>("/api/rooms?review=1");
      setReviewGames(games);
      setPast(games);
    },
    [closeModal, followRoom, rememberRoom],
  );

  const handleSubmitEntry = (submittedName: string) => {
    void runTask(async () => {
      if (!user) {
        const data = await api<{ user: User }>("/api/session", {
          name: submittedName,
        });
        setUser(data.user);
      }
      const nextRoom = joinCode
        ? await api<Room>("/api/join", { code: joinCode })
        : await api<Room>("/api/rooms", {
            players: entryOptions.players,
            rounds: entryOptions.rounds,
            chooseDealer: true,
            kiriage: entryOptions.kiriage,
            kazoe: entryOptions.kazoe,
          });
      setJoinCode(null);
      rememberRoom(nextRoom, true);
      history.replaceState(null, "", getBasePath() + "/");
      window.scrollTo(0, 0);
    });
  };

  const handleOpenRoom = (id: string, live: boolean) => {
    void runTask(async () => {
      const loaded = await api<Room>(
        `/api/rooms/${id}${live ? "?follow=1" : ""}`,
      );
      rememberRoom(loaded, live);
      window.scrollTo(0, 0);
    });
  };

  const handleOpenReview = (id: string, handIndex?: number | null) => {
    void runTask(async () => {
      historyScrollRef.current = window.scrollY;
      const loaded = await api<Room>(`/api/rooms/${id}`);
      rememberRoom(loaded, false);
      switchTab("room", handIndex == null);
      if (handIndex != null) {
        if (loaded.history[handIndex]) {
          setRevealHandIndex(handIndex);
        } else {
          setNotice("该局已撤回，请返回战绩刷新");
        }
      }
    });
  };

  const handleUpdateFilters = (
    patch: Partial<HistoryFilters>,
    resetLimit = false,
  ) => {
    setFilters((prev) => {
      const next: HistoryFilters = {
        ...prev,
        ...patch,
        ...(resetLimit ? { limit: 16, point: null } : {}),
      };
      next.all = next.range === "all";
      return next;
    });
  };

  const handleRefreshStale = () => {
    void runTask(async () => {
      closeModal();
      if (room) {
        const latest = await api<Room>(`/api/rooms/${room.id}`);
        rememberRoom(latest, followRoom);
      }
    });
  };

  const modalTitle = (() => {
    if (!modal) return "";
    switch (modal.type) {
      case "record":
        return room
          ? `${roundLabel(room.hand, room.rules.players)} · 记一局`
          : "记一局";
      case "reversal":
        return "点差与逆转条件";
      case "seat-order":
        return "调整座位";
      case "dealer":
        return "选择起庄玩家";
      case "share":
        return "邀请朋友入桌";
      case "add-player":
        return "填写线下玩家";
      case "confirm":
        return modal.title;
      case "delete":
        return "删除这张牌局？";
      case "edit-profile":
        return "修改昵称";
      case "month-picker":
        return "选择月份";
    }
  })();

  return (
    <>
      <Header
        user={user}
        activeTab={activeTab}
        onOpenProfile={() => switchTab("profile")}
      />

      <main>
        <div id="notice" role="status" aria-live="polite">
          {notice}
        </div>

        <section id="quick" hidden={activeTab !== "quick"}>
          <QuickView
            quick={quick}
            showYaku={showYaku}
            onShowYaku={setShowYaku}
            onChangeQuick={setQuick}
          />
        </section>

        <section
          id="room"
          hidden={activeTab !== "room"}
          className={!room ? "home" : undefined}
        >
          {room ? (
            <TableView
              room={room}
              followRoom={followRoom}
              busy={busy}
              revealHandIndex={revealHandIndex}
              onClearRevealHand={() => setRevealHandIndex(null)}
              onBackHistory={() => showHistory(true)}
              onBackHome={() => void runTask(goHome)}
              onOpenShare={() => openModal({ type: "share" })}
              onOpenAddPlayer={(seat) =>
                openModal({ type: "add-player", seat })
              }
              onRemovePlayer={(seat, name) =>
                openModal({
                  type: "confirm",
                  title: "更换这位玩家？",
                  text: `移出 ${name} 后，可以扫码加入或填写新玩家。`,
                  action: { action: "remove-player", seat },
                  confirmLabel: "确认移出",
                })
              }
              onSetLength={(rounds) =>
                void runTask(async () => {
                  await sendCommand({ action: "set-length", rounds });
                })
              }
              onOpenSeatOrder={() =>
                openModal({ type: "seat-order", version: room.version })
              }
              onOpenDealer={() => {
                if (!room.members.some((m) => !m)) {
                  openModal({ type: "dealer", version: room.version });
                }
              }}
              onOpenRecord={() =>
                openModal({ type: "record", version: room.version })
              }
              onOpenDeskBoard={() => setDeskBoardOpen(true)}
              onOpenReversal={(seat) => openModal({ type: "reversal", seat })}
              onOpenFinish={() =>
                openModal({
                  type: "confirm",
                  title: "结束这一场？",
                  text: targetPoints(room.rules)
                    ? "提前结束本场。剩余供托归当前一位，续桌前可撤回。"
                    : "保留所有记录和点数。未领走的立直供托仍单独显示，续桌前可以撤回结束操作。",
                  action: "finish",
                  confirmLabel: "确认结束",
                })
              }
              onOpenUndo={() => {
                const last = room.history[room.history.length - 1];
                if (!last) return;
                openModal({
                  type: "confirm",
                  title:
                    last.kind === "finish"
                      ? "撤回结束操作？"
                      : "撤回最近记录？",
                  text:
                    last.kind === "finish"
                      ? "恢复到结束前的牌桌，保留已记的每一局。"
                      : `${roundLabel(last.hand, room.rules.players)} · ${last.honba} 本场 · ${last.description}。撤回后恢复此前的点数、庄家和供托。`,
                  action: "undo",
                  confirmLabel: "确认撤回",
                });
              }}
              onOpenDelete={() => openModal({ type: "delete", target: room })}
              onRematch={() =>
                void runTask(async () => {
                  await sendCommand({ action: "rematch" });
                  window.scrollTo(0, 0);
                })
              }
              onOpenNightSettle={() => {
                handleUpdateFilters({ analysisTab: "settle" }, false);
                showHistory(false);
              }}
            />
          ) : (
            <HomeView
              user={user}
              joinCode={joinCode}
              sessionGen={sessionGen}
              nameDraft={nameDraft}
              onChangeNameDraft={setNameDraft}
              entryOptions={entryOptions}
              onChangeEntryOptions={setEntryOptions}
              past={past}
              busy={busy}
              onSubmitEntry={handleSubmitEntry}
              onOpenExisting={() => showHistory(false)}
              onOpenAllGames={() => {
                handleUpdateFilters(
                  {
                    range: "all",
                    date: "",
                    all: true,
                    query: "",
                    players: 0,
                    status: "",
                    limit: 16,
                    point: null,
                  },
                  false,
                );
                showHistory(false);
              }}
              onOpenNightSettle={() => {
                handleUpdateFilters({ analysisTab: "settle" }, false);
                showHistory(false);
              }}
              onOpenRoom={handleOpenRoom}
            />
          )}
        </section>

        <section id="fu" hidden={activeTab !== "fu"}>
          <FuView
            onUseFu={(fu, method) => {
              setShowYaku(false);
              setQuick((q) => ({
                ...q,
                fu,
                yakuman: 0,
                method,
                han: Math.max(
                  q.han,
                  fu === 25 ? (method === "tsumo" ? 3 : 2) : fu === 20 ? 2 : 1,
                ),
              }));
              switchTab("quick");
            }}
            onApplyHand={({ han, fu, yakuman, method }) => {
              setShowYaku(false);
              setQuick((q) => ({
                ...q,
                fu: yakuman ? 30 : fu,
                han: yakuman ? 13 : han,
                yakuman,
                method,
              }));
              switchTab("quick");
            }}
          />
        </section>

        <section id="me" hidden={activeTab !== "me"}>
          <HistoryView
            active={activeTab === "me"}
            user={user}
            games={reviewGames}
            filters={filters}
            onUpdateFilters={handleUpdateFilters}
            onOpenMonthPicker={(months) =>
              openModal({ type: "month-picker", months })
            }
            onOpenReview={handleOpenReview}
            onGoHome={() => void runTask(goHome)}
            onAccountChanged={handleAccountChanged}
          />
        </section>

        <section id="profile" hidden={activeTab !== "profile"}>
          <ProfileView
            active={activeTab === "profile"}
            user={user}
            onBack={() => {
              const dest =
                previousTabRef.current === "profile"
                  ? "room"
                  : previousTabRef.current;
              if (dest === "me") {
                if (reviewGames.length || !user) switchTab("me");
                else showHistory(false);
              } else {
                switchTab(dest);
              }
            }}
            onEditProfile={() => {
              if (user) openModal({ type: "edit-profile" });
            }}
            onAccountChanged={handleAccountChanged}
          />
        </section>
      </main>

      <Nav
        activeTab={activeTab}
        railOpen={railOpen}
        onToggleRail={() => setRailOpen((v) => !v)}
        onSelectTab={(next) => {
          if (next === "me") showHistory(false);
          else switchTab(next);
        }}
      />

      <Modal
        open={modal !== null}
        title={modalTitle}
        error={modalError}
        stale={modalStale}
        onClose={closeModal}
        onRefreshStale={handleRefreshStale}
      >
        {modal?.type === "record" && room && (
          <RecordModal
            room={room}
            version={modal.version}
            busy={busy}
            stale={modalStale}
            onSubmitEvent={(event, version) =>
              void runTask(async () => {
                await sendCommand({ action: "record", event }, version);
                closeModal();
              })
            }
          />
        )}

        {modal?.type === "reversal" && room && (
          <ReversalModal room={room} initialSeat={modal.seat} />
        )}

        {modal?.type === "seat-order" && room && (
          <SeatOrderModal
            room={room}
            version={modal.version}
            busy={busy}
            stale={modalStale}
            onClose={closeModal}
            onSaveOrder={(order, version, full) =>
              void runTask(async () => {
                const updated = await sendCommand(
                  { action: "reorder", order },
                  version,
                );
                if (full) {
                  openModal({ type: "dealer", version: updated.version });
                } else {
                  closeModal();
                }
              })
            }
          />
        )}

        {modal?.type === "dealer" && room && (
          <DealerModal
            room={room}
            version={modal.version}
            busy={busy}
            stale={modalStale}
            onPickDealer={(seat, version) =>
              void runTask(async () => {
                await sendCommand({ action: "set-dealer", seat }, version);
                pendingFocusRecordRef.current = true;
                closeModal();
              })
            }
          />
        )}

        {modal?.type === "share" && room && (
          <ShareModal room={room} onError={setModalError} />
        )}

        {modal?.type === "add-player" && room && (
          <AddPlayerForm
            busy={busy}
            stale={modalStale}
            onSave={(name) =>
              void runTask(async () => {
                await sendCommand({
                  action: "add-player",
                  seat: modal.seat,
                  name,
                });
                closeModal();
              })
            }
          />
        )}

        {modal?.type === "confirm" && (
          <>
            <p className="muted">{modal.text}</p>
            <div className="actions">
              <button type="button" id="cancel-action" onClick={closeModal}>
                取消
              </button>
              <button
                type="button"
                id="confirm-action"
                data-submit=""
                className="primary"
                disabled={busy || modalStale}
                onClick={() =>
                  void runTask(async () => {
                    const body =
                      typeof modal.action === "string"
                        ? { action: modal.action }
                        : modal.action;
                    await sendCommand(body);
                    closeModal();
                  })
                }
              >
                {modal.confirmLabel}
              </button>
            </div>
          </>
        )}

        {modal?.type === "delete" && (
          <>
            <p>
              {modal.target.history.length
                ? "整桌逐局记录和相关统计将一并删除，所有成员都将看不到这张桌。"
                : "这张空桌将从所有成员的牌桌列表中移除。"}
              删除后不能恢复。
            </p>
            <div className="actions">
              <button type="button" id="cancel-delete" onClick={closeModal}>
                取消
              </button>
              <button
                type="button"
                id="confirm-delete"
                data-submit=""
                disabled={busy || modalStale}
                onClick={() =>
                  void runTask(async () => {
                    await api(`/api/rooms/${modal.target.id}/events`, {
                      action: "delete",
                      version: modal.target.version,
                      nonce: crypto.randomUUID(),
                    });
                    if (room?.id === modal.target.id) {
                      setRoom(null);
                      localStorage.removeItem("riichi-room");
                    }
                    await loadReviewGames();
                    closeModal();
                  })
                }
              >
                删除牌局
              </button>
            </div>
          </>
        )}

        {modal?.type === "edit-profile" && user && (
          <div id="edit">
            <AccountNameForm
              name={user.name}
              onChanged={handleAccountChanged}
            />
          </div>
        )}

        {modal?.type === "month-picker" && (
          <div className="choice-grid">
            <button
              type="button"
              data-month="__all__"
              aria-pressed={filters.range === "all"}
              onClick={() => {
                closeModal();
                handleUpdateFilters({ range: "all", date: "", all: true }, true);
              }}
            >
              全部月份
            </button>
            {modal.months.map((month) => (
              <button
                key={month}
                type="button"
                data-month={month}
                aria-pressed={
                  filters.range === "month" && month === filters.month
                }
                onClick={() => {
                  closeModal();
                  handleUpdateFilters(
                    { month, range: "month", date: "", all: false },
                    true,
                  );
                }}
              >
                {month}
              </button>
            ))}
          </div>
        )}
      </Modal>

      {room && !room.finished && (
        <DeskBoardModal
          open={deskBoardOpen}
          room={room}
          modalOpen={modal !== null}
          onClose={() => setDeskBoardOpen(false)}
          onOpenRecord={() =>
            openModal({ type: "record", version: room.version })
          }
          onOpenReversal={(seat) => openModal({ type: "reversal", seat })}
        />
      )}
    </>
  );
}
