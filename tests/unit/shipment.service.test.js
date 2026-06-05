'use strict';

const ShipmentService = require('../../src/services/shipment.service');
const repository = require('../../src/repositories/shipment.repository');
const { SHIPMENT_STATUS } = require('../../src/models/constants');
const {
  NotFoundError,
  InvalidTransitionError,
} = require('../../src/utils/errors');

// ─── Test fixtures ────────────────────────────────────────────────────────────

const validShipmentData = {
  sender: { name: 'Alice Corp', email: 'alice@example.com', phone: '+14155552671' },
  recipient: { name: 'Bob Ltd', email: 'bob@example.com' },
  originAddress: { line1: '100 Market St', city: 'San Francisco', postalCode: '94105', countryCode: 'US' },
  destinationAddress: { line1: '200 Pine Ave', city: 'Los Angeles', postalCode: '90001', countryCode: 'US' },
  serviceType: 'EXPRESS',
  weightKg: 2.5,
  declaredValue: 150,
  currencyCode: 'USD',
};

// ─── Test setup ──────────────────────────────────────────────────────────────

beforeEach(() => {
  repository.clear();
});

// ─── createShipment ───────────────────────────────────────────────────────────

describe('ShipmentService.createShipment', () => {
  it('creates a shipment with PENDING status', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);

    expect(shipment.status).toBe(SHIPMENT_STATUS.PENDING);
    expect(shipment.id).toBeDefined();
    expect(shipment.trackingNumber).toMatch(/^GL-\d{8}-[A-Z0-9]+$/);
  });

  it('stores an initial CREATED event', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);

    expect(shipment.events).toHaveLength(1);
    expect(shipment.events[0].eventType).toBe('CREATED');
    expect(shipment.events[0].statusCode).toBe(SHIPMENT_STATUS.PENDING);
  });

  it('sets createdAt and updatedAt timestamps', async () => {
    const before = new Date().toISOString();
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const after = new Date().toISOString();

    expect(shipment.createdAt >= before).toBe(true);
    expect(shipment.createdAt <= after).toBe(true);
    expect(shipment.updatedAt).toBe(shipment.createdAt);
  });

  it('stores sender and recipient correctly', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);

    expect(shipment.sender.name).toBe('Alice Corp');
    expect(shipment.recipient.email).toBe('bob@example.com');
  });

  it('defaults currencyCode to USD if not provided', async () => {
    const { currencyCode, ...dataWithoutCurrency } = validShipmentData;
    const shipment = await ShipmentService.createShipment(dataWithoutCurrency);

    expect(shipment.currencyCode).toBe('USD');
  });
});

// ─── getShipment ──────────────────────────────────────────────────────────────

describe('ShipmentService.getShipment', () => {
  it('retrieves a shipment by UUID', async () => {
    const created = await ShipmentService.createShipment(validShipmentData);
    const found = await ShipmentService.getShipment(created.id);

    expect(found.id).toBe(created.id);
  });

  it('retrieves a shipment by tracking number', async () => {
    const created = await ShipmentService.createShipment(validShipmentData);
    const found = await ShipmentService.getShipment(created.trackingNumber);

    expect(found.id).toBe(created.id);
  });

  it('throws NotFoundError for unknown id', async () => {
    await expect(
      ShipmentService.getShipment('00000000-0000-4000-8000-000000000000')
    ).rejects.toThrow(NotFoundError);
  });

  it('throws NotFoundError for unknown tracking number', async () => {
    await expect(
      ShipmentService.getShipment('GL-UNKNOWN')
    ).rejects.toThrow(NotFoundError);
  });
});

// ─── listShipments ────────────────────────────────────────────────────────────

