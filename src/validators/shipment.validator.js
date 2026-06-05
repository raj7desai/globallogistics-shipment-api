'use strict';

const { body, query, param } = require('express-validator');
const { SHIPMENT_STATUS, SERVICE_TYPE, WEIGHT_UNIT } = require('../models/constants');

// ─── Reusable field groups ───────────────────────────────────────────────────

const addressFields = (prefix) => [
  body(`${prefix}.line1`).trim().notEmpty().withMessage(`${prefix}.line1 is required`),
  body(`${prefix}.city`).trim().notEmpty().withMessage(`${prefix}.city is required`),
  body(`${prefix}.postalCode`).trim().notEmpty().withMessage(`${prefix}.postalCode is required`),
  body(`${prefix}.countryCode`)
    .trim()
    .isLength({ min: 2, max: 2 })
    .isAlpha()
    .toUpperCase()
    .withMessage(`${prefix}.countryCode must be a 2-letter ISO country code`),
];

const partyFields = (prefix) => [
  body(`${prefix}.name`).trim().notEmpty().withMessage(`${prefix}.name is required`),
  body(`${prefix}.email`).isEmail().normalizeEmail().withMessage(`${prefix}.email must be a valid email`),
  body(`${prefix}.phone`).optional().trim().isMobilePhone('any').withMessage(`${prefix}.phone must be a valid phone number`),
];

// ─── Validators ─────────────────────────────────────────────────────────────

const createShipmentValidator = [
  ...partyFields('sender'),
  ...partyFields('recipient'),
  ...addressFields('originAddress'),
  ...addressFields('destinationAddress'),

  body('serviceType')
    .isIn(Object.values(SERVICE_TYPE))
    .withMessage(`serviceType must be one of: ${Object.values(SERVICE_TYPE).join(', ')}`),

  body('weightKg')
    .isFloat({ min: 0.01 })
    .withMessage('weightKg must be a positive number'),

  body('declaredValue')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('declaredValue must be a non-negative number'),

  body('currencyCode')
    .optional()
    .isLength({ min: 3, max: 3 })
    .isAlpha()
    .toUpperCase()
    .withMessage('currencyCode must be a 3-letter ISO currency code'),

  body('estimatedDeliveryAt')
    .optional()
    .isISO8601()
    .withMessage('estimatedDeliveryAt must be a valid ISO 8601 date'),

  body('items')
    .optional()
    .isArray()
    .withMessage('items must be an array'),

  body('items.*.description')
    .if(body('items').exists())
    .trim()
    .notEmpty()
    .withMessage('Each item must have a description'),

  body('items.*.quantity')
    .if(body('items').exists())
    .isInt({ min: 1 })
    .withMessage('Each item must have a quantity ≥ 1'),
];

const updateStatusValidator = [
  param('id').isUUID(4).withMessage('Shipment id must be a valid UUID'),

  body('status')
    .isIn(Object.values(SHIPMENT_STATUS))
    .withMessage(`status must be one of: ${Object.values(SHIPMENT_STATUS).join(', ')}`),

  body('notes')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage('notes must be a string with max 500 characters'),

  body('location').optional().isObject().withMessage('location must be an object'),
  body('location.city').if(body('location').exists()).trim().notEmpty().withMessage('location.city is required when location is provided'),
  body('location.countryCode')
    .if(body('location').exists())
    .trim()
    .isLength({ min: 2, max: 2 })
    .isAlpha()
    .toUpperCase()
    .withMessage('location.countryCode must be a 2-letter ISO code'),
];

const updateShipmentValidator = [
  param('id').isUUID(4).withMessage('Shipment id must be a valid UUID'),

  body('carrierTrackingRef')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('carrierTrackingRef must be a string with max 100 characters'),

  body('carrierCode')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 20 })
    .withMessage('carrierCode must be a string with max 20 characters'),

  body('estimatedDeliveryAt')
    .optional()
    .isISO8601()
    .withMessage('estimatedDeliveryAt must be a valid ISO 8601 date'),
];

const listShipmentsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be an integer ≥ 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
  query('status')
    .optional()
    .isIn(Object.values(SHIPMENT_STATUS))
    .withMessage(`status must be one of: ${Object.values(SHIPMENT_STATUS).join(', ')}`),
];

module.exports = {
  createShipmentValidator,
  updateStatusValidator,
  updateShipmentValidator,
  listShipmentsValidator,
};
