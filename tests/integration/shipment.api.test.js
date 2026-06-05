'use strict';

const request = require('supertest');
const createApp = require('../../src/app');
const repository = require('../../src/repositories/shipment.repository');
const { SHIPMENT_STATUS } = require('../../src/models/constants');

const app = createApp();

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const validPayload = {
  sender: { name: 'GlobalSeller Inc', email: 'seller@example.com', phone: '+14155550101' },
  recipient: { name: 'Happy Buyer', email: 'buyer@example.com' },
  originAddress: {
    line1: '1 Logistics Drive',
    city: 'Memphis',
    postalCode: '38118',
    countryCode: 'US',
  },
  destinationAddress: {
    line1: '42 Customer Lane',
    city: 'Austin',
    postalCode: '78701',
    countryCode: 'US',
  },
  serviceType: 'STANDARD',
  weightKg: 3.2,
  declaredValue: 200,
  currencyCode: 'USD',
};

beforeEach(() => {
  repository.clear();
});

// ─── Health check ─────────────────────────────────────────────────────────────

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

// ─── POST /api/v1/shipments ───────────────────────────────────────────────────

describe('POST /api/v1/shipments', () => {
  it('201 — creates a shipment with valid payload', async () => {
    const res = await request(app).post('/api/v1/shipments').send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe(SHIPMENT_STATUS.PENDING);
    expect(res.body.data.trackingNumber).toMatch(/^GL-/);
    expect(res.body.data.id).toBeDefined();
  });

  it('422 — missing required sender email', async () => {
    const { sender, ...rest } = validPayload;
    const payload = { ...rest, sender: { name: 'NoEmail Sender' } };

    const res = await request(app).post('/api/v1/shipments').send(payload);

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ValidationError');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'sender.email' }),
      ])
    );
  });

  it('422 — invalid serviceType', async () => {
    const res = await request(app)
      .post('/api/v1/shipments')
      .send({ ...validPayload, serviceType: 'ROCKET' });

    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'serviceType' })])
    );
  });

  it('422 — weightKg must be positive', async () => {
    const res = await request(app)
      .post('/api/v1/shipments')
      .send({ ...validPayload, weightKg: -1 });

    expect(res.status).toBe(422);
  });

  it('422 — missing destinationAddress fields', async () => {
    const payload = { ...validPayload, destinationAddress: { line1: '42 Customer Lane' } };
    const res = await request(app).post('/api/v1/shipments').send(payload);

    expect(res.status).toBe(422);
  });

  it('422 — invalid countryCode (not 2 letters)', async () => {
    const payload = {
      ...validPayload,
      destinationAddress: { ...validPayload.destinationAddress, countryCode: 'USA' },
    };
    const res = await request(app).post('/api/v1/shipments').send(payload);

    expect(res.status).toBe(422);
  });

  it('422 — empty request body', async () => {
    const res = await request(app).post('/api/v1/shipments').send({});
    expect(res.status).toBe(422);
  });
});

// ─── GET /api/v1/shipments ────────────────────────────────────────────────────

describe('GET /api/v1/shipments', () => {
  beforeEach(async () => {
    await request(app).post('/api/v1/shipments').send(validPayload);
    await request(app).post('/api/v1/shipments').send(validPayload);
  });

  it('200 — returns list with pagination metadata', async () => {
    const res = await request(app).get('/api/v1/shipments');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination.total).toBe(2);
  });

  it('200 — respects limit query param', async () => {
    const res = await request(app).get('/api/v1/shipments?limit=1');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.totalPages).toBe(2);
  });

  it('200 — filters by status', async () => {
    const res = await request(app).get(`/api/v1/shipments?status=${SHIPMENT_STATUS.PENDING}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.every((s) => s.status === SHIPMENT_STATUS.PENDING)).toBe(true);
  });

  it('422 — invalid status filter', async () => {
    const res = await request(app).get('/api/v1/shipments?status=FLYING');
    expect(res.status).toBe(422);
  });
});

// ─── GET /api/v1/shipments/:id ────────────────────────────────────────────────

describe('GET /api/v1/shipments/:id', () => {
  it('200 — retrieves by UUID', async () => {
    const created = await request(app).post('/api/v1/shipments').send(validPayload);
    const id = created.body.data.id;

    const res = await request(app).get(`/api/v1/shipments/${id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
  });

  it('200 — retrieves by tracking number', async () => {
    const created = await request(app).post('/api/v1/shipments').send(validPayload);
    const trackingNumber = created.body.data.trackingNumber;

    const res = await request(app).get(`/api/v1/shipments/${trackingNumber}`);

    expect(res.status).toBe(200);
    expect(res.body.data.trackingNumber).toBe(trackingNumber);
  });

  it('404 — unknown id', async () => {
    const res = await request(app).get('/api/v1/shipments/00000000-0000-4000-8000-000000000000');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NotFoundError');
  });
});

