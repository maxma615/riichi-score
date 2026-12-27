import { useEffect, useRef } from "react";
import type { Room } from "./types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getBasePath(): string {
  const meta = document.querySelector<HTMLMetaElement>("meta[name=app-base]");
  const raw = meta?.content ?? "";
  return raw === "__BASE__" ? "" : raw;
}

export async function api<T = unknown>(
  url: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(getBasePath() + url, {
    ...(body !== undefined
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
    credentials: "same-origin",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new ApiError(data?.error ?? "请求失败", res.status);
  }
  return data as T;
}

interface UseRoomStreamOptions {
  roomId: string | null;
  roomVersion: number;
  follow: boolean;
  paused: boolean;
  onRoom: (next: Room) => void;
  onDeleted: (deletedId: string) => void;
}

export function useRoomStream({
  roomId,
  roomVersion,
  follow,
  paused,
  onRoom,
  onDeleted,
}: UseRoomStreamOptions): void {
  const latestRef = useRef({
    roomId,
    roomVersion,
    follow,
    paused,
    onRoom,
    onDeleted,
  });
  latestRef.current = { roomId, roomVersion, follow, paused, onRoom, onDeleted };

  useEffect(() => {
    if (!roomId) return;
    let closed = false;
    let refreshing = false;

    const refresh = async () => {
      const cur = latestRef.current;
      if (closed || refreshing || cur.paused || document.hidden || !cur.roomId)
        return;
      const id = cur.roomId;
      const flw = cur.follow;
      refreshing = true;
      try {
        const latest = await api<Room>(
          `/api/rooms/${id}${flw ? "?follow=1" : ""}`,
        );
        const now = latestRef.current;
        if (closed || now.paused || now.roomId !== id || now.follow !== flw)
          return;
        if (latest.id !== id || latest.version > now.roomVersion) {
          now.onRoom(latest);
        }
      } catch (e) {
        if (
          e instanceof ApiError &&
          e.status === 404 &&
          !closed &&
          !latestRef.current.paused &&
          latestRef.current.roomId === id
        ) {
          latestRef.current.onDeleted(id);
        }
      } finally {
        refreshing = false;
      }
    };

    const url = `${getBasePath()}/api/rooms/${roomId}/stream${follow ? "?follow=1" : ""}`;
    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource(url, { withCredentials: true });
      es.addEventListener("room", (event) => {
        const cur = latestRef.current;
        if (closed || cur.paused) return;
        try {
          const next = JSON.parse((event as MessageEvent<string>).data) as Room;
          if (next.id !== cur.roomId || next.version > cur.roomVersion) {
            cur.onRoom(next);
          }
        } catch {
          // ignore malformed payload
        }
      });
      es.addEventListener("deleted", (event) => {
        const cur = latestRef.current;
        if (closed || cur.paused) return;
        try {
          const payload = JSON.parse(
            (event as MessageEvent<string>).data,
          ) as { id?: string };
          cur.onDeleted(payload.id || roomId);
        } catch {
          cur.onDeleted(roomId);
        }
      });
    }

    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    const onFocus = () => {
      void refresh();
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    return () => {
      closed = true;
      es?.close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [roomId, follow]);
}
