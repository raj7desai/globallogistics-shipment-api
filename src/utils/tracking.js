'use strict';

/**
 * Generates a human-readable tracking number.
 *
 * Format: GL-YYYYMMDD-XXXXXXXX
 * Example: GL-20240612-A3F9B2C1
 *
 * The date component aids support teams with quick triage; the random
 * suffix keeps it unpredictable enough to prevent enumeration.
 */
function generateTrackingNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = Math.random().toString(36).substring(2, 10).toUpperCase();
  return `GL-${datePart}-${randomPart}`;
}

module.exports = { generateTrackingNumber };
