'use strict';

const { Router } = require('express');
const ShipmentController = require('../controllers/shipment.controller');
const {
  createShipmentValidator,
  updateStatusValidator,
  updateShipmentValidator,
  listShipmentsValidator,
} = require('../validators/shipment.validator');

const router = Router();

/**
 * Shipment resource routes.
 *
 * POST   /api/v1/shipments           — create shipment
 * GET    /api/v1/shipments           — list shipments (paginated)
 * GET    /api/v1/shipments/:id       — get shipment by id or tracking number
 * PATCH  /api/v1/shipments/:id       — update editable fields
 * PATCH  /api/v1/shipments/:id/status — transition shipment status
 */

router.post('/', createShipmentValidator, ShipmentController.createShipment);
router.get('/', listShipmentsValidator, ShipmentController.listShipments);
router.get('/:id', ShipmentController.getShipment);
router.patch('/:id/status', updateStatusValidator, ShipmentController.updateStatus);
router.patch('/:id', updateShipmentValidator, ShipmentController.updateShipment);

module.exports = router;
