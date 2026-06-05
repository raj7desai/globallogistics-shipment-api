'use strict';

const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

/**
 * Global error handler. Must be registered last in Express middleware chain.
 *
 * Operational errors (AppError subclasses) produce clean JSON responses.
 * Unexpected errors are logged fully and return a generic 500.
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof AppError) {
    // Operational — expected, safe to send details
    const body = {
      success: false,
      error: {
        code: err.name,
        message: err.message,
      },
    };

    if (err.errors && err.errors.length > 0) {
      body.error.details = err.errors;
    }

    return res.status(err.statusCode).json(body);
  }

  // Unexpected — log the full stack, hide internals from client
  logger.error('Unhandled error', { err: err.message, stack: err.stack, path: req.path });

  return res.status(500).json({
    success: false,
    error: {
      code: 'InternalServerError',
      message: 'An unexpected error occurred. Please try again later.',
    },
  });
}

/**
 * 404 handler — must be registered after all routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'RouteNotFound',
      message: `Route ${req.method} ${req.path} not found`,
    },
  });
}

module.exports = { errorHandler, notFoundHandler };
