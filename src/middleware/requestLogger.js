'use strict';

const logger = require('../utils/logger');

/**
 * Logs each incoming request and its response status/duration.
 * Skips health-check endpoint to avoid log noise.
 */
function requestLogger(req, res, next) {
  if (req.path === '/health') return next();

  const start = Date.now();

  res.on('finish', () => {
    logger.info('HTTP request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
    });
  });

  next();
}

module.exports = requestLogger;
