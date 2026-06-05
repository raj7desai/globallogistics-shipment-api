'use strict';

const repository = require('../repositories/shipment.repository');
const { createShipment, createShipmentEvent } = require('../models/shipment.model');
const { VALID_STATUS_TRANSITIONS } = require('../models/constants');
const { generateTrackingNumber } = require('../utils/tracking');
const {
  NotFoundError,
  ConflictError,
  InvalidTransitionError,
} = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * ShipmentService encapsulates all business rules for shipment lifecycle.
 * Controllers delegate to this layer; it never touches HTTP concerns.
 */
const ShipmentService = {
  /**
   * Create a new shipment.
   * Generates a tracking number and sets initial PENDING status.
   *
   * @param {object} data — validated request body
   * @returns {Promise<object>} created shipment
   */
  async createShipment(data) {
    const trackingNumber = generateTrackingNumber();

    const shipment = createShipment({ ...data, trackingNumber });

    const initialEvent = createShipmentEvent({
      shipmentId: shipment.id,
      eventType: 'CREATED',
      statusCode: shipment.status,
      description: 'Shipment created and awaiting pickup',
    });
    shipment.events = [initialEvent];

    const saved = await repository.save(shipment);
    logger.info('Shipment created', { shipmentId: saved.id, trackingNumber });
    return saved;
  },

  /**
   * Retrieve a single shipment by internal ID or tracking number.
   * @param {string} identifier — UUID or tracking number string
   * @returns {Promise<object>}
   */
  async getShipment(identifier) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

    const shipment = isUuid
      ? await repository.findById(identifier)
      : await repository.findByTrackingNumber(identifier);

    if (!shipment) {
      throw new NotFoundError('Shipment', identifier);
    }
    return shipment;
  },

  /**
   * Return a paginated list of shipments with optional status filter.
   * @param {object} query
   * @returns {Promise<object>}
   */
  async listShipments(query) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const { status } = query;

    return repository.findAll({ page, limit, status });
  },

  /**
   * Update the status of a shipment, enforcing valid state-machine transitions.
   * Appends a status-change event to the shipment's event log.
   *
   * @param {string} id — shipment UUID
   * @param {string} newStatus
   * @param {object} [meta] — optional location and notes
   * @returns {Promise<object>} updated shipment
   */
  async updateStatus(id, newStatus, meta = {}) {
    const shipment = await repository.findById(id);
    if (!shipment) {
      throw new NotFoundError('Shipment', id);
    }

    const allowed = VALID_STATUS_TRANSITIONS[shipment.status];
    if (!allowed.includes(newStatus)) {
      throw new InvalidTransitionError(shipment.status, newStatus);
    }

    const event = createShipmentEvent({
      shipmentId: shipment.id,
      eventType: 'STATUS_CHANGED',
      statusCode: newStatus,
      description: meta.notes || `Status updated to ${newStatus}`,
      location: meta.location,
      source: meta.source || 'API',
    });

    const changes = {
      status: newStatus,
      events: [...shipment.events, event],
      ...(newStatus === 'DELIVERED' && { actualDeliveryAt: new Date().toISOString() }),
    };

    const updated = await repository.update(id, changes);
    logger.info('Shipment status updated', {
      shipmentId: id,
      from: shipment.status,
      to: newStatus,
    });
    return updated;
  },

  /**
   * Update editable fields on a shipment (carrier ref, estimated delivery).
   * Status changes must go through updateStatus — never directly here.
   *
   * @param {string} id
   * @param {object} data
   * @returns {Promise<object>}
   */
  async updateShipment(id, data) {
    const shipment = await repository.findById(id);
    if (!shipment) {
      throw new NotFoundError('Shipment', id);
    }

    const UPDATABLE_FIELDS = ['carrierTrackingRef', 'estimatedDeliveryAt', 'carrierCode'];
    const changes = {};
    for (const field of UPDATABLE_FIELDS) {
      if (data[field] !== undefined) {
        changes[field] = data[field];
      }
    }

    if (Object.keys(changes).length === 0) {
      // Nothing actionable — return current state without a DB write
      return shipment;
    }

    return repository.update(id, changes);
  },
};

module.exports = ShipmentService;
