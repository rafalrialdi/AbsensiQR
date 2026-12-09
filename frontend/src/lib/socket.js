import { io } from 'socket.io-client';
import { API_ORIGIN } from './api';
import { getAuthToken } from './auth';

let socketInstance = null;
let socketUnauthorizedHandler = null;

export function setSocketUnauthorizedHandler(handler) {
  socketUnauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export function getSocket() {
  const token = getAuthToken();
  if (!token) return null;

  if (socketInstance) {
    if (!socketInstance.connected) {
      socketInstance.auth = { token };
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(API_ORIGIN || '/', {
    auth: { token },
    transports: ['polling', 'websocket'],
  });

  socketInstance.on('connect_error', (err) => {
    const msg = String(err?.message || '');
    if (/token|akun|sesi|login|401/i.test(msg) && socketUnauthorizedHandler) {
      socketUnauthorizedHandler({ status: 401 });
    }
  });

  return socketInstance;
}

export function reconnectSocket() {
  const token = getAuthToken();
  if (!token || !socketInstance) return;
  socketInstance.auth = { token };
  socketInstance.disconnect().connect();
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
