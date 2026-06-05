'use strict';

/**
 * ShipmentRepository — in-memory implementation.
 *
 * The public interface is identical to what a Postgres-backed repository
 * would expose, so swapping the storage layer requires no changes upstream.
 *
 * Methods are async to model real I/O latency and allow drop-in replacement.
 */
class ShipmentRepository {
  constructor() {
    /** @type {Map<string, object>} keyed by shipment id */
    this._byId = new Map();

    /** @type {Map<string, string>} trackingNumber → id index */
    this._byTrackingNumber = new Map();
  }

  /**
   * Persist a new shipment.
   * @param {object} shipment
   * @returns {Promise<object>}
   */
  async save(shipment) {
    this._byId.set(shipment.id, { ...shipment });
    this._byTrackingNumber.set(shipment.trackingNumber, shipment.id);
    return this._clone(shipment.id);
  }

  /**
   * Find a shipment by its internal UUID.
   * @param {string} id
   * @returns {Promise<object|null>}
   */
  async findById(id) {
    const shipment = this._byId.get(id);
    return shipment ? this._clone(id) : null;
  }

  /**
   * Find a shipment by its customer-facing tracking number.
   * @param {string} trackingNumber
   * @returns {Promise<object|null>}
   */
  async findByTrackingNumber(trackingNumber) {
    const id = this._byTrackingNumber.get(trackingNumber);
    return id ? this._clone(id) : null;
  }

  /**
   * Return a paginated list of shipments.
   * @param {object} options
   * @param {number} options.page  1-based page index
   * @param {number} options.limit items per page (max 100)
   * @param {string} [options.status] optional status filter
   * @returns {Promise<{data: object[], total: number, page: number, limit: number}>}
   */
  async findAll({ page = 1, limit = 20, status } = {}) {
    const all = Array.from(this._byId.values());
    const filtered = status ? all.filter((s) => s.status === status) : all;

    // Newest first
    filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const start = (page - 1) * limit;
    const data = filtered.slice(start, start + limit).map((s) => ({ ...s }));

    return { data, total: filtered.length, page, limit };
  }

  /**
   * Update fields on an existing shipment (shallow merge).
   * @param {string} id
   * @param {object} changes
   * @returns {Promise<object|null>}
   */
  async update(id, changes) {
    const existing = this._byId.get(id);
    if (!existing) return null;

    const updated = {
      ...existing,
      ...changes,
      updatedAt: new Date().toISOString(),
    };
    this._byId.set(id, updated);
    return this._clone(id);
  }

  /**
   * Remove all shipments — used in tests.
   */
  clear() {
    this._byId.clear();
    this._byTrackingNumber.clear();
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  _clone(id) {
    const s = this._byId.get(id);
    return s ? { ...s, events: [...(s.events || [])] } : null;
  }
}

// Export a singleton so all layers share the same in-memory store.
module.exports = new ShipmentRepository();
