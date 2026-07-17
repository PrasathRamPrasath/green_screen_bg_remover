import fs from 'fs';
import path from 'path';
import Media from '../models/Media.js';
import { uploadsDir } from '../middleware/uploadMiddleware.js';

// @desc    Upload a new image/video for processing
// @route   POST /api/media/upload
// @access  Private
const uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const mediaType = req.file.mimetype.startsWith('video') ? 'video' : 'image';

    const media = await Media.create({
      user: req.user._id,
      originalName: req.file.originalname,
      mediaType,
      originalUrl: `/uploads/${req.file.filename}`,
      fileSize: req.file.size,
      status: 'uploaded',
    });

    res.status(201).json(media);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get processing history for the logged-in user
// @route   GET /api/media
// @access  Private
const getHistory = async (req, res) => {
  try {
    const media = await Media.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json(media);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get dashboard stats for the logged-in user
// @route   GET /api/media/stats
// @access  Private
const getStats = async (req, res) => {
  try {
    const [total, completed, images, videos] = await Promise.all([
      Media.countDocuments({ user: req.user._id }),
      Media.countDocuments({ user: req.user._id, status: 'completed' }),
      Media.countDocuments({ user: req.user._id, mediaType: 'image' }),
      Media.countDocuments({ user: req.user._id, mediaType: 'video' }),
    ]);
    const recent = await Media.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(5);

    res.json({ total, completed, images, videos, recent });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get a single media record
// @route   GET /api/media/:id
// @access  Private
const getMediaById = async (req, res) => {
  try {
    const media = await Media.findOne({ _id: req.params.id, user: req.user._id });
    if (!media) {
      return res.status(404).json({ message: 'Media not found' });
    }
    res.json(media);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Save the processed (background-removed/replaced) output
// @route   POST /api/media/:id/processed
// @access  Private
const saveProcessed = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No processed file uploaded' });
    }

    const media = await Media.findOne({ _id: req.params.id, user: req.user._id });
    if (!media) {
      return res.status(404).json({ message: 'Media not found' });
    }

    if (media.processedUrl) {
      const oldPath = path.join(uploadsDir, path.basename(media.processedUrl));
      fs.promises.unlink(oldPath).catch(() => {});
    }

    media.processedUrl = `/uploads/${req.file.filename}`;
    media.backgroundMode = req.body.backgroundMode || media.backgroundMode;
    media.backgroundValue = req.body.backgroundValue || media.backgroundValue;
    media.keyColor = req.body.keyColor || media.keyColor;
    media.threshold = req.body.threshold ?? media.threshold;
    media.softness = req.body.softness ?? media.softness;
    media.status = 'completed';

    await media.save();
    res.json(media);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete a media record and its files
// @route   DELETE /api/media/:id
// @access  Private
const deleteMedia = async (req, res) => {
  try {
    const media = await Media.findOne({ _id: req.params.id, user: req.user._id });
    if (!media) {
      return res.status(404).json({ message: 'Media not found' });
    }

    for (const url of [media.originalUrl, media.processedUrl]) {
      if (!url) continue;
      const filePath = path.join(uploadsDir, path.basename(url));
      fs.promises.unlink(filePath).catch(() => {});
    }

    await media.deleteOne();
    res.json({ message: 'Media removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export default {
  uploadMedia,
  getHistory,
  getStats,
  getMediaById,
  saveProcessed,
  deleteMedia,
};
