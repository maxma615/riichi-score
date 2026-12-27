import { useState } from "react";
import { getBasePath } from "../api";
import type { Room } from "../types";

interface ShareModalProps {
  room: Room;
  onError: (msg: string) => void;
}

export function ShareModal({ room, onError }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const base = getBasePath();
  const inviteUrl = `${location.origin}${base}/?join=${room.code}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch (e) {
      onError(e instanceof Error ? e.message : "复制失败");
    }
  };

  return (
    <>
      <img
        className="qr"
        src={`${base}/api/rooms/${room.id}/qr`}
        alt="牌桌加入二维码"
      />
      <p className="muted">
        朋友扫码自动入座，开局前可调整顺序。也可以直接填写线下玩家。
      </p>
      <p className="share-url">{inviteUrl}</p>
      <button type="button" id="copy-link" onClick={handleCopy}>
        {copied ? "已复制" : "复制邀请链接"}
      </button>
    </>
  );
}
