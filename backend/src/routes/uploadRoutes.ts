import { Router } from 'express';
import {
  listMyUploads,
  createUpload,
  deleteMyUpload,
} from '../controllers/uploadController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadAudioAndArtwork } from '../middleware/upload.js';

const router = Router();

router.get('/mine', requireAuth, listMyUploads);
router.post(
  '/',
  requireAuth,
  uploadAudioAndArtwork.fields([
    { name: 'audio', maxCount: 1 },
    { name: 'artwork', maxCount: 1 },
  ]),
  createUpload
);
router.delete('/:id', requireAuth, deleteMyUpload);

export default router;
