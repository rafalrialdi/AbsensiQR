import { io } from 'socket.io-client';
import { API_ORIGIN } from './api';
import { getAuthToken } from './auth';

let socketInstance = null;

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
    transports: ['websocket', 'polling'],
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
