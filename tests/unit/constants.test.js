'use strict';

const { SHIPMENT_STATUS, VALID_STATUS_TRANSITIONS } = require('../../src/models/constants');

describe('VALID_STATUS_TRANSITIONS', () => {
  it('every status has a defined transition list', () => {
    for (const status of Object.values(SHIPMENT_STATUS)) {
      expect(VALID_STATUS_TRANSITIONS[status]).toBeDefined();
    }
  });

  it('terminal statuses have no outgoing transitions', () => {
    expect(VALID_STATUS_TRANSITIONS[SHIPMENT_STATUS.DELIVERED]).toHaveLength(0);
    expect(VALID_STATUS_TRANSITIONS[SHIPMENT_STATUS.RETURNED]).toHaveLength(0);
    expect(VALID_STATUS_TRANSITIONS[SHIPMENT_STATUS.CANCELLED]).toHaveLength(0);
  });

  it('PENDING can only go to PICKED_UP or CANCELLED', () => {
    expect(VALID_STATUS_TRANSITIONS[SHIPMENT_STATUS.PENDING]).toEqual(
      expect.arrayContaining([SHIPMENT_STATUS.PICKED_UP, SHIPMENT_STATUS.CANCELLED])
    );
    expect(VALID_STATUS_TRANSITIONS[SHIPMENT_STATUS.PENDING]).toHaveLength(2);
  });
});
