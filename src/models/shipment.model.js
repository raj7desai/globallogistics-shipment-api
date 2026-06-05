'use strict';

const { v4: uuidv4 } = require('uuid');
const { SHIPMENT_STATUS } = require('./constants');

/**
 * Creates a new Shipment domain object.
 *
 * We use plain objects (not classes) deliberately: they are easy to
 * serialise, test, and pass across layer boundaries without coupling
 * consumers to a class hierarchy.
 *
 * @param {object} params
 * @returns {object} shipment
 */
function createShipment({
  trackingNumber,
  sender,
  recipient,
  originAddress,
  destinationAddress,
  serviceType,
  weightKg,
  declaredValue,
  currencyCode = 'USD',
  carrierCode,
  estimatedDeliveryAt,
  items = [],
}) {
  const now = new Date().toISOString();

  return {
    id: uuidv4(),
    trackingNumber,
    status: SHIPMENT_STATUS.PENDING,
    sender,
    recipient,
    originAddress,
    destinationAddress,
    serviceType,
    weightKg,
    declaredValue,
    currencyCode,
    carrierCode: carrierCode || null,
    carrierTrackingRef: null,
    estimatedDeliveryAt: estimatedDeliveryAt || null,
    actualDeliveryAt: null,
    items,
    events: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Creates a shipment event to append to a shipment's event log.
 *
 * @param {object} params
 * @returns {object} event
 */
function createShipmentEvent({ shipmentId, eventType, statusCode, description, location, source = 'SYSTEM' }) {
  const now = new Date().toISOString();
  return {
    id: uuidv4(),
    shipmentId,
    eventType,
    statusCode,
    description,
    location: location || null,
    locationSnapshot: location ? `${location.city}, ${location.countryCode}` : null,
    source,
    occurredAt: now,
    recordedAt: now,
  };
}

module.exports = { createShipment, createShipmentEvent };
