import express from 'express';
const router = express.Router();
import mediaController from '../controllers/mediaController.js';
import { protect } from '../middleware/authMiddleware.js';
import upload from '../middleware/uploadMiddleware.js';

const { uploadMedia, getHistory, getStats, getMediaById, saveProcessed, deleteMedia } = mediaController;

router.route('/')
  .get(protect, getHistory)
  .post(protect, upload.single('file'), uploadMedia);

router.get('/stats', protect, getStats);

router.route('/:id')
  .get(protect, getMediaById)
  .delete(protect, deleteMedia);

router.post('/:id/processed', protect, upload.single('file'), saveProcessed);

export default router;
