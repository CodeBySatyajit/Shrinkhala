const mongoose = require('mongoose');

const EventSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      trim: true,
      enum: [
        'snapshot',
        'push',
        'pop',
        'enqueue',
        'dequeue',
        'insert',
        'remove',
        'structure',
        'warning',
        'invalid',
        'invalid_move',
        'error',
        'info'
      ]
    },
    id: {
      type: String,
      default: null,
      trim: true
    },
    message: {
      type: String,
      default: null,
      trim: true
    },
    title: {
      type: String,
      default: null,
      trim: true
    },
    line0: {
      type: String,
      default: null,
      trim: true
    },
    line1: {
      type: String,
      default: null,
      trim: true
    },
    source: {
      type: String,
      default: null,
      trim: true
    },
    after: {
      type: String,
      default: null,
      trim: true
    },
    structure: {
      type: String,
      default: 'stack',
      trim: true
    },
    items: {
      type: Array,
      default: undefined
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Index for fast chronological queries
EventSchema.index({ timestamp: -1 });

module.exports = mongoose.model('Event', EventSchema);
