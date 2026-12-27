import { getBasePath } from "../api";

export type TileCode =
  | "m1" | "m2" | "m3" | "m4" | "m5" | "m6" | "m7" | "m8" | "m9" | "m0"
  | "p1" | "p2" | "p3" | "p4" | "p5" | "p6" | "p7" | "p8" | "p9" | "p0"
  | "s1" | "s2" | "s3" | "s4" | "s5" | "s6" | "s7" | "s8" | "s9" | "s0"
  | "z1" | "z2" | "z3" | "z4" | "z5" | "z6" | "z7"
  | "back" | "blank";

export const TILE_SVG_MAP: Readonly<Record<TileCode, string>> = {
  m1: "Man1.svg",
  m2: "Man2.svg",
  m3: "Man3.svg",
  m4: "Man4.svg",
  m5: "Man5.svg",
  m6: "Man6.svg",
  m7: "Man7.svg",
  m8: "Man8.svg",
  m9: "Man9.svg",
  m0: "Man5-Dora.svg",
  p1: "Pin1.svg",
  p2: "Pin2.svg",
  p3: "Pin3.svg",
  p4: "Pin4.svg",
  p5: "Pin5.svg",
  p6: "Pin6.svg",
  p7: "Pin7.svg",
  p8: "Pin8.svg",
  p9: "Pin9.svg",
  p0: "Pin5-Dora.svg",
  s1: "Sou1.svg",
  s2: "Sou2.svg",
  s3: "Sou3.svg",
  s4: "Sou4.svg",
  s5: "Sou5.svg",
  s6: "Sou6.svg",
  s7: "Sou7.svg",
  s8: "Sou8.svg",
  s9: "Sou9.svg",
  s0: "Sou5-Dora.svg",
  z1: "Ton.svg",
  z2: "Nan.svg",
  z3: "Shaa.svg",
  z4: "Pei.svg",
  z5: "Haku.svg",
  z6: "Hatsu.svg",
  z7: "Chun.svg",
  back: "Back.svg",
  blank: "Blank.svg",
};

export const TILE_LABEL_MAP: Readonly<Record<TileCode, string>> = {
  m1: "一万",
  m2: "二万",
  m3: "三万",
  m4: "四万",
  m5: "五万",
  m6: "六万",
  m7: "七万",
  m8: "八万",
  m9: "九万",
  m0: "赤五万",
  p1: "一筒",
  p2: "二筒",
  p3: "三筒",
  p4: "四筒",
  p5: "五筒",
  p6: "六筒",
  p7: "七筒",
  p8: "八筒",
  p9: "九筒",
  p0: "赤五筒",
  s1: "一索",
  s2: "二索",
  s3: "三索",
  s4: "四索",
  s5: "五索",
  s6: "六索",
  s7: "七索",
  s8: "八索",
  s9: "九索",
  s0: "赤五索",
  z1: "东",
  z2: "南",
  z3: "西",
  z4: "北",
  z5: "白",
  z6: "发",
  z7: "中",
  back: "暗牌",
  blank: "空白牌",
};

export function tileSrc(code: TileCode): string {
  return `${getBasePath()}/tiles/${TILE_SVG_MAP[code]}`;
}

export function tileLabel(code: TileCode): string {
  return TILE_LABEL_MAP[code];
}

export type TileSize = "xs" | "sm" | "md" | "lg";

export interface MahjongTileProps {
  code: TileCode;
  size?: TileSize;
  sideways?: boolean;
  winning?: boolean;
  alt?: string;
  className?: string;
  decorative?: boolean;
}

export function MahjongTile({
  code,
  size = "sm",
  sideways = false,
  winning = false,
  alt,
  className = "",
  decorative = false,
}: MahjongTileProps) {
  const label = alt ?? TILE_LABEL_MAP[code];
  const isBack = code === "back";
  const classes = [
    "mj-tile",
    `mj-tile-${size}`,
    sideways ? "mj-tile-sideways" : "",
    winning ? "mj-tile-winning" : "",
    isBack ? "mj-tile-back" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} data-tile={code}>
      <img
        src={tileSrc(code)}
        alt={decorative ? "" : label}
        aria-hidden={decorative ? "true" : undefined}
        loading="lazy"
        decoding="async"
        draggable={false}
      />
      {winning && (
        <span className="mj-tile-win-tag" aria-hidden="true">
          和
        </span>
      )}
    </span>
  );
}
