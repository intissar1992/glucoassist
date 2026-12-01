import axios from 'axios';

export async function fetchInsulinInfo(insulinName) {
    const { data } = await axios.get('https://api.fda.gov/drug/label.json', {
        params: {
            search: `openfda.generic_name:"${insulinName}" OR openfda.brand_name:"${insulinName}"`,
            limit: 1,
        },
        timeout: 8000,
    });

    const item = data.results?.[0];
    if (!item) {
        throw new Error('Aucune notice trouvée sur OpenFDA.');
    }

    return {
        brandName: item.openfda?.brand_name?.[0] || insulinName,
        genericName: item.openfda?.generic_name?.[0] || 'Insuline',
        indications: item.indications_and_usage?.[0]?.slice(0, 450) || 'Non renseigné',
        warnings: (item.warnings?.[0] || item.warnings_and_cautions?.[0] || 'Consulter la notice').slice(0, 450),
    };
}