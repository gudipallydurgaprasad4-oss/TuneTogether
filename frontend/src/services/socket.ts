import { io, Socket } from 'socket.io-client';
import { getStoredToken } from './api';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  const token = getStoredToken();
  if (!socketInstance) {
    const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    socketInstance = io(url, {
      auth: { token },
      autoConnect: Boolean(token),
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
    });
  } else if (token) {
    socketInstance.auth = { token };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
  }
  return socketInstance;
}

export function reconnectSocketWithToken() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  return getSocket();
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
