import type { TileCode } from "../components/MahjongTile";

export interface YakuHandMeld {
  tiles: TileCode[];
  calledIndex?: number;
  closedKan?: boolean;
}

export interface YakuHandExample {
  closed: TileCode[];
  melds?: YakuHandMeld[];
  win: TileCode;
  badge?: string;
}

export const YAKU_HANDS: Readonly<Record<string, YakuHandExample>> = {
  立直: {
    closed: ["m2", "m3", "m4", "p3", "p4", "p0", "s4", "s5", "s6", "s7", "s8", "z1", "z1"],
    win: "s9",
    badge: "门清立直",
  },
  一发: {
    closed: ["m1", "m2", "m3", "p2", "p3", "p4", "p6", "p7", "s4", "s0", "s6", "m9", "m9"],
    win: "p8",
    badge: "立直一巡内",
  },
  门前清自摸和: {
    closed: ["m2", "m3", "m4", "p1", "p2", "p3", "p7", "p8", "p9", "s2", "s3", "s5", "s5"],
    win: "s4",
    badge: "门清自摸",
  },
  断幺九: {
    closed: ["m2", "m3", "m4", "m6", "m7", "m8", "p3", "p4", "p0", "s4", "s4", "s6", "s7"],
    win: "s8",
    badge: "全2~8",
  },
  平和: {
    closed: ["m2", "m3", "m4", "p3", "p4", "p5", "s2", "s3", "s4", "s6", "s7", "m8", "m8"],
    win: "s8",
    badge: "两面听",
  },
  一杯口: {
    closed: ["m2", "m2", "m3", "m3", "m4", "m4", "p5", "p6", "p7", "s3", "s4", "s8", "s8"],
    win: "s5",
    badge: "同顺×2",
  },
  役牌: {
    closed: ["m2", "m3", "m4", "p4", "p5", "p6", "s2", "s3", "z5", "z5"],
    melds: [{ tiles: ["z7", "z7", "z7"], calledIndex: 0 }],
    win: "s4",
    badge: "副露可",
  },
  抢杠: {
    closed: ["m1", "m2", "m3", "p2", "p3", "p4", "s4", "s6", "s7", "s8", "s9", "m5", "m5"],
    win: "s5",
    badge: "荣和加杠",
  },
  岭上开花: {
    closed: ["m2", "m3", "m4", "p4", "p5", "p6", "s3", "s4", "m7", "m7"],
    melds: [{ tiles: ["z6", "z6", "z6", "z6"], closedKan: true }],
    win: "s5",
    badge: "杠后自摸",
  },
  海底摸月: {
    closed: ["m3", "m4", "m5", "p2", "p3", "p4", "p7", "p8", "p9", "s3", "s4", "z5", "z5"],
    win: "s2",
    badge: "末张自摸",
  },
  河底捞鱼: {
    closed: ["m1", "m2", "m3", "m6", "m7", "m8", "p4", "p5", "p6", "s5", "s6", "p2", "p2"],
    win: "s7",
    badge: "末张荣和",
  },
  双立直: {
    closed: ["m2", "m3", "m4", "p1", "p2", "p3", "s3", "s4", "s5", "s6", "s7", "m9", "m9"],
    win: "s8",
    badge: "首巡立直",
  },
  七对子: {
    closed: ["m1", "m1", "m4", "m4", "p2", "p2", "p8", "p8", "s3", "s3", "s9", "s9", "z7"],
    win: "z7",
    badge: "固定25符",
  },
  对对和: {
    closed: ["m2", "m2", "m2", "p6", "p6", "p6", "s4", "s4", "z1", "z1"],
    melds: [{ tiles: ["s8", "s8", "s8"], calledIndex: 2 }],
    win: "s4",
    badge: "四刻子",
  },
  三暗刻: {
    closed: ["m3", "m3", "m3", "p5", "p5", "p5", "s7", "s7", "s7", "m6", "m7", "p2", "p2"],
    win: "m8",
    badge: "三组暗刻",
  },
  三杠子: {
    closed: ["m4", "m5", "s2", "s2"],
    melds: [
      { tiles: ["m1", "m1", "m1", "m1"], closedKan: true },
      { tiles: ["p9", "p9", "p9", "p9"], calledIndex: 0 },
      { tiles: ["z5", "z5", "z5", "z5"], calledIndex: 2 },
    ],
    win: "m6",
    badge: "三组杠子",
  },
  三色同刻: {
    closed: ["m5", "m5", "m0", "p5", "p5", "p0", "s5", "s5", "s0", "m2", "m3", "z6", "z6"],
    win: "m4",
    badge: "万筒索同刻",
  },
  三色同顺: {
    closed: ["m2", "m3", "m4", "p2", "p3", "p4", "s2", "s3", "s4", "p7", "p8", "m9", "m9"],
    win: "p9",
    badge: "万筒索同顺",
  },
  一气通贯: {
    closed: ["m1", "m2", "m3", "m4", "m0", "m6", "m7", "m8", "m9", "p3", "p4", "s6", "s6"],
    win: "p5",
    badge: "同色1~9",
  },
  混全带幺九: {
    closed: ["m1", "m2", "m3", "p7", "p8", "p9", "s1", "s2", "s3", "z1", "z1", "z7", "z7"],
    win: "z7",
    badge: "含顺子与字牌",
  },
  混老头: {
    closed: ["m1", "m1", "m1", "p9", "p9", "p9", "s1", "s1", "z5", "z5"],
    melds: [{ tiles: ["z1", "z1", "z1"], calledIndex: 0 }],
    win: "s1",
    badge: "全幺九字牌",
  },
  小三元: {
    closed: ["m2", "m3", "m4", "p5", "p6", "p7", "z5", "z5", "z6", "z6"],
    melds: [{ tiles: ["z7", "z7", "z7"], calledIndex: 1 }],
    win: "z6",
    badge: "两刻一雀头",
  },
  二杯口: {
    closed: ["m2", "m2", "m3", "m3", "m4", "m4", "p6", "p6", "p7", "p7", "p8", "p8", "s5"],
    win: "s5",
    badge: "两对同顺",
  },
  纯全带幺九: {
    closed: ["m1", "m2", "m3", "m7", "m8", "m9", "p1", "p2", "p3", "s7", "s8", "p9", "p9"],
    win: "s9",
    badge: "纯数牌幺九",
  },
  混一色: {
    closed: ["p1", "p2", "p3", "p4", "p0", "p6", "p8", "p8", "p8", "z1", "z1", "z6", "z6"],
    win: "z6",
    badge: "一色+字牌",
  },
  清一色: {
    closed: ["s1", "s1", "s1", "s2", "s3", "s4", "s0", "s6", "s7", "s7", "s8", "s9", "s9"],
    win: "s9",
    badge: "纯单一花色",
  },
  国士无双: {
    closed: ["m1", "m9", "p1", "p9", "s1", "s9", "z1", "z2", "z3", "z4", "z5", "z6", "z7"],
    win: "m1",
    badge: "十三面双倍",
  },
  四暗刻: {
    closed: ["m1", "m1", "m1", "p4", "p4", "p4", "s7", "s7", "s7", "z1", "z1", "z1", "z7"],
    win: "z7",
    badge: "单骑双倍",
  },
  大三元: {
    closed: ["m3", "m4", "m5", "s2", "s2", "z5", "z5", "z6", "z6", "z6"],
    melds: [{ tiles: ["z7", "z7", "z7"], calledIndex: 0 }],
    win: "z5",
    badge: "白发中全刻",
  },
  小四喜: {
    closed: ["m4", "m5", "m6", "z1", "z1", "z1", "z2", "z2", "z3", "z3"],
    melds: [{ tiles: ["z4", "z4", "z4"], calledIndex: 2 }],
    win: "z2",
    badge: "三风刻一风对",
  },
  大四喜: {
    closed: ["s5", "s5", "z1", "z1", "z1", "z2", "z2", "z3", "z3", "z3"],
    melds: [{ tiles: ["z4", "z4", "z4"], calledIndex: 0 }],
    win: "z2",
    badge: "双倍役满",
  },
  字一色: {
    closed: ["z1", "z1", "z1", "z2", "z2", "z2", "z5", "z5", "z6", "z6"],
    melds: [{ tiles: ["z7", "z7", "z7"], calledIndex: 1 }],
    win: "z6",
    badge: "全字牌",
  },
  绿一色: {
    closed: ["s2", "s3", "s4", "s2", "s3", "s4", "s6", "s6", "s6", "s8", "s8", "z6", "z6"],
    win: "z6",
    badge: "23468索+发",
  },
  清老头: {
    closed: ["m1", "m1", "m1", "m9", "m9", "m9", "p1", "p1", "s9", "s9"],
    melds: [{ tiles: ["p9", "p9", "p9"], calledIndex: 2 }],
    win: "p1",
    badge: "纯一与九",
  },
  四杠子: {
    closed: ["m5"],
    melds: [
      { tiles: ["m1", "m1", "m1", "m1"], closedKan: true },
      { tiles: ["p4", "p4", "p4", "p4"], calledIndex: 0 },
      { tiles: ["s8", "s8", "s8", "s8"], calledIndex: 1 },
      { tiles: ["z7", "z7", "z7", "z7"], calledIndex: 2 },
    ],
    win: "m5",
    badge: "四组杠子",
  },
  九莲宝灯: {
    closed: ["m1", "m1", "m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m9", "m9"],
    win: "m5",
    badge: "纯正九面双倍",
  },
  天和: {
    closed: ["m1", "m2", "m3", "p2", "p3", "p4", "s4", "s5", "s6", "s7", "s8", "s9", "z1"],
    win: "z1",
    badge: "庄家配牌和",
  },
  地和: {
    closed: ["m2", "m3", "m4", "m6", "m7", "m8", "p3", "p4", "p5", "s2", "s3", "s4", "z2"],
    win: "z2",
    badge: "闲家首巡自摸",
  },
};