describe('ShipmentService.listShipments', () => {
  beforeEach(async () => {
    await ShipmentService.createShipment(validShipmentData);
    await ShipmentService.createShipment(validShipmentData);
    await ShipmentService.createShipment(validShipmentData);
  });

  it('returns all shipments by default', async () => {
    const result = await ShipmentService.listShipments({});

    expect(result.data).toHaveLength(3);
    expect(result.total).toBe(3);
  });

  it('paginates correctly', async () => {
    const result = await ShipmentService.listShipments({ page: 1, limit: 2 });

    expect(result.data).toHaveLength(2);
    expect(result.total).toBe(3);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(2);
  });

  it('returns second page', async () => {
    const result = await ShipmentService.listShipments({ page: 2, limit: 2 });

    expect(result.data).toHaveLength(1);
  });

  it('filters by status', async () => {
    const all = await ShipmentService.listShipments({});
    // Advance one to PICKED_UP
    await ShipmentService.updateStatus(all.data[0].id, SHIPMENT_STATUS.PICKED_UP);

    const pending = await ShipmentService.listShipments({ status: SHIPMENT_STATUS.PENDING });
    const pickedUp = await ShipmentService.listShipments({ status: SHIPMENT_STATUS.PICKED_UP });

    expect(pending.data).toHaveLength(2);
    expect(pickedUp.data).toHaveLength(1);
  });
});

// ─── updateStatus ─────────────────────────────────────────────────────────────

describe('ShipmentService.updateStatus', () => {
  it('transitions PENDING → PICKED_UP', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const updated = await ShipmentService.updateStatus(shipment.id, SHIPMENT_STATUS.PICKED_UP);

    expect(updated.status).toBe(SHIPMENT_STATUS.PICKED_UP);
  });

  it('appends a STATUS_CHANGED event', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const updated = await ShipmentService.updateStatus(shipment.id, SHIPMENT_STATUS.PICKED_UP);

    const lastEvent = updated.events[updated.events.length - 1];
    expect(lastEvent.eventType).toBe('STATUS_CHANGED');
    expect(lastEvent.statusCode).toBe(SHIPMENT_STATUS.PICKED_UP);
  });

  it('sets actualDeliveryAt when status becomes DELIVERED', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const id = shipment.id;
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.PICKED_UP);
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.IN_TRANSIT);
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.OUT_FOR_DELIVERY);
    const delivered = await ShipmentService.updateStatus(id, SHIPMENT_STATUS.DELIVERED);

    expect(delivered.actualDeliveryAt).toBeDefined();
  });

  it('throws InvalidTransitionError for illegal transition', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);

    await expect(
      ShipmentService.updateStatus(shipment.id, SHIPMENT_STATUS.DELIVERED)
    ).rejects.toThrow(InvalidTransitionError);
  });

  it('throws NotFoundError when shipment does not exist', async () => {
    await expect(
      ShipmentService.updateStatus('00000000-0000-4000-8000-000000000001', SHIPMENT_STATUS.PICKED_UP)
    ).rejects.toThrow(NotFoundError);
  });

  it('allows CANCELLED from most states', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const updated = await ShipmentService.updateStatus(shipment.id, SHIPMENT_STATUS.CANCELLED);

    expect(updated.status).toBe(SHIPMENT_STATUS.CANCELLED);
  });

  it('does not allow any transition from a terminal DELIVERED state', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const id = shipment.id;
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.PICKED_UP);
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.IN_TRANSIT);
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.OUT_FOR_DELIVERY);
    await ShipmentService.updateStatus(id, SHIPMENT_STATUS.DELIVERED);

    await expect(
      ShipmentService.updateStatus(id, SHIPMENT_STATUS.IN_TRANSIT)
    ).rejects.toThrow(InvalidTransitionError);
  });
});

// ─── updateShipment ───────────────────────────────────────────────────────────

describe('ShipmentService.updateShipment', () => {
  it('updates carrierTrackingRef', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const updated = await ShipmentService.updateShipment(shipment.id, {
      carrierTrackingRef: 'FEDEX-123456',
    });

    expect(updated.carrierTrackingRef).toBe('FEDEX-123456');
  });

  it('does not change status when updating carrier fields', async () => {
    const shipment = await ShipmentService.createShipment(validShipmentData);
    const updated = await ShipmentService.updateShipment(shipment.id, {
      carrierTrackingRef: 'FEDEX-123456',
    });

    expect(updated.status).toBe(SHIPMENT_STATUS.PENDING);
  });

  it('throws NotFoundError when shipment does not exist', async () => {
    await expect(
      ShipmentService.updateShipment('00000000-0000-4000-8000-000000000002', {
        carrierCode: 'FEDEX',
      })
    ).rejects.toThrow(NotFoundError);
  });
});
