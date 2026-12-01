export const DEFAULT_RATIOS = {
    matin: 10,
    midi: 12,
    soir: 10,
    collation: 15,
    targetGlycemia: 1.1,
    sensitivityFactor: 0.4,
};

export const ACTIVITY_COEFFICIENTS = {
    none: { label: 'Aucune activité prévue (0%)', factor: 1.0 },
    moderate: { label: 'Activité modérée (-20%)', factor: 0.8 },
    intense: { label: 'Activité intense (-40%)', factor: 0.6 },
};

export function computeMealAndBolus({
    plateItems,
    currentGlycemia,
    mealMoment,
    activityLevel,
    ratios,
}) {
    const totals = plateItems.reduce(
        (acc, item) => {
            const ratioWeight = item.grams / 100;
            acc.carbs += item.carbs100g * ratioWeight;
            acc.sugars += item.sugars100g * ratioWeight;
            return acc;
        },
        { carbs: 0, sugars: 0 }
    );

    const carbRatio = Number(ratios[mealMoment]) || 10;
    const target = Number(ratios.targetGlycemia) || 1.1;
    const sensitivity = Number(ratios.sensitivityFactor) || 0.4;
    const activityFactor = ACTIVITY_COEFFICIENTS[activityLevel]?.factor ?? 1.0;

    const foodBolus = totals.carbs / carbRatio;
    const gly = Number(currentGlycemia);
    const correctionBolus =
        !Number.isNaN(gly) && gly > 0 ? (gly - target) / sensitivity : 0;

    const rawTotal = (foodBolus + correctionBolus) * activityFactor;
    const recommendedUnits = Math.max(0, rawTotal);

    return {
        totalCarbs: Number(totals.carbs.toFixed(1)),
        totalSugars: Number(totals.sugars.toFixed(1)),
        foodBolus: Number(foodBolus.toFixed(2)),
        correctionBolus: Number(correctionBolus.toFixed(2)),
        recommendedUnits: Number(recommendedUnits.toFixed(1)),
    };
}