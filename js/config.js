import { FIREBASE_CONFIG } from '../firebase-config.js';

const STORAGE_CONFIG_KEY = 'cny_party_firebase_config_v1';
const STORAGE_MODE_KEY = 'cny_party_sync_mode_v1';

export function isValidFirebaseConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  return Boolean(
    typeof cfg.apiKey === 'string' &&
      cfg.apiKey.trim().length > 5 &&
      typeof cfg.databaseURL === 'string' &&
      /^https:\/\/.+/.test(cfg.databaseURL.trim()) &&
      typeof cfg.projectId === 'string' &&
      cfg.projectId.trim().length > 0
  );
}

export function getActiveFirebaseConfig() {
  if (isValidFirebaseConfig(FIREBASE_CONFIG)) {
    return { config: FIREBASE_CONFIG, source: 'file' };
  }
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidFirebaseConfig(parsed)) {
        return { config: parsed, source: 'localStorage' };
      }
    }
  } catch {
    // ignore malformed storage
  }
  return { config: null, source: 'none' };
}

export function saveLocalFirebaseConfig(cfg) {
  if (!isValidFirebaseConfig(cfg)) {
    throw new Error('Firebase 設定缺少必要欄位（需包含 apiKey、databaseURL、projectId）');
  }
  const cleaned = {
    apiKey: cfg.apiKey.trim(),
    authDomain: (cfg.authDomain || '').trim(),
    databaseURL: cfg.databaseURL.trim().replace(/\/+$/, ''),
    projectId: cfg.projectId.trim(),
    storageBucket: (cfg.storageBucket || '').trim(),
    messagingSenderId: (cfg.messagingSenderId || '').trim(),
    appId: (cfg.appId || '').trim(),
  };
  localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(cleaned));
  localStorage.setItem(STORAGE_MODE_KEY, 'firebase');
  return cleaned;
}

export function clearLocalFirebaseConfig() {
  localStorage.removeItem(STORAGE_CONFIG_KEY);
  if (!isValidFirebaseConfig(FIREBASE_CONFIG)) {
    localStorage.setItem(STORAGE_MODE_KEY, 'local');
  }
}

export function getPreferredMode() {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1') {
    return 'local';
  }
  const { config } = getActiveFirebaseConfig();
  return config ? 'firebase' : 'local';
}

export function setPreferredMode(mode) {
  localStorage.setItem(STORAGE_MODE_KEY, mode === 'firebase' ? 'firebase' : 'local');
}

/**
 * 支援直接貼上 Firebase Console 整段 JS 物件或 JSON
 */
export function parseFirebaseConfigInput(rawText) {
  const text = (rawText || '').trim();
  if (!text) throw new Error('請貼上 Firebase 設定內容');

  // 先嘗試直接 JSON.parse
  try {
    return JSON.parse(text);
  } catch {
    // 解析 Firebase Console 常見的 const firebaseConfig = { apiKey: "...", ... };
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      throw new Error('找不到有效的 { ... } 設定區塊，請完整複製 firebaseConfig');
    }
    const objBody = text.slice(start, end + 1);
    const result = {};
    const fieldRegex = /["']?(\w+)["']?\s*:\s*["']([^"']*)["']/g;
    let match;
    while ((match = fieldRegex.exec(objBody)) !== null) {
      result[match[1]] = match[2];
    }
    if (!isValidFirebaseConfig(result)) {
      throw new Error('解析失敗，請確認內容包含 apiKey、databaseURL 與 projectId');
    }
    return result;
  }
}
