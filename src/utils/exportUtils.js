import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportJournalCSV(entries) {
    const headers = ['Date', 'Moment', 'Glycemie (g/L)', 'Glucides (g)', 'Sucres (g)', 'Dose Insuline (U)', 'Aliments'];
    const rows = entries.map((e) => [
        e.date,
        e.moment,
        e.glycemia,
        e.carbs,
        e.sugars,
        e.insulin,
        `"${e.itemsSummary.replace(/"/g, '""')}"`,
    ]);

    const csvContent =
        '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `glucoassist-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}

export function exportJournalPDF(entries, ratios) {
    const doc = new jsPDF();

    doc.setFillColor(15, 118, 110);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text('GlucoAssist — Rapport de Suivi Glycémique & Nutritionnel', 14, 18);

    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.text(`Généré le : ${new Date().toLocaleDateString('fr-FR')}`, 14, 36);
    doc.text(
        `Paramètres : Cible ${ratios.targetGlycemia} g/L | Sensibilité ${ratios.sensitivityFactor} g/L/U | Ratios (M/M/S) : ${ratios.matin}/${ratios.midi}/${ratios.soir} g/U`,
        14,
        42
    );

    autoTable(doc, {
        startY: 48,
        head: [['Date / Heure', 'Repas', 'Glycémie', 'Glucides', 'Sucres', 'Bolus', 'Composition']],
        body: entries.map((e) => [
            e.date,
            e.moment,
            `${e.glycemia} g/L`,
            `${e.carbs} g`,
            `${e.sugars} g`,
            `${e.insulin} U`,
            e.itemsSummary,
        ]),
        styles: { fontSize: 8.5, cellPadding: 2.5 },
        headStyles: { fillColor: [15, 118, 110] },
    });

    doc.save(`glucoassist-rapport-${new Date().toISOString().slice(0, 10)}.pdf`);
}