---
name: design-system-glucoassist
description: Impose la cohérence UI et l'accessibilité WCAG 2.2 AA de GlucoAssist à partir du Design System.
---

# Référence obligatoire : docs/design-system/design-system.html

Avant toute création ou modification de page ou de composant :
1. Lire docs/design-system/design-system.html, docs/design-system/tokens.css et docs/design-system/design-tokens.json.
2. Réutiliser exactement les variables CSS (--color-bg: #F8FAFC, --color-surface: #FFFFFF, --color-primary: #0F766E, --color-accent: #F59E0B, --color-border: #CBD5E1) et les rayons (12px boutons/champs, 16px cartes).
3. Respecter strictement l'accessibilité WCAG 2.2 AA : contraste >= 4.5:1, zones tactiles >= 44px, labels associés aux champs, focus clavier visible et zéro débordement horizontal à 375px de largeur.
4. Maintenir l'architecture modulaire Piste Socle : appels xios.get isolés dans src/api/ avec 	ry / catch / finally, et rendu DOM via document.createElement + 	extContent dans src/ui/.
