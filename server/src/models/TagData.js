const mongoose = require('mongoose');

/**
 * TagData — persistent key/value store for RFID tag data.
 * Each RFID tag (identified by its `tagId`) can have one stored value.
 * When a user edits the value on the visualizer, the old entry is replaced
 * (upsert) so the latest value is always available next time the tag is scanned.
 */
const TagDataSchema = new mongoose.Schema(
  {
    tagId: {
      type: String,
      required: true,
      unique: true,  // one record per physical tag
      trim: true,
      index: true
    },
    value: {
      type: String,
      default: '',
      trim: true
    }
  },
  {
    timestamps: true  // createdAt, updatedAt
  }
);

module.exports = mongoose.model('TagData', TagDataSchema);
