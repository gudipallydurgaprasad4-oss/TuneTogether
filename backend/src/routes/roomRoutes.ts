import { Router } from 'express';
import {
  createRoom,
  listPublicRooms,
  getRoomPreview,
  verifyRoomAccess,
  getRoomStats,
  updateRoomSettings,
  endRoomSession,
  submitReport,
} from '../controllers/roomController.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/public', listPublicRooms);
router.post('/', requireAuth, createRoom);
router.get('/:roomId', optionalAuth, getRoomPreview);
router.post('/:roomId/verify', requireAuth, verifyRoomAccess);
router.get('/:roomId/stats', requireAuth, getRoomStats);
router.patch('/:roomId/settings', requireAuth, updateRoomSettings);
router.post('/:roomId/end', requireAuth, endRoomSession);
router.post('/:roomId/report', requireAuth, submitReport);

export default router;
