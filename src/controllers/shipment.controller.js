'use strict';

const { validationResult } = require('express-validator');
const ShipmentService = require('../services/shipment.service');
const { ValidationError } = require('../utils/errors');

/**
 * Extracts express-validator errors and throws a ValidationError
 * if any exist, keeping all validation reporting in one place.
 */
function assertValid(req) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array().map(({ path, msg }) => ({ field: path, message: msg }));
    throw new ValidationError('Validation failed', errors);
  }
}

const ShipmentController = {
  /**
   * POST /api/v1/shipments
   * Create a new shipment.
   */
  async createShipment(req, res, next) {
    try {
      assertValid(req);
      const shipment = await ShipmentService.createShipment(req.body);
      res.status(201).json({ success: true, data: shipment });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/shipments
   * List shipments with optional pagination and status filter.
   */
  async listShipments(req, res, next) {
    try {
      assertValid(req);
      const result = await ShipmentService.listShipments(req.query);
      res.json({
        success: true,
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: Math.ceil(result.total / result.limit),
        },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/shipments/:id
   * Retrieve a single shipment by UUID or tracking number.
   */
  async getShipment(req, res, next) {
    try {
      const shipment = await ShipmentService.getShipment(req.params.id);
      res.json({ success: true, data: shipment });
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/v1/shipments/:id/status
   * Transition a shipment's status through the state machine.
   */
  async updateStatus(req, res, next) {
    try {
      assertValid(req);
      const shipment = await ShipmentService.updateStatus(
        req.params.id,
        req.body.status,
        {
          notes: req.body.notes,
          location: req.body.location,
        }
      );
      res.json({ success: true, data: shipment });
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/v1/shipments/:id
   * Update non-status fields (carrier ref, estimated delivery).
   */
  async updateShipment(req, res, next) {
    try {
      assertValid(req);
      const shipment = await ShipmentService.updateShipment(req.params.id, req.body);
      res.json({ success: true, data: shipment });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = ShipmentController;
