import { createFirebaseAdapter } from './firebase-rtdb.js';
import { createLocalAdapter } from './local-channel.js';

/**
 * 產生不易混淆的 4 碼大寫英數房號（排除 I/O/0/1）
 */
export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * 建立房間連線傳輸層（可無縫切換 Firebase Spark 雲端模式 / 本機多視窗試玩模式）
 * @param {'firebase' | 'local'} mode
 * @param {object|null} firebaseConfig
 */
export async function createTransport(mode, firebaseConfig) {
  if (mode === 'firebase' && firebaseConfig) {
    const adapter = createFirebaseAdapter(firebaseConfig);
    await adapter.init();
    return adapter;
  }
  const adapter = createLocalAdapter();
  await adapter.init();
  return adapter;
}
