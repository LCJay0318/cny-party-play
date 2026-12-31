/**
 * 《你畫我猜》好畫又爆笑的題庫（附分類提示與預設向量塗鴉範本供 AI 畫師使用）
 */
export const DRAW_GUESS_PACKS = {
  cny: {
    label: '🧧 過年團圓畫題',
    words: [
      { word: '紅包', cat: '過年物品' },
      { word: '燈籠', cat: '過年裝飾' },
      { word: '鞭炮', cat: '過年習俗' },
      { word: '春聯', cat: '過年裝飾' },
      { word: '舞龍', cat: '過年表演' },
      { word: '麻將', cat: '過年娛樂' },
      { word: '煙火', cat: '節慶夜景' },
      { word: '元寶', cat: '吉祥物品' },
      { word: '財神爺', cat: '吉祥人物' },
      { word: '橘子', cat: '過年水果' },
      { word: '鳳梨', cat: '吉祥水果' },
      { word: '火鍋', cat: '團圓美食' },
      { word: '餃子', cat: '過年美食' },
      { word: '刮刮樂', cat: '過年娛樂' },
      { word: '塞車', cat: '過年日常' },
      { word: '拜拜', cat: '過年習俗' },
      { word: '烏魚子', cat: '高檔年菜' },
      { word: '糖葫蘆', cat: '廟會零食' },
    ],
  },
  food: {
    label: '🍜 台灣美食畫題',
    words: [
      { word: '珍珠奶茶', cat: '國民飲料' },
      { word: '披薩', cat: '西式美食' },
      { word: '漢堡', cat: '速食' },
      { word: '拉麵', cat: '日式料理' },
      { word: '壽司', cat: '日式料理' },
      { word: '冰淇淋', cat: '冰品甜點' },
      { word: '西瓜', cat: '水果' },
      { word: '香蕉', cat: '水果' },
      { word: '草莓', cat: '水果' },
      { word: '荷包蛋', cat: '早餐' },
      { word: '雞腿', cat: '美食' },
      { word: '甜甜圈', cat: '甜點' },
      { word: '蛋糕', cat: '甜點' },
      { word: '薯條', cat: '炸物' },
      { word: '小籠包', cat: '台灣美食' },
      { word: '芒果冰', cat: '冰品' },
      { word: '章魚燒', cat: '夜市小吃' },
      { word: '烤香腸', cat: '夜市小吃' },
    ],
  },
  life: {
    label: '🐼 動物日常畫題',
    words: [
      { word: '太陽', cat: '自然景觀' },
      { word: '彩虹', cat: '自然景觀' },
      { word: '雨傘', cat: '生活用品' },
      { word: '房子', cat: '建築' },
      { word: '聖誕樹', cat: '節日植物' },
      { word: '貓咪', cat: '動物' },
      { word: '恐龍', cat: '遠古動物' },
      { word: '企鵝', cat: '動物' },
      { word: '章魚', cat: '海洋生物' },
      { word: '蝴蝶', cat: '昆蟲' },
      { word: '長頸鹿', cat: '動物' },
      { word: '幽浮', cat: '科幻' },
      { word: '火箭', cat: '交通工具' },
      { word: '飛機', cat: '交通工具' },
      { word: '腳踏車', cat: '交通工具' },
      { word: '眼鏡', cat: '穿戴配件' },
      { word: '吉他', cat: '樂器' },
      { word: '鬼屋', cat: '恐怖建築' },
      { word: '機器人', cat: '科幻' },
      { word: '雪人', cat: '冬季' },
    ],
  },
};

export const DRAW_COLORS = ['#18181B', '#DC2626', '#0D9488', '#2563EB', '#D97706', '#FFFFFF'];

export function pickDrawCandidates(packKey = 'all', usedWords = [], count = 3) {
  let pool = [];
  if (packKey === 'all') {
    pool = [...DRAW_GUESS_PACKS.cny.words, ...DRAW_GUESS_PACKS.food.words, ...DRAW_GUESS_PACKS.life.words];
  } else {
    pool = DRAW_GUESS_PACKS[packKey]?.words || DRAW_GUESS_PACKS.cny.words;
  }
  const used = new Set(usedWords || []);
  let fresh = pool.filter((item) => !used.has(item.word));
  if (fresh.length < count) fresh = [...pool];
  const copy = [...fresh];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

/**
 * 幫 AI 機器人畫師產生可愛的塗鴉筆畫（320x240 座標系）
 */
export function buildBotDoodleStrokes(word) {
  // 根據不同詞提供幾個可愛辨識度高的簡筆畫，其餘用喜氣星星/笑臉圖案
  const circle = (cx, cy, r, c, w = 4) => {
    const p = [];
    for (let i = 0; i <= 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      p.push(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r));
    }
    return { c, w, p };
  };
  if (word.includes('紅包') || word.includes('春聯')) {
    return [
      { c: 1, w: 5, p: [110, 42, 210, 42, 210, 196, 110, 196, 110, 42] },
      { c: 4, w: 4, p: [112, 74, 160, 108, 208, 74] },
      circle(160, 108, 16, 4, 4),
    ];
  }
  if (word.includes('燈籠') || word.includes('橘子') || word.includes('太陽')) {
    return [
      circle(160, 120, 56, 1, 5),
      { c: 4, w: 4, p: [142, 56, 178, 56, 178, 66, 142, 66, 142, 56] },
      { c: 4, w: 4, p: [142, 174, 178, 174, 178, 184, 142, 184, 142, 174] },
      { c: 4, w: 3, p: [160, 184, 160, 216] },
      { c: 4, w: 3, p: [152, 184, 148, 210] },
      { c: 4, w: 3, p: [168, 184, 172, 210] },
    ];
  }
  if (word.includes('房子') || word.includes('鬼屋')) {
    return [
      { c: 1, w: 5, p: [78, 112, 160, 46, 242, 112, 78, 112] },
      { c: 0, w: 4, p: [98, 112, 98, 198, 222, 198, 222, 112] },
      { c: 4, w: 4, p: [144, 198, 144, 148, 176, 148, 176, 198] },
    ];
  }
  // 預設可愛笑臉 + 閃光塗鴉
  return [
    circle(160, 122, 60, 4, 5),
    circle(138, 108, 6, 0, 4),
    circle(182, 108, 6, 0, 4),
    { c: 1, w: 4, p: [134, 140, 148, 154, 160, 158, 172, 154, 186, 140] },
    { c: 2, w: 3, p: [62, 66, 76, 80] },
    { c: 2, w: 3, p: [258, 66, 244, 80] },
  ];
}
