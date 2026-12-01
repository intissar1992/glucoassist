---
name: glucoassist-ui-system
description: Règles de génération d'interface et de composants React/Tailwind pour GlucoAssist conformément aux Design Tokens WCAG 2.2 AA.
---

# Skill UI — GlucoAssist Design System

Lorsque tu génères ou modifies un composant pour l'application **GlucoAssist**, respecte impérativement ces règles :

1. **Aucune couleur codée en dur :** Utilise uniquement les variables CSS définies dans `tokens.css` (`--ds-action-primary`, `--ds-bg-surface`, `--ds-text-primary`, `--ds-status-warning`, etc.) ou les classes utilitaires associées (`.ds-card`, `.ds-btn-primary`, `.ds-input`).
2. **Typographie tabulaire pour les données médicales :** Applique systématiquement `font-mono` (`JetBrains Mono`) et `tabular-nums` sur toutes les valeurs numériques (grammes de glucides, sucres, ratios g/UI, doses d'insuline calculées).
3. **Accessibilité WCAG 2.2 AA & Mobile 375px :**
   - Chaque bouton ou champ interactif doit avoir une hauteur minimale de `40px` (`min-h-[40px]`).
   - Chaque champ de formulaire doit posséder un `<label>` explicite lié par `htmlFor` / `id`.
   - Les alertes d'interaction médicamenteuse (OpenFDA) ou de seuil glucidique doivent combiner une icône, un texte explicite et la couleur sémantique (`--ds-status-warning` ou `--ds-status-danger`).
4. **Avertissement médical obligatoire :** Tout écran affichant un calcul de bolus doit inclure la mention de sécurité rappelant que l'estimation ne remplace pas un avis médical.