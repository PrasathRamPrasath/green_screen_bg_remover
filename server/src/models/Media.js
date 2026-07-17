import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    originalName: {
      type: String,
      required: true,
    },
    mediaType: {
      type: String,
      enum: ['image', 'video'],
      required: true,
    },
    originalUrl: {
      type: String,
      required: true,
    },
    processedUrl: {
      type: String,
      default: '',
    },
    thumbnailUrl: {
      type: String,
      default: '',
    },
    backgroundMode: {
      type: String,
      enum: ['transparent', 'color', 'image', 'template'],
      default: 'transparent',
    },
    backgroundValue: {
      type: String,
      default: '',
    },
    keyColor: {
      type: String,
      default: '#00ff00',
    },
    threshold: {
      type: Number,
      default: 40,
    },
    softness: {
      type: Number,
      default: 18,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['uploaded', 'processing', 'completed', 'failed'],
      default: 'uploaded',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Media', mediaSchema);
