/**
 * Firebase Spark 免費方案 Realtime Database + Anonymous Auth 連線層
 *
 * 資料結構：
 * - rooms/{roomCode}/public           : 公開房間狀態（所有人可讀、房主可寫）
 * - rooms/{roomCode}/public/players/{uid} : 玩家基本資料與在線狀態（本人與房主可寫）
 * - rooms/{roomCode}/secrets/{uid}    : 該玩家專屬秘密身分與詞彙（僅本人可讀、房主可寫）
 * - rooms/{roomCode}/actions/{uid}    : 該玩家本回合操作/匿名投票（本人可寫、房主與本人可讀）
 */
const FIREBASE_VERSION = '11.1.0';
const CDN_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

let cachedModules = null;

async function loadFirebaseModules() {
  if (cachedModules) return cachedModules;
  const [appMod, authMod, dbMod] = await Promise.all([
    import(`${CDN_BASE}/firebase-app.js`),
    import(`${CDN_BASE}/firebase-auth.js`),
    import(`${CDN_BASE}/firebase-database.js`),
  ]);
  cachedModules = { appMod, authMod, dbMod };
  return cachedModules;
}

export function createFirebaseAdapter(firebaseConfig) {
  let app = null;
  let auth = null;
  let db = null;
  let mods = null;
  let currentUid = null;
  let activeDisconnectRef = null;

  return {
    mode: 'firebase',

    async init() {
      mods = await loadFirebaseModules();
      const { initializeApp, getApps, deleteApp } = mods.appMod;
      const { getAuth, signInAnonymously } = mods.authMod;
      const { getDatabase } = mods.dbMod;

      const existing = getApps().find((a) => a.name === 'cny-party');
      if (existing) {
        await deleteApp(existing);
      }
      app = initializeApp(firebaseConfig, 'cny-party');
      auth = getAuth(app);
      db = getDatabase(app);

      try {
        const cred = await signInAnonymously(auth);
        currentUid = cred.user.uid;
      } catch (err) {
        if (err?.code === 'auth/operation-not-allowed' || err?.code === 'auth/admin-restricted-operation') {
          throw new Error(
            '請先在 Firebase Console → Authentication → Sign-in method 啟用「匿名（Anonymous）」登入，再重新整理即可！'
          );
        }
        throw new Error(`Firebase 連線驗證失敗：${err?.message || err}`);
      }
      return currentUid;
    },

    getUserId() {
      return currentUid;
    },

    async roomExists(roomCode) {
      const { ref, get } = mods.dbMod;
      const snap = await get(ref(db, `rooms/${roomCode}/public`));
      return snap.exists();
    },

    async getPublicState(roomCode) {
      const { ref, get } = mods.dbMod;
      const snap = await get(ref(db, `rooms/${roomCode}/public`));
      return snap.exists() ? snap.val() : null;
    },

    async createRoom(roomCode, initialPublicState) {
      const { ref, set } = mods.dbMod;
      await set(ref(db, `rooms/${roomCode}/public`), initialPublicState);
      await this.setupPresence(roomCode, currentUid);
    },

    async upsertPlayer(roomCode, playerId, playerData) {
      const { ref, set } = mods.dbMod;
      await set(ref(db, `rooms/${roomCode}/public/players/${playerId}`), playerData);
      if (playerId === currentUid) {
        await this.setupPresence(roomCode, currentUid);
      }
    },

    async removePlayer(roomCode, playerId) {
      const { ref, remove } = mods.dbMod;
      await remove(ref(db, `rooms/${roomCode}/public/players/${playerId}`));
      await remove(ref(db, `rooms/${roomCode}/actions/${playerId}`)).catch(() => {});
      await remove(ref(db, `rooms/${roomCode}/secrets/${playerId}`)).catch(() => {});
    },

    async setupPresence(roomCode, uid) {
      const { ref, onDisconnect, set } = mods.dbMod;
      if (activeDisconnectRef) {
        await activeDisconnectRef.cancel().catch(() => {});
        activeDisconnectRef = null;
      }
      const onlineRef = ref(db, `rooms/${roomCode}/public/players/${uid}/online`);
      const disc = onDisconnect(onlineRef);
      activeDisconnectRef = disc;
      await disc.set(false);
      await set(onlineRef, true);
    },

    async clearPresence(roomCode, uid) {
      const { ref, set } = mods.dbMod;
      if (activeDisconnectRef) {
        await activeDisconnectRef.cancel().catch(() => {});
        activeDisconnectRef = null;
      }
      await set(ref(db, `rooms/${roomCode}/public/players/${uid}/online`), false).catch(() => {});
    },

    async updatePublic(roomCode, partialState) {
      const { ref, update } = mods.dbMod;
      await update(ref(db, `rooms/${roomCode}/public`), partialState);
    },

    async writeSecrets(roomCode, secretsByUid) {
      const { ref, set } = mods.dbMod;
      await Promise.all(
        Object.entries(secretsByUid).map(([uid, payload]) =>
          set(ref(db, `rooms/${roomCode}/secrets/${uid}`), payload)
        )
      );
    },

    async clearActions(roomCode) {
      const { ref, remove } = mods.dbMod;
      await remove(ref(db, `rooms/${roomCode}/actions`)).catch(() => {});
    },

    async submitAction(roomCode, playerId, actionPayload) {
      const { ref, update } = mods.dbMod;
      await update(ref(db, `rooms/${roomCode}/actions/${playerId}`), actionPayload);
    },

    subscribePublic(roomCode, onData, onError) {
      const { ref, onValue } = mods.dbMod;
      const target = ref(db, `rooms/${roomCode}/public`);
      return onValue(
        target,
        (snap) => onData(snap.exists() ? snap.val() : null),
        (err) => onError?.(err)
      );
    },

    subscribeSecret(roomCode, uid, onData, onError) {
      const { ref, onValue } = mods.dbMod;
      const target = ref(db, `rooms/${roomCode}/secrets/${uid}`);
      return onValue(
        target,
        (snap) => onData(snap.exists() ? snap.val() : null),
        (err) => onError?.(err)
      );
    },

    subscribeActions(roomCode, onData, onError) {
      const { ref, onValue } = mods.dbMod;
      const target = ref(db, `rooms/${roomCode}/actions`);
      return onValue(
        target,
        (snap) => onData(snap.exists() ? snap.val() : {}),
        (err) => onError?.(err)
      );
    },

    async getActions(roomCode) {
      const { ref, get } = mods.dbMod;
      const snap = await get(ref(db, `rooms/${roomCode}/actions`));
      return snap.exists() ? snap.val() : {};
    },

    async writeHostMeta(roomCode, meta) {
      const { ref, set } = mods.dbMod;
      await set(ref(db, `rooms/${roomCode}/hostMeta`), meta);
    },

    async getHostMeta(roomCode) {
      const { ref, get } = mods.dbMod;
      const snap = await get(ref(db, `rooms/${roomCode}/hostMeta`));
      return snap.exists() ? snap.val() : null;
    },
  };
}
