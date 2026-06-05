'use strict';

/**
 * Base application error. Carries an HTTP status code so the error
 * handler can respond correctly without switch-casing on error type.
 */
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    Error.captureStackTrace(this, this.constructor);
  }
}

class NotFoundError extends AppError {
  constructor(resource, identifier) {
    super(`${resource} not found: ${identifier}`, 404);
    this.resource = resource;
    this.identifier = identifier;
  }
}

class ValidationError extends AppError {
  constructor(message, errors = []) {
    super(message, 422);
    this.errors = errors;
  }
}

class ConflictError extends AppError {
  constructor(message) {
    super(message, 409);
  }
}

class InvalidTransitionError extends AppError {
  constructor(currentStatus, targetStatus) {
    super(
      `Cannot transition shipment from '${currentStatus}' to '${targetStatus}'`,
      422
    );
    this.currentStatus = currentStatus;
    this.targetStatus = targetStatus;
  }
}

module.exports = {
  AppError,
  NotFoundError,
  ValidationError,
  ConflictError,
  InvalidTransitionError,
};
