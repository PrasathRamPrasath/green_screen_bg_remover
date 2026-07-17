import express from 'express';
const router = express.Router();

// Import route modules
import userRoutes from './userRoutes.js';
import mediaRoutes from './mediaRoutes.js';

// Mount routes
router.use('/users', userRoutes);
router.use('/media', mediaRoutes);

export default router;
