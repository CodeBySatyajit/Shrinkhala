import { useCallback } from 'react';

/**
 * useTagApi — thin wrapper around the /api/tags REST endpoints.
 *
 * All functions return a Promise that resolves to { success, value/tagValues }.
 * They never throw — errors are caught and returned as { success: false, error }.
 */

const getBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  const host = window.location.hostname || 'localhost';
  return `http://${host}:5000`;
};

export const useTagApi = () => {
  /**
   * Fetch the stored value for one tag.
   * Returns '' if the tag has never been assigned a value.
   */
  const getTagValue = useCallback(async (tagId) => {
    try {
      const res = await fetch(`${getBaseUrl()}/api/tags/${encodeURIComponent(tagId)}`);
      const json = await res.json();
      return { success: json.success, value: json.value ?? '' };
    } catch (err) {
      console.error('[TagApi] getTagValue error:', err);
      return { success: false, value: '' };
    }
  }, []);

  /**
   * Fetch values for many tags at once.
   * Returns a plain object { tagId: value, ... }.
   */
  const batchGetTagValues = useCallback(async (tagIds) => {
    if (!tagIds || tagIds.length === 0) return { success: true, tagValues: {} };
    try {
      const ids = tagIds.join(',');
      const res = await fetch(
        `${getBaseUrl()}/api/tags/batch/lookup?ids=${encodeURIComponent(ids)}`
      );
      const json = await res.json();
      return { success: json.success, tagValues: json.tagValues ?? {} };
    } catch (err) {
      console.error('[TagApi] batchGetTagValues error:', err);
      return { success: false, tagValues: {} };
    }
  }, []);

  /**
   * Save (upsert) a value for a tag.
   * Old value is replaced. This is the "edit" operation.
   */
  const setTagValue = useCallback(async (tagId, value) => {
    try {
      const res = await fetch(`${getBaseUrl()}/api/tags/${encodeURIComponent(tagId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value })
      });
      const json = await res.json();
      return { success: json.success, value: json.value ?? value };
    } catch (err) {
      console.error('[TagApi] setTagValue error:', err);
      return { success: false };
    }
  }, []);

  return { getTagValue, batchGetTagValues, setTagValue };
};