// ─── PATCH /api/v1/shipments/:id/status ──────────────────────────────────────

describe('PATCH /api/v1/shipments/:id/status', () => {
  let shipmentId;

  beforeEach(async () => {
    const res = await request(app).post('/api/v1/shipments').send(validPayload);
    shipmentId = res.body.data.id;
  });

  it('200 — valid PENDING → PICKED_UP transition', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}/status`)
      .send({ status: SHIPMENT_STATUS.PICKED_UP });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(SHIPMENT_STATUS.PICKED_UP);
  });

  it('200 — status update appends event to log', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}/status`)
      .send({ status: SHIPMENT_STATUS.PICKED_UP, notes: 'Picked up from warehouse A' });

    expect(res.body.data.events).toHaveLength(2);
    const lastEvent = res.body.data.events[1];
    expect(lastEvent.statusCode).toBe(SHIPMENT_STATUS.PICKED_UP);
    expect(lastEvent.description).toBe('Picked up from warehouse A');
  });

  it('200 — status update with location', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}/status`)
      .send({
        status: SHIPMENT_STATUS.PICKED_UP,
        location: { city: 'Memphis', countryCode: 'US' },
      });

    expect(res.status).toBe(200);
    const lastEvent = res.body.data.events[1];
    expect(lastEvent.locationSnapshot).toBe('Memphis, US');
  });

  it('422 — invalid transition PENDING → DELIVERED', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}/status`)
      .send({ status: SHIPMENT_STATUS.DELIVERED });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('InvalidTransitionError');
  });

  it('422 — missing status field', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}/status`)
      .send({});

    expect(res.status).toBe(422);
  });

  it('422 — unknown status value', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}/status`)
      .send({ status: 'ON_MARS' });

    expect(res.status).toBe(422);
  });

  it('422 — invalid UUID in path param', async () => {
    const res = await request(app)
      .patch('/api/v1/shipments/not-a-uuid/status')
      .send({ status: SHIPMENT_STATUS.PICKED_UP });

    expect(res.status).toBe(422);
  });

  it('404 — shipment not found', async () => {
    const res = await request(app)
      .patch('/api/v1/shipments/00000000-0000-4000-8000-000000000009/status')
      .send({ status: SHIPMENT_STATUS.PICKED_UP });

    expect(res.status).toBe(404);
  });

  it('200 — full happy path: PENDING → DELIVERED', async () => {
    const steps = [
      SHIPMENT_STATUS.PICKED_UP,
      SHIPMENT_STATUS.IN_TRANSIT,
      SHIPMENT_STATUS.OUT_FOR_DELIVERY,
      SHIPMENT_STATUS.DELIVERED,
    ];

    let lastRes;
    for (const status of steps) {
      lastRes = await request(app)
        .patch(`/api/v1/shipments/${shipmentId}/status`)
        .send({ status });
      expect(lastRes.status).toBe(200);
    }

    expect(lastRes.body.data.status).toBe(SHIPMENT_STATUS.DELIVERED);
    expect(lastRes.body.data.actualDeliveryAt).toBeDefined();
    expect(lastRes.body.data.events).toHaveLength(5); // CREATED + 4 transitions
  });
});

// ─── PATCH /api/v1/shipments/:id ─────────────────────────────────────────────

describe('PATCH /api/v1/shipments/:id', () => {
  let shipmentId;

  beforeEach(async () => {
    const res = await request(app).post('/api/v1/shipments').send(validPayload);
    shipmentId = res.body.data.id;
  });

  it('200 — updates carrierTrackingRef', async () => {
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}`)
      .send({ carrierTrackingRef: 'UPS-789XYZ' });

    expect(res.status).toBe(200);
    expect(res.body.data.carrierTrackingRef).toBe('UPS-789XYZ');
  });

  it('200 — updates estimatedDeliveryAt', async () => {
    const eta = '2025-12-31T18:00:00.000Z';
    const res = await request(app)
      .patch(`/api/v1/shipments/${shipmentId}`)
      .send({ estimatedDeliveryAt: eta });

    expect(res.status).toBe(200);
    expect(res.body.data.estimatedDeliveryAt).toBe(eta);
  });

  it('422 — invalid UUID', async () => {
    const res = await request(app)
      .patch('/api/v1/shipments/bad-id')
      .send({ carrierCode: 'FEDEX' });

    expect(res.status).toBe(422);
  });

  it('404 — shipment not found', async () => {
    const res = await request(app)
      .patch('/api/v1/shipments/00000000-0000-4000-8000-000000000099')
      .send({ carrierCode: 'FEDEX' });

    expect(res.status).toBe(404);
  });
});

// ─── 404 for unknown routes ───────────────────────────────────────────────────

describe('Unknown routes', () => {
  it('404 — unknown GET route', async () => {
    const res = await request(app).get('/api/v1/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RouteNotFound');
  });
});
