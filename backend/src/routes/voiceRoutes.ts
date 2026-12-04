import { Router } from 'express';
import { getIceServers } from '../controllers/voiceController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/ice-servers', requireAuth, getIceServers);

export default router;
