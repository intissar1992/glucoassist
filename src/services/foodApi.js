import axios from 'axios';
import { CIQUAL_FOODS } from '../data/ciqualData';

const OFF_SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl';
const OFF_BARCODE_URL = 'https://world.openfoodfacts.org/api/v2/product';

export async function searchAllFoods(query, filterSource = 'all') {
    const cleanQuery = query.trim().toLowerCase();
    if (!cleanQuery) return [];

    const results = [];

    if (filterSource === 'all' || filterSource === 'ciqual') {
        const ciqualMatches = CIQUAL_FOODS.filter((item) =>
            item.name.toLowerCase().includes(cleanQuery)
        ).map((item) => ({
            ...item,
            source: 'Ciqual (Brut)',
            image: null,
        }));
        results.push(...ciqualMatches);
    }

    if (filterSource === 'all' || filterSource === 'off') {
        try {
            const isBarcode = /^\d{8,14}$/.test(cleanQuery);

            if (isBarcode) {
                const { data } = await axios.get(`${OFF_BARCODE_URL}/${cleanQuery}.json`, {
                    timeout: 8000,
                });
                if (data.status === 1 && data.product) {
                    const p = data.product;
                    results.push({
                        id: `off-${cleanQuery}`,
                        name: p.product_name || 'Produit scanné',
                        brand: p.brands || '',
                        carbs100g: Number(p.nutriments?.carbohydrates_100g ?? 0),
                        sugars100g: Number(p.nutriments?.sugars_100g ?? 0),
                        image: p.image_front_small_url || null,
                        source: 'Open Food Facts',
                    });
                }
            } else {
                const { data } = await axios.get(OFF_SEARCH_URL, {
                    params: {
                        search_terms: cleanQuery,
                        search_simple: 1,
                        action: 'process',
                        json: 1,
                        page_size: 8,
                        fields: 'code,product_name,brands,nutriments,image_front_small_url',
                    },
                    timeout: 8000,
                });

                const products = (data.products || [])
                    .filter((p) => p.product_name && p.nutriments?.carbohydrates_100g !== undefined)
                    .map((p) => ({
                        id: `off-${p.code || Math.random()}`,
                        name: p.product_name,
                        brand: p.brands || '',
                        carbs100g: Number(p.nutriments.carbohydrates_100g ?? 0),
                        sugars100g: Number(p.nutriments.sugars_100g ?? 0),
                        image: p.image_front_small_url || null,
                        source: 'Open Food Facts',
                    }));

                results.push(...products);
            }
        } catch (error) {
            console.error('Erreur Open Food Facts :', error.message);
            throw new Error('Impossible de joindre Open Food Facts pour le moment.');
        }
    }

    return results;
}