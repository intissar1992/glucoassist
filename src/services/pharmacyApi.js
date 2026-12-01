import axios from 'axios';

export async function geocodeFrenchAddress(addressQuery) {
    const { data } = await axios.get('https://api-adresse.data.gouv.fr/search/', {
        params: { q: addressQuery, limit: 1 },
        timeout: 8000,
    });

    if (!data.features || data.features.length === 0) {
        throw new Error('Adresse introuvable. Essayez avec le code postal ou la ville.');
    }

    const feature = data.features[0];
    const [lon, lat] = feature.geometry.coordinates;
    return {
        lat,
        lon,
        label: feature.properties.label,
    };
}

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export async function fetchNearbyPharmacies(lat, lon, radiusMeters = 2000) {
    const overpassQuery = `
    [out:json][timeout:15];
    (
      node["amenity"="pharmacy"](around:${radiusMeters},${lat},${lon});
      way["amenity"="pharmacy"](around:${radiusMeters},${lat},${lon});
    );
    out center;
  `;

    const { data } = await axios.post(
        'https://overpass-api.de/api/interpreter',
        `data=${encodeURIComponent(overpassQuery)}`,
        {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            timeout: 15000,
        }
    );

    return (data.elements || [])
        .map((el) => {
            const pLat = el.lat ?? el.center?.lat;
            const pLon = el.lon ?? el.center?.lon;
            if (!pLat || !pLon) return null;

            const tags = el.tags || {};
            const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
            const city = [tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(' ');

            return {
                id: el.id,
                name: tags.name || 'Pharmacie',
                address: [street, city].filter(Boolean).join(', ') || 'Adresse non renseignée sur OSM',
                phone: tags.phone || tags['contact:phone'] || 'Non communiqué',
                openingHours: tags.opening_hours || 'Horaires non précisés',
                lat: pLat,
                lon: pLon,
                distance: calculateDistanceMeters(lat, lon, pLat, pLon),
            };
        })
        .filter(Boolean)
        .sort((a, b) => a.distance - b.distance);
}