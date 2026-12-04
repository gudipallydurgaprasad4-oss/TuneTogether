import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { env } from '../config/env.js';

export function getIceServers(_req: AuthenticatedRequest, res: Response): void {
  const hasTurn = env.webrtcIceServers.some((server) => {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
    return urls.some((u) => u.startsWith('turn:') || u.startsWith('turns:'));
  });

  res.json({
    iceServers: env.webrtcIceServers,
    hasTurnConfigured: hasTurn,
  });
}
