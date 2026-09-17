const config = require('../config/env');

const REQUEST_TIMEOUT_MS = 5000;

function isConfigured() {
  return Boolean(config.geoapify.apiKey);
}

async function searchAddresses(query, { limit = 5, language = 'es' } = {}) {
  if (!isConfigured()) return [];
  const url = new URL('https://api.geoapify.com/v1/geocode/autocomplete');
  url.searchParams.set('text', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('lang', language);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('apiKey', config.geoapify.apiKey);

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`Geocoding provider returned ${response.status}`);
  }
  const payload = await response.json();
  if (!Array.isArray(payload.results)) return [];
  return payload.results
    .filter((result) => (
      Number.isFinite(Number(result.lat))
      && Number.isFinite(Number(result.lon))
      && typeof result.formatted === 'string'
    ))
    .slice(0, limit)
    .map((result) => ({
      address_text: result.formatted.slice(0, 500),
      location_name: (result.name || result.address_line1 || result.formatted).slice(0, 255),
      place_id: String(result.place_id || result.datasource?.raw?.place_id || '').slice(0, 255) || null,
      latitude: Number(result.lat),
      longitude: Number(result.lon)
    }));
}

module.exports = {
  isConfigured,
  searchAddresses
};
