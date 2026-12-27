import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync } from "node:fs";
import QRCode from "qrcode";
import {OnlineManager} from "./online-manager.js";
import {attachOnlineSockets} from "./online-sockets.js";
import { Wechat } from "./wechat.js";
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
import { Store, HttpError } from "./store.js";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function createApp({
  dataDir = path.resolve(root, ".local/data"),
  origin = "http://127.0.0.1:3200",
  basePath = "",
  wechat = new Wechat(),
  onlineOptions = {},
  mode = "both",
  onlinePublicOrigin = "https://mahjong.yougui.online",
} = {}) {
  origin = new URL(origin).origin;
  if (basePath && !/^\/[a-z0-9-]+$/.test(basePath))
    throw new Error("Invalid basePath");
  if (!["score", "online", "both"].includes(mode))
    throw new Error("Invalid APP_MODE");
  onlinePublicOrigin = String(onlinePublicOrigin || "https://mahjong.yougui.online").replace(/\/$/, "");
  const onlineEnabled = mode !== "score";
  const scorePagesEnabled = mode !== "online";
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const store = new Store(path.join(dataDir, "score.sqlite"));
  const limits = new Map();
  const roomStreams = new Map();
  const allStreams = new Set();
  const addStream = (roomId, sub) => {
    sub.roomId = roomId;
    let set = roomStreams.get(roomId);
    if (!set) {
      set = new Set();
      roomStreams.set(roomId, set);
    }
    set.add(sub);
    allStreams.add(sub);
  };
  const removeStream = (sub) => {
    if (sub.timer) {
      clearInterval(sub.timer);
      sub.timer = null;
    }
    allStreams.delete(sub);
    const set = roomStreams.get(sub.roomId);
    if (set) {
      set.delete(sub);
      if (!set.size) roomStreams.delete(sub.roomId);
    }
  };
  const moveStream = (sub, nextRoomId) => {
    if (sub.roomId === nextRoomId) return;
    const oldSet = roomStreams.get(sub.roomId);
    if (oldSet) {
      oldSet.delete(sub);
      if (!oldSet.size) roomStreams.delete(sub.roomId);
    }
    addStream(nextRoomId, sub);
  };
  const notifyRoom = (roomId, action = "") => {
    const subs = roomStreams.get(roomId);
    if (!subs || !subs.size) return;
    for (const sub of [...subs]) {
      if (sub.res.writableEnded) {
        removeStream(sub);
        continue;
      }
      if (action === "delete") {
        sub.res.write(
          `event: deleted\ndata: ${JSON.stringify({ id: roomId })}\n\n`,
        );
        continue;
      }
      try {
        const next = sub.follow
          ? store.current(roomId, sub.user)
          : store.get(roomId, sub.user);
        if (next.id !== sub.roomId) moveStream(sub, next.id);
        sub.res.write(`event: room\ndata: ${JSON.stringify(next)}\n\n`);
      } catch {
        sub.res.write(
          `event: deleted\ndata: ${JSON.stringify({ id: roomId })}\n\n`,
        );
      }
    }
  };
  const online = onlineEnabled ? new OnlineManager(onlineOptions) : null;
  const retiredOnlineMessage = `联机牌桌已下线，稍后将迁移至 ${onlinePublicOrigin}/`;
  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      );
      const url = new URL(req.url, origin);
      if (basePath && url.pathname === basePath) {
        res.writeHead(308, { Location: basePath + "/" });
        return res.end();
      }
      if (basePath) {
        if (!url.pathname.startsWith(basePath + "/"))
          throw new HttpError(404, "页面不存在");
        url.pathname = url.pathname.slice(basePath.length);
      }
      const bearer = req.headers.authorization?.match(
        /^Bearer ([a-f0-9]{64})$/,
      )?.[1];
      const token =
          bearer ??
          req.headers.cookie?.match(
            /(?:^|;\s*)riichi_session=([a-f0-9]{64})(?:;|$)/,
          )?.[1],
        user = store.identity(token);
      if (bearer && user?.channel !== "wechat")
        throw new HttpError(401, "请重新登录");
      const json = (value, status = 200) => {
        res.writeHead(status, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(JSON.stringify(value));
      };
      if (req.method === "GET" && url.pathname === "/api/health")
        return json({ ok: true, kind: "riichi-score-room" });
      if (req.method === "GET" && url.pathname === "/api/session")
        return json({ user: user ? { name: user.name } : null });
      if (req.method === "GET" && url.pathname === "/api/online") {
        if (!onlineEnabled) throw new HttpError(410, retiredOnlineMessage);
        if (!user) throw new HttpError(401, "请先填写昵称");
        return json(await online.view(user.id, {touch:true}));
      }
      if (req.method === "GET" && url.pathname === "/api/rooms") {
        if (!user) throw new HttpError(401, "请先填写昵称");
        return json(store.list(user, url.searchParams.get("review")==="1"));
      }
      if (req.method === "GET" && url.pathname === "/api/profile") {
        if (!user) throw new HttpError(401, "请登录");
        return json(store.profile(user.id));
      }
      if (req.method === "GET" && url.pathname === "/api/stats") {
        if (!user) throw new HttpError(401, "请登录");
        const month = url.searchParams.get("month");
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? ""))
          throw new HttpError(400, "月份无效");
        return json(store.stats(user, month));
      }
      if (req.method === "GET" && url.pathname === "/api/invite") {
        if (!user) throw new HttpError(401, "请登录");
        return json(store.invitation(url.searchParams.get("code")));
      }
      const avatarMatch = url.pathname.match(
        /^\/avatars\/([a-f0-9]{32}\.(?:png|jpg))$/,
      );
      if (req.method === "GET" && avatarMatch) {
        const file = path.join(dataDir, "avatars", avatarMatch[1]);
        if (!existsSync(file)) throw new HttpError(404, "头像不存在");
        res.writeHead(200, {
          "Content-Type": avatarMatch[1].endsWith(".png")
            ? "image/png"
            : "image/jpeg",
        });
        return res.end(readFileSync(file));
      }
      const match = url.pathname.match(
        /^\/api\/rooms\/([a-f0-9-]{36})(\/events|\/qr|\/wxcode|\/stream)?$/,
      );
      if (req.method === "GET" && match) {
        if (!user) throw new HttpError(401, "请填写昵称后加入");
        const follow = url.searchParams.get("follow") === "1";
        const room = (!match[2] || match[2] === "/stream") && follow
          ? store.current(match[1], user) : store.get(match[1], user);
        if (match[2] === "/stream") {
          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-store",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          });
          res.flushHeaders?.();
          const sub = { roomId: room.id, res, user, follow, timer: null };
          sub.timer = setInterval(() => {
            if (!res.writableEnded) res.write(": ping\n\n");
          }, 25000);
          sub.timer.unref();
          addStream(room.id, sub);
          const cleanup = () => removeStream(sub);
          req.on("close", cleanup);
          res.on("close", cleanup);
          res.write(
            `event: ready\ndata: ${JSON.stringify({ id: room.id, version: room.version })}\n\n`,
          );
          if (room.id !== match[1]) {
            res.write(`event: room\ndata: ${JSON.stringify(room)}\n\n`);
          }
          return;
        }
        if (match[2] === "/wxcode") {
          store.get(match[1], user);
          const png = await wechat.qr(room.code);
          res.writeHead(200, { "Content-Type": "image/png" });
          return res.end(png);
        }
        if (match[2] === "/qr") {
          const svg = await QRCode.toString(
            `${origin}${basePath}/?join=${room.code}`,
            { type: "svg", margin: 2, width: 240 },
          );
          res.writeHead(200, { "Content-Type": "image/svg+xml" });
          return res.end(svg);
        }
        if (match[2]) throw new HttpError(404, "页面不存在");
        return json(room);
      }
      if (req.method === "POST" && url.pathname.startsWith("/api/")) {
        if (
          (req.headers.origin !== origin &&
            !(bearer && user?.channel === "wechat") &&
            !(url.pathname === "/api/wechat/login" && !req.headers.origin)) ||
          !req.headers["content-type"]?.startsWith("application/json")
        )
          throw new HttpError(403, "请求来源不匹配");
        const key = req.socket.remoteAddress,
          now = Date.now();
        let bucket = limits.get(key);
        if (!bucket || now - bucket.start > 60000) {
          bucket = { start: now, count: 0 };
          limits.set(key, bucket);
        }
        if (++bucket.count > 120)
          throw new HttpError(429, "操作过于频繁，请稍后再试");
        if (limits.size > 10000)
          for (const [k, v] of limits)
            if (now - v.start > 60000) limits.delete(k);
        let body = "",
          size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > (url.pathname === "/api/profile" ? 200000 : 16384))
            throw new HttpError(413, "请求过大");
          body += chunk;
        }
        let input;
        try {
          input = JSON.parse(body);
        } catch {
          throw new HttpError(400, "请求格式无效");
        }
        if (!input || typeof input !== "object" || Array.isArray(input))
          throw new HttpError(400, "请求格式无效");
        if (url.pathname === "/api/wechat/login") {
          const account = await wechat.login(input.code);
          const s = store.wechatSession(account.appId, account.openid);
          return json(
            { token: s.token, user: { name: s.name, avatar: s.avatar } },
            201,
          );
        }
        if (url.pathname === "/api/profile") {
          if (!user) throw new HttpError(401, "请登录");
          let avatar;
          if (input.avatarData) {
            if (typeof input.avatarData !== "string")
              throw new HttpError(400, "头像无效");
            const m = input.avatarData.match(
              /^data:image\/(png|jpeg);base64,([a-zA-Z0-9+/=]+)$/,
            );
            if (!m) throw new HttpError(400, "请选择PNG或JPEG头像");
            const bytes = Buffer.from(m[2], "base64");
            if (bytes.length > 128 * 1024 || bytes.length < 8)
              throw new HttpError(400, "头像需小于128KB");
            if (
              m[1] === "png"
                ? !bytes
                    .subarray(0, 8)
                    .equals(Buffer.from("89504e470d0a1a0a", "hex"))
                : bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255
            )
              throw new HttpError(400, "头像无效");
            const file =
              randomBytes(16).toString("hex") +
              (m[1] === "png" ? ".png" : ".jpg");
            // 先验证昵称，避免失败请求写入文件。
            if (
              typeof input.name !== "string" ||
              input.name.trim().length < 1 ||
              input.name.trim().length > 24
            )
              throw new HttpError(400, "请填写昵称");
            mkdirSync(path.join(dataDir, "avatars"), {
              recursive: true,
              mode: 0o700,
            });
            writeFileSync(path.join(dataDir, "avatars", file), bytes, {
              flag: "wx",
              mode: 0o600,
            });
            avatar = basePath + "/avatars/" + file;
          }
          return json(store.updateProfile(user, input.name, avatar));
        }
        if (url.pathname === "/api/session") {
          if (user) return json({ user: { name: user.name } });
          const s = store.session(input.name);
          res.setHeader(
            "Set-Cookie",
            `riichi_session=${s.token}; Path=${basePath || "/"}; HttpOnly; SameSite=Lax; Max-Age=7776000${origin.startsWith("https:") ? "; Secure" : ""}`,
          );
          return json({ user: { name: s.name } }, 201);
        }
        if (!user) throw new HttpError(401, "请先填写昵称");
        if (url.pathname === "/api/online") {
          if (!onlineEnabled) throw new HttpError(410, retiredOnlineMessage);
          return json(await online.execute(user, input));
        }
        if (url.pathname === "/api/rooms")
          return json(store.create(user, input), 201);
        if (url.pathname === "/api/join") {
          const joined = store.join(user, input.code, input.seat);
          notifyRoom(joined.id, "join");
          return json(joined);
        }
        if (match?.[2] === "/events") {
          const result = store.command(user, match[1], input);
          notifyRoom(match[1], input.action);
          return json(result);
        }
        throw new HttpError(404, "接口不存在");
      }
      if (req.method !== "GET") throw new HttpError(405, "方法不支持");
      if (!scorePagesEnabled && (url.pathname === "/" || url.pathname === "")) {
        res.writeHead(308, { Location: (basePath || "") + "/online/" });
        return res.end();
      }
      if (url.pathname === "/online" || url.pathname.startsWith("/online/")) {
        if (!onlineEnabled) throw new HttpError(410, retiredOnlineMessage);
        if (url.pathname === "/online") {
          res.writeHead(308, {Location:basePath + "/online/"});return res.end();
        }
        if (/^\/online\/(?:assets|licenses)\/[a-zA-Z0-9_./-]+$/.test(url.pathname)) {
          const file = path.resolve(root,"public", "."+url.pathname);
          const allowed = path.join(root,"public","online") + path.sep;
          const types = {".svg":"image/svg+xml", ".webp":"image/webp", ".png":"image/png", ".wav":"audio/wav", ".woff2":"font/woff2", ".json":"application/json", ".txt":"text/plain", ".md":"text/plain"};
          const type = types[path.extname(file)];
          if (!file.startsWith(allowed) || !type || !existsSync(file)) throw new HttpError(404,"文件不存在");
          res.writeHead(200,{"Content-Type":type});return res.end(readFileSync(file));
        }
      }
      const tileMatch = url.pathname.match(/^\/tiles\/([a-zA-Z0-9_-]+\.svg)$/);
      if (tileMatch) {
        if (!scorePagesEnabled) throw new HttpError(404, "页面不存在");
        const tilesRoot = path.join(
          root,
          "public",
          "online",
          "assets",
          "tiles",
          "regular",
        );
        const file = path.resolve(tilesRoot, tileMatch[1]);
        if (!file.startsWith(tilesRoot + path.sep) || !existsSync(file))
          throw new HttpError(404, "文件不存在");
        res.writeHead(200, { "Content-Type": "image/svg+xml" });
        return res.end(readFileSync(file));
      }
      const files = {
        "/": ["public/index.html", "text/html"],
        "/online/": ["public/online/index.html", "text/html"],
        "/online/client.js": ["public/online/client.js", "text/javascript"],
        "/online/client.css": ["public/online/client.css", "text/css"],
        "/theme.js": ["public/theme.js", "text/javascript"],
        "/art/gemini-tiles.svg": ["public/art/gemini-tiles.svg", "image/svg+xml"],
        "/score-app.js": ["public/score-app.js", "text/javascript"],
        "/app.js": ["public/app.js", "text/javascript"],
        "/visuals.js": ["public/visuals.js", "text/javascript"],
        "/fonts/plus-jakarta-sans.woff2": ["public/fonts/plus-jakarta-sans.woff2", "font/woff2"],
        "/fonts/jetbrains-mono.woff2": ["public/fonts/jetbrains-mono.woff2", "font/woff2"],
        "/fonts/noto-serif-sc-600.woff2": ["public/fonts/noto-serif-sc-600.woff2", "font/woff2"],
        "/fonts/noto-sans-sc-400.woff2": ["public/fonts/noto-sans-sc-400.woff2", "font/woff2"],
        "/fonts/noto-sans-sc-500.woff2": ["public/fonts/noto-sans-sc-500.woff2", "font/woff2"],
        "/account-name.js": ["public/account-name.js", "text/javascript"],
        "/style.css": ["public/style.css", "text/css"],
        "/art/sparrow.webp": ["public/art/sparrow.webp", "image/webp"],
        "/art/mist.webp": ["public/art/mist.webp", "image/webp"],
        "/seat-order.js": ["src/seat-order.js", "text/javascript"],
        "/score-history.js": ["src/score-history.js", "text/javascript"],
        "/scoring.js": ["src/scoring.js", "text/javascript"],
        "/settlement-view.js": ["src/settlement-view.js", "text/javascript"],
        "/lookup.js": ["src/lookup.js", "text/javascript"],
        "/yaku.js": ["src/yaku.js", "text/javascript"],
        "/fu.js": ["src/fu.js", "text/javascript"],
      };
      if (!onlineEnabled) {
        delete files["/online/"];
        delete files["/online/client.js"];
        delete files["/online/client.css"];
      }
      if (!scorePagesEnabled) {
        delete files["/"];
        delete files["/theme.js"];
        delete files["/art/gemini-tiles.svg"];
        delete files["/score-app.js"];
        delete files["/app.js"];
        delete files["/visuals.js"];
        delete files["/fonts/plus-jakarta-sans.woff2"];
        delete files["/fonts/jetbrains-mono.woff2"];
        delete files["/fonts/noto-serif-sc-600.woff2"];
        delete files["/fonts/noto-sans-sc-400.woff2"];
        delete files["/fonts/noto-sans-sc-500.woff2"];
        delete files["/account-name.js"];
        delete files["/style.css"];
        delete files["/art/sparrow.webp"];
        delete files["/art/mist.webp"];
        delete files["/seat-order.js"];
        delete files["/score-history.js"];
        delete files["/scoring.js"];
        delete files["/settlement-view.js"];
        delete files["/lookup.js"];
        delete files["/yaku.js"];
        delete files["/fu.js"];
      }
      if (!files[url.pathname]) throw new HttpError(404, "页面不存在");
      const [file, type] = files[url.pathname];
      res.writeHead(200, { "Content-Type": type.startsWith("image/") || type.startsWith("font/") ? type : `${type}; charset=utf-8` });
      const content = readFileSync(path.join(root, file));
      res.end(
        type === "text/html"
          ? content
              .toString()
              .replace('content="__BASE__"', `content="${basePath}"`)
          : content,
      );
    } catch (e) {
      const status = e.status ?? 500;
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(
        JSON.stringify({ error: status >= 500 ? "服务暂时不可用" : e.message }),
      );
    }
  });
  const sockets = onlineEnabled
    ? attachOnlineSockets(server, online, store, { origin, basePath })
    : { close: async () => {} };
  const closeAllStreams = () => {
    for (const sub of [...allStreams]) {
      removeStream(sub);
      if (!sub.res.writableEnded) sub.res.end();
      sub.res.socket?.destroy();
    }
    roomStreams.clear();
  };
  const origClose = server.close.bind(server);
  server.close = (cb) => {
    closeAllStreams();
    return origClose(cb);
  };
  server.on("close", () => {
    closeAllStreams();
    void sockets.close();
    if (online) void online.close();
    store.close();
  });
  return { server, store, online, mode };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3200),
    origin = process.env.APP_ORIGIN ?? `http://127.0.0.1:${port}`;
  const mode = process.env.APP_MODE ?? "both";
  const { server } = createApp({
    dataDir: process.env.DATA_DIR
      ? path.resolve(process.env.DATA_DIR)
      : undefined,
    origin,
    basePath: process.env.APP_BASE_PATH ?? "",
    mode,
    onlinePublicOrigin: process.env.ONLINE_PUBLIC_ORIGIN,
  });
  server.listen(port, process.env.HOST ?? "127.0.0.1", () =>
    console.log(`日麻记分[${mode}] ${origin}${process.env.APP_BASE_PATH ?? ""}/`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => server.close(() => process.exit(0)));
}
