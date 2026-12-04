import { Router } from 'express';
import {
  listSongs,
  getSearchSuggestions,
  getCatalogueMeta,
  getSongById,
} from '../controllers/songController.js';

const router = Router();

router.get('/', listSongs);
router.get('/suggestions', getSearchSuggestions);
router.get('/meta', getCatalogueMeta);
router.get('/:id', getSongById);

export default router;
