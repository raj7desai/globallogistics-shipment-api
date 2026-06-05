# GlobalLogistics Shipment API

A robust, RESTful API for managing shipment lifecycle at GlobalLogistics Inc. — from creation through delivery. Built as the data and services backbone for the next-generation tracking platform.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Getting Started](#getting-started)
- [API Reference](#api-reference)
- [Data Model](#data-model)
- [State Machine](#state-machine)
- [Error Handling](#error-handling)
- [Testing](#testing)
- [Design Decisions](#design-decisions)

---

## Architecture Overview

```
src/
├── config/          # Environment config (port, log level, rate limits)
├── controllers/     # HTTP adapters — parse req, call service, format res
├── services/        # Business logic — state machine, validation rules
├── repositories/    # Data access — in-memory (swap for Postgres/MongoDB)
├── models/          # Domain objects + constants (statuses, transitions)
├── middleware/      # Error handler, request logger
├── validators/      # express-validator rule chains, one per endpoint
├── routes/          # Route definitions — thin, just wiring
└── utils/           # Logger, custom errors, tracking number generator

tests/
├── unit/            # Service + model logic in isolation
└── integration/     # Full HTTP layer via supertest (no mocks)
```

**Key principle:** each layer has one job. Controllers never contain business logic. The service layer never touches `req` or `res`. The repository interface is identical to what a database-backed implementation would expose — swapping storage requires zero upstream changes.

---

## Getting Started

### Prerequisites

- Node.js 18+
- npm 9+

### Installation

```bash
git clone https://github.com/<your-username>/globallogistics-shipment-api.git
cd globallogistics-shipment-api
npm install
cp .env.example .env
```

### Running the server

```bash
# Development (auto-restart on file change)
npm run dev

# Production
npm start
```

The API starts on `http://localhost:3000` by default. Override with `PORT=8080 npm start`.

### Verify it's running

```bash
curl http://localhost:3000/health
# → {"status":"ok","timestamp":"2024-06-12T10:00:00.000Z"}
```

---

## API Reference

Base URL: `http://localhost:3000/api/v1`

All responses follow a consistent envelope:

```json
{ "success": true, "data": { ... } }
{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }
```

---

### Create a shipment

```
POST /api/v1/shipments
```

**Request body**

```json
{
  "sender": {
    "name": "Alice Corp",
    "email": "alice@example.com",
    "phone": "+14155552671"
  },
  "recipient": {
    "name": "Bob Ltd",
    "email": "bob@example.com"
  },
  "originAddress": {
    "line1": "100 Market St",
    "city": "San Francisco",
    "postalCode": "94105",
    "countryCode": "US"
  },
  "destinationAddress": {
    "line1": "200 Pine Ave",
    "city": "Los Angeles",
    "postalCode": "90001",
    "countryCode": "US"
  },
  "serviceType": "EXPRESS",
  "weightKg": 2.5,
  "declaredValue": 150,
  "currencyCode": "USD",
  "estimatedDeliveryAt": "2024-06-15T18:00:00.000Z",
  "items": [
    { "description": "Laptop", "quantity": 1, "unitValue": 150 }
  ]
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `sender.name` | string | ✓ | |
| `sender.email` | string | ✓ | Must be valid email |
| `sender.phone` | string | | Valid phone format |
| `recipient.name` | string | ✓ | |
| `recipient.email` | string | ✓ | |
| `originAddress.line1` | string | ✓ | |
| `originAddress.city` | string | ✓ | |
| `originAddress.postalCode` | string | ✓ | |
| `originAddress.countryCode` | string | ✓ | 2-letter ISO |
| `destinationAddress.*` | — | ✓ | Same as origin |
| `serviceType` | enum | ✓ | `STANDARD` `EXPRESS` `OVERNIGHT` `ECONOMY` |
| `weightKg` | number | ✓ | Must be > 0 |
| `declaredValue` | number | | Must be ≥ 0 |
| `currencyCode` | string | | 3-letter ISO, defaults to `USD` |

**Response** `201 Created`

```json
{
  "success": true,
  "data": {
    "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "trackingNumber": "GL-20240612-A3F9B2C1",
    "status": "PENDING",
    "events": [{ "eventType": "CREATED", ... }],
    ...
  }
}
```

---

### List shipments

```
GET /api/v1/shipments
```

**Query parameters**

| Param | Default | Notes |
|-------|---------|-------|
| `page` | `1` | 1-based |
| `limit` | `20` | Max `100` |
| `status` | — | Filter by status enum |

**Response** `200 OK`

```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "total": 42,
    "page": 1,
    "limit": 20,
    "totalPages": 3
  }
}
```

---

### Get a shipment

```
GET /api/v1/shipments/:id
```

`:id` can be either the internal UUID or the tracking number (e.g. `GL-20240612-A3F9B2C1`).

**Response** `200 OK` or `404 Not Found`

---

### Update shipment status

```
PATCH /api/v1/shipments/:id/status
```

Transitions the shipment through its state machine. Invalid transitions return `422`.

**Request body**

```json
{
  "status": "PICKED_UP",
  "notes": "Picked up from warehouse A",
  "location": {
    "city": "Memphis",
    "countryCode": "US"
  }
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `status` | ✓ | Must be a valid enum value |
| `notes` | | Max 500 chars |
| `location.city` | | Required if location is provided |
| `location.countryCode` | | 2-letter ISO |

---

### Update shipment fields

```
PATCH /api/v1/shipments/:id
```

Updates carrier-related fields. Status changes must go through `/status`.

**Request body** (all optional)

```json
{
  "carrierCode": "FEDEX",
  "carrierTrackingRef": "FEDEX-123456789",
  "estimatedDeliveryAt": "2024-06-15T18:00:00.000Z"
}
```

---

## Data Model

A `Shipment` contains:

- **Identity** — `id` (UUID), `trackingNumber` (GL-YYYYMMDD-XXXXXXXX)
- **Parties** — `sender` and `recipient` (name, email, phone)
- **Addresses** — `originAddress` and `destinationAddress`
- **Logistics** — `serviceType`, `weightKg`, `declaredValue`, `currencyCode`
- **Carrier** — `carrierCode`, `carrierTrackingRef`
- **Timeline** — `estimatedDeliveryAt`, `actualDeliveryAt`, `createdAt`, `updatedAt`
- **Events** — append-only log of every status transition with location and timestamp
- **Items** — line items (description, quantity, value)

---

## State Machine

```
PENDING → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED
       ↘           ↘             ↘                  ↘
         CANCELLED   CANCELLED     CANCELLED    FAILED_DELIVERY → RETURNED
                                                               ↘ CANCELLED
```

Terminal states (no outgoing transitions): `DELIVERED`, `RETURNED`, `CANCELLED`.

Any attempt to transition outside this graph returns `422 InvalidTransitionError`.

---

## Error Handling

All errors follow the same schema:

```json
{
  "success": false,
  "error": {
    "code": "ValidationError",
    "message": "Validation failed",
    "details": [
      { "field": "sender.email", "message": "sender.email must be a valid email" }
    ]
  }
}
```

| HTTP Code | Error Code | When |
|-----------|-----------|------|
| `404` | `NotFoundError` | Shipment ID / tracking number not found |
| `409` | `ConflictError` | Duplicate resource |
| `422` | `ValidationError` | Request body fails validation |
| `422` | `InvalidTransitionError` | Illegal state machine transition |
| `500` | `InternalServerError` | Unexpected — details hidden from client |

---

## Testing

```bash
# All tests
npm test

# Unit tests only (services, models)
npm run test:unit

# Integration tests only (full HTTP layer)
npm run test:integration

# With coverage report
npm run test:coverage
```

Tests use **Jest** + **supertest** (integration). No external services required — the in-memory repository resets between each test.

Coverage target: 80% across branches, functions, lines, statements.

---

## Design Decisions

**Why plain objects over classes for the domain model?**
Plain objects are easy to serialise, spread/merge, and test. They carry no hidden state. When the storage layer is a real database, the repository returns plain objects regardless — keeping the domain portable.

**Why a separate `/status` endpoint instead of `PATCH /shipments/:id`?**
Status is not a field — it's a state machine transition. Keeping it on a dedicated endpoint enforces intentionality, makes the API self-documenting ("this is a business operation"), and prevents accidental overwrites via a general-purpose PATCH.

**Why append-only events rather than updating a single status field?**
The event log gives you full audit history, supports out-of-order delivery from carrier integrations (each event has both `occurredAt` and `recordedAt`), and enables replay. The `status` field on the shipment is a denormalized read cache of the latest event.

**Why in-memory storage?**
The repository interface (`save`, `findById`, `findByTrackingNumber`, `findAll`, `update`) is identical to what a Postgres-backed implementation would expose. Swapping requires only a new `ShipmentRepository` class — zero changes to service, controller, or tests.

**Why `express-validator` instead of a schema library like Joi/Zod?**
express-validator integrates with the Express middleware pipeline naturally and supports per-field async validation. In a TypeScript codebase, Zod would be preferred for its type inference. The validators are isolated in their own module and fully testable independently of the HTTP layer.
