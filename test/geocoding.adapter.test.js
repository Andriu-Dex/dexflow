const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const config = require('../src/config/env');
const geocodingAdapter = require('../src/integrations/geocoding.adapter');

test('geocoding adapter normalizes and limits Geoapify results', async (context) => {
  const originalKey = config.geoapify.apiKey;
  const originalFetch = global.fetch;
  context.after(() => {
    config.geoapify.apiKey = originalKey;
    global.fetch = originalFetch;
  });
  config.geoapify.apiKey = 'provider-key';
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = new URL(url);
    return {
      ok: true,
      async json() {
        return {
          results: [
            {
              formatted: 'Plaza Grande, Quito, Ecuador',
              name: 'Plaza Grande',
              place_id: 'place-1',
              lat: '-0.220164',
              lon: '-78.512327'
            },
            { formatted: 'Resultado inválido', lat: 'not-a-number', lon: 1 }
          ]
        };
      }
    };
  };

  const results = await geocodingAdapter.searchAddresses('Plaza Grande', { limit: 1 });

  assert.equal(requestedUrl.origin, 'https://api.geoapify.com');
  assert.equal(requestedUrl.searchParams.get('text'), 'Plaza Grande');
  assert.equal(requestedUrl.searchParams.get('apiKey'), 'provider-key');
  assert.deepEqual(results, [{
    address_text: 'Plaza Grande, Quito, Ecuador',
    location_name: 'Plaza Grande',
    place_id: 'place-1',
    latitude: -0.220164,
    longitude: -78.512327
  }]);
});
