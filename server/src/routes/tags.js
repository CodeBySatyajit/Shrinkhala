const express = require('express');
const router = express.Router();
const TagData = require('../models/TagData');
const { getDBStatus } = require('../config/db');

// In-memory fallback when MongoDB is offline
// tagId -> value
const inMemoryTagStore = new Map();

/**
 * GET /api/tags
 * Returns all stored tag values as an array.
 */
router.get('/', async (req, res) => {
  try {
    const dbStatus = getDBStatus();
    if (dbStatus.connected) {
      const tags = await TagData.find({}).lean();
      return res.json({ success: true, source: 'mongodb', tags });
    }
    // Fallback: in-memory
    const tags = Array.from(inMemoryTagStore.entries()).map(([tagId, value]) => ({
      tagId,
      value
    }));
    return res.json({ success: true, source: 'in-memory', tags });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/tags/:tagId
 * Returns the stored value for a single RFID tag.
 * Returns { tagId, value } — value is null/empty string if never set.
 */
router.get('/:tagId', async (req, res) => {
  try {
    const { tagId } = req.params;
    const dbStatus = getDBStatus();

    if (dbStatus.connected) {
      const tag = await TagData.findOne({ tagId }).lean();
      if (!tag) return res.json({ success: true, tagId, value: '' });
      return res.json({ success: true, tagId: tag.tagId, value: tag.value });
    }

    // Fallback
    const value = inMemoryTagStore.get(tagId) ?? '';
    return res.json({ success: true, source: 'in-memory', tagId, value });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/tags/:tagId
 * Upsert: set (or overwrite) the value for a tag.
 * Body: { value: "new value" }
 */
router.put('/:tagId', async (req, res) => {
  try {
    const { tagId } = req.params;
    const { value } = req.body;

    if (value === undefined || value === null) {
      return res.status(400).json({ success: false, error: "Missing 'value' in request body" });
    }

    const dbStatus = getDBStatus();

    if (dbStatus.connected) {
      const tag = await TagData.findOneAndUpdate(
        { tagId },
        { tagId, value: String(value) },
        { upsert: true, new: true }
      ).lean();
      console.log(`[Tags] Updated tag '${tagId}' → '${value}'`);
      return res.json({ success: true, tagId: tag.tagId, value: tag.value });
    }

    // Fallback
    inMemoryTagStore.set(tagId, String(value));
    console.log(`[Tags] (in-memory) Updated tag '${tagId}' → '${value}'`);
    return res.json({ success: true, source: 'in-memory', tagId, value: String(value) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/tags/:tagId
 * Remove a tag's stored value.
 */
router.delete('/:tagId', async (req, res) => {
  try {
    const { tagId } = req.params;
    const dbStatus = getDBStatus();

    if (dbStatus.connected) {
      await TagData.deleteOne({ tagId });
    } else {
      inMemoryTagStore.delete(tagId);
    }

    console.log(`[Tags] Deleted tag '${tagId}'`);
    return res.json({ success: true, tagId });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/tags/batch?ids=N1,N2,N3
 * Fetch values for multiple tag IDs at once.
 * Returns a map: { N1: "42", N2: "hello", N3: "" }
 */
router.get('/batch/lookup', async (req, res) => {
  try {
    const idsParam = req.query.ids;
    if (!idsParam) return res.json({ success: true, tagValues: {} });

    const ids = idsParam.split(',').map((s) => s.trim()).filter(Boolean);
    const dbStatus = getDBStatus();

    if (dbStatus.connected) {
      const records = await TagData.find({ tagId: { $in: ids } }).lean();
      const tagValues = {};
      ids.forEach((id) => { tagValues[id] = ''; });
      records.forEach((r) => { tagValues[r.tagId] = r.value; });
      return res.json({ success: true, source: 'mongodb', tagValues });
    }

    // Fallback
    const tagValues = {};
    ids.forEach((id) => { tagValues[id] = inMemoryTagStore.get(id) ?? ''; });
    return res.json({ success: true, source: 'in-memory', tagValues });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
