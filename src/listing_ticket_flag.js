/**
 * Listing-ticket / GPU queue copy — default off (TARGET_STATE H10).
 *
 * Guest `#vendor-drop` paints share-link only unless a test (or a later
 * owner flip) turns this on. The gateway flag
 * `OPENCLAW_VENDOR_LISTING_TICKET_ENABLED` gates the operator API.
 * Never a card. Never a droplet create.
 */

let _override = null;

/** @returns {boolean} */
export function listingTicketEnabled() {
  if (_override !== null) return _override;
  return false;
}

/** @param {boolean|null} value  null clears the test override */
export function setListingTicketEnabled(value) {
  _override = value == null ? null : Boolean(value);
}
