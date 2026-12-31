/**
 * 本機多視窗即時同步層（BroadcastChannel + localStorage）
 * 用途：免申請帳號即可在單機（開多個分頁或加 AI 機器人）完整體驗與測試所有多人功能！
 */
const STORAGE_PREFIX = 'cny_party_local_room_';
const SESSION_UID_KEY = 'cny_party_tab_uid';
const CHANNEL_NAME = 'cny_party_local_sync_v1';

function getOrCreateTabUid() {
  let uid = sessionStorage.getItem(SESSION_UID_KEY);
  if (!uid) {
    uid = `p_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_UID_KEY, uid);
  }
  return uid;
}

function readRoom(roomCode) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + roomCode);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeRoom(roomCode, roomData, channel) {
  localStorage.setItem(STORAGE_PREFIX + roomCode, JSON.stringify(roomData));
  try {
    channel?.postMessage({ type: 'room_updated', roomCode, ts: Date.now() });
  } catch {
    // ignore closed channel
  }
}

export function createLocalAdapter() {
  const uid = getOrCreateTabUid();
  let channel = null;
  const listeners = new Set();

  function notifyAll(roomCode) {
    const room = readRoom(roomCode);
    listeners.forEach((fn) => fn(roomCode, room));
  }

  return {
    mode: 'local',

    async init() {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (ev) => {
          if (ev.data?.type === 'room_updated' && ev.data.roomCode) {
            notifyAll(ev.data.roomCode);
          }
        };
      }
      window.addEventListener('storage', (ev) => {
        if (ev.key && ev.key.startsWith(STORAGE_PREFIX)) {
          const roomCode = ev.key.slice(STORAGE_PREFIX.length);
          notifyAll(roomCode);
        }
      });
      return uid;
    },

    getUserId() {
      return uid;
    },

    async roomExists(roomCode) {
      const room = readRoom(roomCode);
      return Boolean(room?.public);
    },

    async getPublicState(roomCode) {
      return readRoom(roomCode)?.public || null;
    },

    async createRoom(roomCode, initialPublicState) {
      const room = {
        public: initialPublicState,
        secrets: {},
        actions: {},
      };
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    async upsertPlayer(roomCode, playerId, playerData) {
      const room = readRoom(roomCode);
      if (!room) throw new Error('找不到此房間，請確認房號是否正確');
      room.public.players = room.public.players || {};
      room.public.players[playerId] = playerData;
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    async removePlayer(roomCode, playerId) {
      const room = readRoom(roomCode);
      if (!room) return;
      if (room.public.players) delete room.public.players[playerId];
      if (room.actions) delete room.actions[playerId];
      if (room.secrets) delete room.secrets[playerId];
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    async setupPresence(roomCode, playerId) {
      const room = readRoom(roomCode);
      if (room?.public?.players?.[playerId]) {
        room.public.players[playerId].online = true;
        writeRoom(roomCode, room, channel);
        notifyAll(roomCode);
      }
    },

    async clearPresence(roomCode, playerId) {
      const room = readRoom(roomCode);
      if (room?.public?.players?.[playerId]) {
        room.public.players[playerId].online = false;
        writeRoom(roomCode, room, channel);
        notifyAll(roomCode);
      }
    },

    async updatePublic(roomCode, partialState) {
      const room = readRoom(roomCode);
      if (!room) return;
      Object.assign(room.public, partialState);
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    async writeSecrets(roomCode, secretsByUid) {
      const room = readRoom(roomCode);
      if (!room) return;
      room.secrets = { ...(room.secrets || {}), ...secretsByUid };
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    async clearActions(roomCode) {
      const room = readRoom(roomCode);
      if (!room) return;
      room.actions = {};
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    async submitAction(roomCode, playerId, actionPayload) {
      const room = readRoom(roomCode);
      if (!room) return;
      room.actions = room.actions || {};
      room.actions[playerId] = {
        ...(room.actions[playerId] || {}),
        ...actionPayload,
      };
      writeRoom(roomCode, room, channel);
      notifyAll(roomCode);
    },

    subscribePublic(roomCode, onData) {
      const handler = (changedCode, room) => {
        if (changedCode === roomCode) onData(room?.public || null);
      };
      listeners.add(handler);
      onData(readRoom(roomCode)?.public || null);
      return () => listeners.delete(handler);
    },

    subscribeSecret(roomCode, targetUid, onData) {
      const handler = (changedCode, room) => {
        if (changedCode === roomCode) onData(room?.secrets?.[targetUid] || null);
      };
      listeners.add(handler);
      onData(readRoom(roomCode)?.secrets?.[targetUid] || null);
      return () => listeners.delete(handler);
    },

    subscribeActions(roomCode, onData) {
      const handler = (changedCode, room) => {
        if (changedCode === roomCode) onData(room?.actions || {});
      };
      listeners.add(handler);
      onData(readRoom(roomCode)?.actions || {});
      return () => listeners.delete(handler);
    },

    async getActions(roomCode) {
      return readRoom(roomCode)?.actions || {};
    },

    async writeHostMeta(roomCode, meta) {
      const room = readRoom(roomCode);
      if (!room) return;
      room.hostMeta = meta;
      writeRoom(roomCode, room, channel);
    },

    async getHostMeta(roomCode) {
      return readRoom(roomCode)?.hostMeta || null;
    },
  };
}
