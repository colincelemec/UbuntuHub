// ============================================
// Geocode the census addresses (OpenStreetMap / Nominatim)
// Writes prisma/seeds/geocoded.json, read by businesses-reali.js.
//
// Run once, on your machine (needs internet):
//   node prisma/seeds/geocode-census.js
// Optional: NOMINATIM_EMAIL=you@example.com (recommended by the
// Nominatim usage policy, so they can contact you if needed).
//
// Rules followed:
//  - Nominatim usage policy: at most 1 request per second and an
//    identifying User-Agent. ~53 addresses ≈ 1 minute.
//  - Only addresses with a street (or a named place) are queried: an
//    address that is just "Roma" or "Centro storico" would put the marker
//    in the middle of the city, which would mislead visitors.
//  - A result further than 25 km from the city centre is rejected
//    (homonymous street in another town).
//  - Already-geocoded entries are kept: re-running only fills the gaps.
// ============================================

const fs = require('fs');
const path = require('path');
const { CITIES, BUSINESSES, slugFor } = require('./businesses-reali');

const OUT = path.join(__dirname, 'geocoded.json');
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'UbuntuHub-census/1.0 (catalogo diaspora africana in Italia)';
const MAX_DISTANCE_KM = 25;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// An address precise enough to be placed on a map
const hasStreet = (address = '') =>
  /\d/.test(address) ||
  /\b(via|viale|piazza|piazzale|corso|largo|vicolo|borgo|lungomare|strada|calata|salita|contrada)\b/i.test(address);

// Distance between two points, in km (haversine)
const distanceKm = (a, b) => {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

async function geocode(query) {
  const params = new URLSearchParams({
    q: query, format: 'jsonv2', limit: '1', countrycodes: 'it', addressdetails: '0',
  });
  if (process.env.NOMINATIM_EMAIL) params.set('email', process.env.NOMINATIM_EMAIL);
  const res = await fetch(`${NOMINATIM}?${params}`, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const [hit] = await res.json();
  return hit ? { lat: parseFloat(hit.lat), lng: parseFloat(hit.lon), displayName: hit.display_name } : null;
}

async function main() {
  const cache = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const cityBySlug = Object.fromEntries(CITIES.map(c => [c.slug, c]));
  let found = 0, missing = 0;

  for (const b of BUSINESSES) {
    const slug = slugFor(b);
    if (cache[slug] && typeof cache[slug].lat === 'number') { found++; continue; }

    const city = cityBySlug[b.city];
    if (!hasStreet(b.address)) {
      cache[slug] = { lat: null, reason: `indirizzo non preciso («${b.address}»)` };
      console.log(`⏭️  ${b.name}: indirizzo non preciso («${b.address}»)`);
      missing++;
      continue;
    }

    // "Via X 12, Sesto San Giovanni" already names its town; otherwise add the city
    const query = /,/.test(b.address) ? `${b.address}, Italia` : `${b.address}, ${city.name}, Italia`;
    try {
      const hit = await geocode(query);
      await sleep(1100); // Nominatim policy: max 1 request per second
      if (!hit) {
        cache[slug] = { lat: null, reason: `indirizzo non trovato («${query}»)` };
        console.log(`❓ ${b.name}: non trovato («${query}»)`);
        missing++;
        continue;
      }
      const km = distanceKm({ lat: city.latitude, lng: city.longitude }, hit);
      if (km > MAX_DISTANCE_KM) {
        cache[slug] = { lat: null, reason: `risultato a ${Math.round(km)} km da ${city.name}: probabilmente un'altra città` };
        console.log(`⚠️  ${b.name}: risultato a ${Math.round(km)} km da ${city.name}, scartato`);
        missing++;
        continue;
      }
      cache[slug] = { lat: hit.lat, lng: hit.lng, query, displayName: hit.displayName };
      console.log(`📍 ${b.name}: ${hit.lat.toFixed(5)}, ${hit.lng.toFixed(5)}`);
      found++;
    } catch (err) {
      console.error(`❌ ${b.name}: ${err.message} — riprova più tardi`);
      missing++;
      await sleep(2000);
    }
  }

  fs.writeFileSync(OUT, JSON.stringify(cache, null, 2) + '\n');
  console.log(`\n✅ ${found} indirizzi geocodificati, ${missing} da completare.`);
  console.log(`   File scritto: ${path.relative(process.cwd(), OUT)}`);
  if (missing) {
    console.log('   Le attività senza coordinate NON verranno inserite dal seed.');
    console.log('   Completa il loro indirizzo in businesses-reali.js e rilancia questo script.');
  }
}

main().catch((e) => { console.error('❌', e); process.exit(1); });
