import { Router } from 'express';
import {
  getAdminOverview,
  adminCreateSong,
  adminUpdateSong,
  adminDeleteSong,
  adminListUsers,
  adminListRooms,
  adminListUploads,
  adminModerateUpload,
  adminListReports,
  adminUpdateReport,
} from '../controllers/adminController.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { uploadAudioAndArtwork } from '../middleware/upload.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/overview', getAdminOverview);
router.post(
  '/songs',
  uploadAudioAndArtwork.fields([
    { name: 'audio', maxCount: 1 },
    { name: 'artwork', maxCount: 1 },
  ]),
  adminCreateSong
);
router.patch('/songs/:id', adminUpdateSong);
router.delete('/songs/:id', adminDeleteSong);
router.get('/users', adminListUsers);
router.get('/rooms', adminListRooms);
router.get('/uploads', adminListUploads);
router.patch('/uploads/:id', adminModerateUpload);
router.get('/reports', adminListReports);
router.patch('/reports/:id', adminUpdateReport);

export default router;
