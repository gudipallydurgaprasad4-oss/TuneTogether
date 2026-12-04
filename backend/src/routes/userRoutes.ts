import { Router } from 'express';
import {
  getProfile,
  updateProfile,
  toggleFavourite,
  recordListening,
} from '../controllers/userController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadAvatarMiddleware } from '../middleware/upload.js';

const router = Router();

router.get('/profile', requireAuth, getProfile);
router.patch('/profile', requireAuth, uploadAvatarMiddleware.single('avatar'), updateProfile);
router.post('/favourites/:songId', requireAuth, toggleFavourite);
router.post('/history', requireAuth, recordListening);

export default router;
