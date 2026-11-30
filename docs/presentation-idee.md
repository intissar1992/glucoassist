# Idée : GlucoAssist — Suivi nutritionnel et estimation de bolus

## 1. Besoin et public
Permettre à une personne diabétique sous insulinothérapie de calculer rapidement la quantité de glucides et de sucres de son repas, d'estimer sa dose d'insuline rapide selon ses ratios personnels et de localiser une pharmacie à proximité en cas d'urgence.

## 2. Les 3 écrans / zones prévues
1. **Assiette & Calculateur de Bolus :** saisie de la glycémie actuelle, choix du moment du repas et de l'activité physique, recherche d'aliments (bruts ou emballés) et ajustement des grammages dans l'assiette.
2. **Journal Glycémique & Exports :** historique des repas sauvegardés en local, courbe d'évolution glycémique (Chart.js) et génération d'exports CSV et PDF pour le suivi médical.
3. **Carte d'Urgence & Paramètres :** recherche de pharmacies autour d'une adresse ou via GPS sur carte interactive, configuration des ratios horaires et consultation des fiches insulines.

## 3. APIs choisies
- **Open Food Facts (world.openfoodfacts.org/api/v2/search) :** recherche de produits emballés et scan code-barres (glucides et sucres pour 100 g).
- **Table Ciqual ANSES (	abular-api.data.gouv.fr) :** valeurs nutritionnelles des aliments bruts français.
- **API Adresse IGN (data.geopf.fr/geocodage/search) :** géocodage d'adresses françaises (latitude/longitude).
- **Overpass API (overpass-api.de/api/interpreter) :** localisation des pharmacies dans un rayon défini sur OpenStreetMap.
- **OpenFDA (pi.fda.gov/drug/label.json) :** métadonnées pharmacologiques des insulines.

## 4. Ce que je ne fais pas (périmètre 5 jours)
Pas de création de compte utilisateur, pas d'authentification ni de base de données serveur distante : les ratios personnels et le journal des repas restent sauvegardés localement dans le navigateur (localStorage).
