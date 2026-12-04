import { Router } from 'express';
import { register, login, forgotPassword, resetPassword, getMe } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadAvatarMiddleware } from '../middleware/upload.js';

const router = Router();

router.post('/register', uploadAvatarMiddleware.single('avatar'), register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/me', requireAuth, getMe);

export default router;
