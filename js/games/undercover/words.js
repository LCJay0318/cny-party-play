/**
 * 《誰是臥底》台灣過年＆生活精選詞庫
 * 每組詞彙為 [詞A, 詞B]，開局時隨機決定哪個是平民詞、哪個是臥底詞
 */
export const WORD_PACKS = {
  cny: {
    id: 'cny',
    label: '🧧 過年限定',
    description: '年菜、紅包、習俗與走春話題，全家最有共鳴',
    pairs: [
      ['佛跳牆', '烏骨雞湯'],
      ['壓歲錢', '年終獎金'],
      ['刮刮樂', '大樂透'],
      ['放鞭炮', '放煙火'],
      ['貼春聯', '掛燈籠'],
      ['打麻將', '玩撲克牌'],
      ['圍爐', '尾牙'],
      ['烏魚子', '鹹蛋黃'],
      ['蘿蔔糕', '年糕'],
      ['發糕', '黑糖糕'],
      ['瓜子', '開心果'],
      ['牛軋糖', '花生糖'],
      ['拜年', '搶頭香'],
      ['大掃除', '斷捨離'],
      ['回娘家', '出國玩'],
      ['除夕', '元宵節'],
      ['守歲', '熬夜追劇'],
      ['舞龍舞獅', '電音三太子'],
      ['財神爺', '土地公'],
      ['走春', '塞車'],
      ['紅包袋', '禮券'],
      ['火鍋', '薑母鴨'],
    ],
  },
  food: {
    id: 'food',
    label: '🧋 台灣美食',
    description: '夜市小吃、手搖飲與經典點心，老少咸宜',
    pairs: [
      ['珍珠奶茶', '粉圓豆花'],
      ['鹽酥雞', '香雞排'],
      ['臭豆腐', '炸豆腐'],
      ['滷肉飯', '雞肉飯'],
      ['牛肉麵', '陽春麵'],
      ['小籠包', '水餃'],
      ['蔥油餅', '蛋餅'],
      ['蚵仔煎', '蝦仁煎'],
      ['豬血糕', '米腸'],
      ['地瓜球', '白糖粿'],
      ['鳳梨酥', '太陽餅'],
      ['車輪餅', '雞蛋糕'],
      ['刨冰', '雪花冰'],
      ['刈包', '漢堡'],
      ['燒仙草', '愛玉冰'],
      ['大腸麵線', '鍋燒意麵'],
      ['肉圓', '碗粿'],
      ['鐵板燒', '夜市牛排'],
    ],
  },
  life: {
    id: 'life',
    label: '🏠 日常生活',
    description: '生活用品、交通與日常場景，最考驗描述功力',
    pairs: [
      ['高鐵', '台鐵'],
      ['捷運', '公車'],
      ['便利商店', '全聯超市'],
      ['LINE', 'Instagram'],
      ['冷氣', '電風扇'],
      ['棉被', '毛毯'],
      ['眼鏡', '隱形眼鏡'],
      ['雨傘', '雨衣'],
      ['牙刷', '牙線'],
      ['拖鞋', '涼鞋'],
      ['吹風機', '除濕機'],
      ['保溫瓶', '馬克杯'],
      ['電影院', 'KTV'],
      ['夜市', '百貨公司'],
      ['溫泉', '三溫暖'],
      ['露營', '住民宿'],
      ['行動電源', '充電線'],
      ['鬧鐘', '計時器'],
    ],
  },
};

export function pickRandomWordPair(packId = 'all', usedPairs = []) {
  let pool = [];
  if (packId === 'all' || !WORD_PACKS[packId]) {
    Object.values(WORD_PACKS).forEach((p) => {
      pool = pool.concat(p.pairs);
    });
  } else {
    pool = [...WORD_PACKS[packId].pairs];
  }

  const usedSet = new Set(usedPairs);
  const fresh = pool.filter(([a, b]) => !usedSet.has(`${a}|${b}`));
  const candidates = fresh.length > 0 ? fresh : pool;
  const [w1, w2] = candidates[Math.floor(Math.random() * candidates.length)];

  // 隨機交換，避免猜題者背順序
  const swap = Math.random() < 0.5;
  return {
    civilianWord: swap ? w1 : w2,
    undercoverWord: swap ? w2 : w1,
    pairKey: `${w1}|${w2}`,
  };
}
