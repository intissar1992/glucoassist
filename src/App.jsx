import { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
    Search,
    Plus,
    Trash2,
    Save,
    Download,
    FileText,
    MapPin,
    Settings,
    AlertTriangle,
    Activity,
    Pill,
    Utensils,
    Navigation,
    CheckCircle2,
    Sparkles,
} from 'lucide-react';

import { searchAllFoods } from './services/foodApi';
import { geocodeFrenchAddress, fetchNearbyPharmacies } from './services/pharmacyApi';
import { fetchInsulinInfo } from './services/fdaApi';
import {
    DEFAULT_RATIOS,
    ACTIVITY_COEFFICIENTS,
    computeMealAndBolus,
} from './utils/bolusCalculator';
import { exportJournalCSV, exportJournalPDF } from './utils/exportUtils';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
);

const SAMPLE_JOURNAL = [
    {
        id: 1,
        date: '29/11/2026 08:15',
        moment: 'matin',
        glycemia: 0.98,
        carbs: 46.8,
        sugars: 3.2,
        insulin: 4.5,
        itemsSummary: 'Pain complet (100g)',
    },
    {
        id: 2,
        date: '29/11/2026 12:40',
        moment: 'midi',
        glycemia: 1.42,
        carbs: 62.0,
        sugars: 11.4,
        insulin: 6.0,
        itemsSummary: 'Riz basmati cuit (180g), Pomme Golden (100g)',
    },
    {
        id: 3,
        date: '30/11/2026 08:05',
        moment: 'matin',
        glycemia: 1.12,
        carbs: 52.0,
        sugars: 8.5,
        insulin: 5.2,
        itemsSummary: 'Flocons d’avoine (70g), Yaourt nature (125g)',
    },
];

export default function App() {
    const [activeTab, setActiveTab] = useState('meal');
    const [toastMessage, setToastMessage] = useState('');

    const [ratios, setRatios] = useState(() => {
        const saved = localStorage.getItem('glucoassist_ratios');
        return saved ? JSON.parse(saved) : DEFAULT_RATIOS;
    });

    const [journal, setJournal] = useState(() => {
        const saved = localStorage.getItem('glucoassist_journal');
        return saved ? JSON.parse(saved) : SAMPLE_JOURNAL;
    });

    const [glycemia, setGlycemia] = useState('1.35');
    const [moment, setMoment] = useState('midi');
    const [activity, setActivity] = useState('none');

    const [query, setQuery] = useState('');
    const [sourceFilter, setSourceFilter] = useState('all');
    const [searchResults, setSearchResults] = useState([]);
    const [loadingFood, setLoadingFood] = useState(false);
    const [foodError, setFoodError] = useState('');

    const [plate, setPlate] = useState([
        {
            id: 'ciq-3',
            name: 'Riz basmati cuit (Ciqual)',
            carbs100g: 28.0,
            sugars100g: 0.2,
            grams: 150,
            source: 'Ciqual (Brut)',
        },
        {
            id: 'ciq-7',
            name: 'Pomme Golden crue (Ciqual)',
            carbs100g: 11.8,
            sugars100g: 10.4,
            grams: 130,
            source: 'Ciqual (Brut)',
        },
    ]);

    const [addressInput, setAddressInput] = useState('6 rue Edouard Vaillant, 93200 Saint-Denis');
    const [pharmacies, setPharmacies] = useState([]);
    const [coords, setCoords] = useState({
        lat: 48.9362,
        lon: 2.3574,
        label: '6 rue Edouard Vaillant, Saint-Denis',
    });
    const [loadingMap, setLoadingMap] = useState(false);
    const [mapError, setMapError] = useState('');
    const mapContainerRef = useRef(null);
    const mapInstanceRef = useRef(null);

    const [selectedInsulin, setSelectedInsulin] = useState('insulin lispro');
    const [fdaData, setFdaData] = useState(null);
    const [loadingFda, setLoadingFda] = useState(false);
    const [fdaError, setFdaError] = useState('');

    useEffect(() => {
        localStorage.setItem('glucoassist_ratios', JSON.stringify(ratios));
    }, [ratios]);

    useEffect(() => {
        localStorage.setItem('glucoassist_journal', JSON.stringify(journal));
    }, [journal]);

    function notify(msg) {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(''), 3200);
    }

    const bolusResult = computeMealAndBolus({
        plateItems: plate,
        currentGlycemia: glycemia,
        mealMoment: moment,
        activityLevel: activity,
        ratios,
    });

    async function runFoodSearch(searchTerm, source = sourceFilter) {
        if (!searchTerm.trim()) return;
        setLoadingFood(true);
        setFoodError('');
        try {
            const items = await searchAllFoods(searchTerm, source);
            setSearchResults(items);
            if (items.length === 0) setFoodError('Aucun aliment trouvé pour cette recherche.');
        } catch (err) {
            setFoodError(err.message);
        } finally {
            setLoadingFood(false);
        }
    }

    function handleFoodSearch(e) {
        e.preventDefault();
        runFoodSearch(query, sourceFilter);
    }

    function addFoodToPlate(food) {
        setPlate((prev) => {
            const existing = prev.find((item) => item.id === food.id);
            if (existing) {
                return prev.map((item) =>
                    item.id === food.id ? { ...item, grams: item.grams + 50 } : item
                );
            }
            return [...prev, { ...food, grams: 100 }];
        });
        notify(`+ ${food.name} ajouté à l'assiette`);
    }

    function updateFoodGrams(id, grams) {
        const cleanGrams = Math.max(0, Number(grams) || 0);
        setPlate((prev) =>
            prev.map((item) => (item.id === id ? { ...item, grams: cleanGrams } : item))
        );
    }

    function removeFood(id) {
        setPlate((prev) => prev.filter((item) => item.id !== id));
    }

    function saveMealToJournal() {
        if (plate.length === 0) return;
        const newEntry = {
            id: Date.now(),
            date: new Date().toLocaleString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            }),
            moment,
            glycemia: Number(glycemia) || 0,
            carbs: bolusResult.totalCarbs,
            sugars: bolusResult.totalSugars,
            insulin: bolusResult.recommendedUnits,
            itemsSummary: plate.map((i) => `${i.name} (${i.grams}g)`).join(', '),
        };
        setJournal((prev) => [newEntry, ...prev]);
        notify('Repas enregistré dans votre journal glycémique !');
        setActiveTab('journal');
    }

    function deleteJournalEntry(id) {
        setJournal((prev) => prev.filter((item) => item.id !== id));
        notify('Entrée supprimée du journal.');
    }

    async function loadPharmaciesAt(lat, lon, label) {
        setLoadingMap(true);
        setMapError('');
        try {
            setCoords({ lat, lon, label });
            const list = await fetchNearbyPharmacies(lat, lon, 2000);
            setPharmacies(list);
        } catch {
            setMapError('Erreur lors de la récupération des pharmacies via OpenStreetMap.');
        } finally {
            setLoadingMap(false);
        }
    }

    async function handleAddressSubmit(e) {
        e.preventDefault();
        if (!addressInput.trim()) return;
        setLoadingMap(true);
        setMapError('');
        try {
            const geo = await geocodeFrenchAddress(addressInput);
            await loadPharmaciesAt(geo.lat, geo.lon, geo.label);
        } catch (err) {
            setMapError(err.message);
            setLoadingMap(false);
        }
    }

    function handleGeolocate() {
        if (!navigator.geolocation) {
            setMapError('La géolocalisation n’est pas supportée par votre navigateur.');
            return;
        }
        setLoadingMap(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                loadPharmaciesAt(pos.coords.latitude, pos.coords.longitude, 'Ma position GPS');
            },
            () => {
                setMapError('Accès GPS refusé. Saisissez une adresse manuellement.');
                setLoadingMap(false);
            }
        );
    }

    useEffect(() => {
        if (activeTab !== 'pharmacies' || !mapContainerRef.current) return;

        if (!mapInstanceRef.current) {
            mapInstanceRef.current = L.map(mapContainerRef.current).setView([coords.lat, coords.lon], 14);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors',
            }).addTo(mapInstanceRef.current);
        } else {
            mapInstanceRef.current.invalidateSize();
            mapInstanceRef.current.setView([coords.lat, coords.lon], 14);
        }

        const map = mapInstanceRef.current;
        map.eachLayer((layer) => {
            if (layer instanceof L.Marker || layer instanceof L.CircleMarker) {
                map.removeLayer(layer);
            }
        });

        L.circleMarker([coords.lat, coords.lon], {
            radius: 10,
            color: '#0f766e',
            fillColor: '#14b8a6',
            fillOpacity: 0.95,
        })
            .addTo(map)
            .bindPopup(`<b>Votre position :</b><br/>${coords.label}`)
            .openPopup();

        pharmacies.forEach((ph) => {
            L.marker([ph.lat, ph.lon])
                .addTo(map)
                .bindPopup(
                    `<b>${ph.name}</b><br/>${ph.address}<br/><i>Distance : ${ph.distance} m</i><br/>Tél : ${ph.phone}`
                );
        });
    }, [activeTab, coords, pharmacies]);

    useEffect(() => {
        if (activeTab === 'pharmacies' && pharmacies.length === 0) {
            loadPharmaciesAt(coords.lat, coords.lon, coords.label);
        }
    }, [activeTab]);

    async function handleFdaLookup(drugName) {
        setSelectedInsulin(drugName);
        setLoadingFda(true);
        setFdaError('');
        try {
            const info = await fetchInsulinInfo(drugName);
            setFdaData(info);
        } catch (err) {
            setFdaError(err.message);
        } finally {
            setLoadingFda(false);
        }
    }

    useEffect(() => {
        if (activeTab === 'settings' && !fdaData) {
            handleFdaLookup('insulin lispro');
        }
    }, [activeTab]);

    const avgGlycemia =
        journal.length > 0
            ? (journal.reduce((s, e) => s + Number(e.glycemia), 0) / journal.length).toFixed(2)
            : '0.00';
    const avgCarbs =
        journal.length > 0
            ? (journal.reduce((s, e) => s + Number(e.carbs), 0) / journal.length).toFixed(1)
            : '0.0';
    const totalInsulin = journal.reduce((s, e) => s + Number(e.insulin), 0).toFixed(1);

    const reversedJournal = [...journal].reverse();
    const chartData = {
        labels: reversedJournal.map((j) => j.date),
        datasets: [
            {
                label: 'Glycémie pré-repas (g/L)',
                data: reversedJournal.map((j) => j.glycemia),
                borderColor: '#0f766e',
                backgroundColor: 'rgba(20, 184, 166, 0.18)',
                fill: true,
                tension: 0.35,
                pointRadius: 5,
                pointBackgroundColor: '#0f766e',
            },
        ],
    };

    function getGlycemiaBadge(val) {
        const g = Number(val);
        if (g < 0.7) return 'bg-red-100 text-red-800 border-red-200';
        if (g > 1.8) return 'bg-orange-100 text-orange-800 border-orange-200';
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }

    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            {toastMessage && (
                <div className="fixed bottom-5 right-5 z-50 bg-teal-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-sm font-medium border border-teal-700">
                    <CheckCircle2 className="w-4 h-4 text-amber-300" />
                    {toastMessage}
                </div>
            )}

            <header className="bg-gradient-to-r from-teal-900 via-teal-800 to-emerald-800 text-white shadow-lg">
                <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-white/10 rounded-xl border border-white/20">
                            <Activity className="w-7 h-7 text-amber-300" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-xl font-extrabold tracking-tight">GlucoAssist</h1>
                                <span className="text-[11px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full">
                                    CDA Edition
                                </span>
                            </div>
                            <p className="text-xs text-teal-100">
                                Accompagnement Nutritionnel, Calcul de Bolus & Urgences
                            </p>
                        </div>
                    </div>

                    <nav className="flex flex-wrap gap-2" aria-label="Navigation principale">
                        {[
                            { id: 'meal', label: 'Assiette & Bolus', icon: Utensils },
                            { id: 'journal', label: 'Journal & Exports', icon: FileText },
                            { id: 'pharmacies', label: 'Pharmacies Urgence', icon: MapPin },
                            { id: 'settings', label: 'Ratios & OpenFDA', icon: Settings },
                        ].map((tab) => {
                            const Icon = tab.icon;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${activeTab === tab.id
                                        ? 'bg-white text-teal-900 shadow-md'
                                        : 'bg-white/10 text-white hover:bg-white/20'
                                        }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </nav>
                </div>
            </header>

            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-amber-950 text-xs">
                <div className="max-w-7xl mx-auto flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                        <strong>Avertissement médical :</strong> Les estimations d’unités d’insuline rapide
                        sont calculées à titre indicatif selon vos ratios personnels paramétrés avec votre
                        diabétologue.
                    </span>
                </div>
            </div>

            <main className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
                {activeTab === 'meal' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-7 space-y-6">
                            <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                                <h2 className="text-base font-bold text-slate-800 mb-4 flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 text-xs font-extrabold flex items-center justify-center">
                                        1
                                    </span>
                                    Paramètres glycémiques & activité du moment
                                </h2>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                                            Glycémie actuelle (g/L)
                                        </label>
                                        <input
                                            type="number"
                                            step="0.05"
                                            min="0.2"
                                            max="6"
                                            value={glycemia}
                                            onChange={(e) => setGlycemia(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-teal-900 focus:ring-2 focus:ring-teal-500 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                                            Moment du repas
                                        </label>
                                        <select
                                            value={moment}
                                            onChange={(e) => setMoment(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                                        >
                                            <option value="matin">Matin (1U / {ratios.matin}g)</option>
                                            <option value="midi">Midi (1U / {ratios.midi}g)</option>
                                            <option value="soir">Soir (1U / {ratios.soir}g)</option>
                                            <option value="collation">Collation (1U / {ratios.collation}g)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                                            Activité physique prévue
                                        </label>
                                        <select
                                            value={activity}
                                            onChange={(e) => setActivity(e.target.value)}
                                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                                        >
                                            {Object.entries(ACTIVITY_COEFFICIENTS).map(([key, val]) => (
                                                <option key={key} value={key}>
                                                    {val.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </section>

                            <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                                        <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 text-xs font-extrabold flex items-center justify-center">
                                            2
                                        </span>
                                        Rechercher un aliment (Open Food Facts & Ciqual)
                                    </h2>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                                    <span className="text-xs text-slate-500 flex items-center gap-1 mr-1">
                                        <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Suggestions :
                                    </span>
                                    {['Pain', 'Pomme', 'Banane', 'Yaourt', 'Pâtes', 'Biscuit'].map((tag) => (
                                        <button
                                            key={tag}
                                            type="button"
                                            onClick={() => {
                                                setQuery(tag);
                                                runFoodSearch(tag, sourceFilter);
                                            }}
                                            className="text-xs bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 px-2.5 py-1 rounded-lg font-medium transition cursor-pointer"
                                        >
                                            {tag}
                                        </button>
                                    ))}
                                </div>

                                <form onSubmit={handleFoodSearch} className="flex flex-col sm:flex-row gap-2 mb-4">
                                    <input
                                        type="text"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Nom d'aliment ou code-barres (ex: 3017620422003)..."
                                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                                    />
                                    <select
                                        value={sourceFilter}
                                        onChange={(e) => setSourceFilter(e.target.value)}
                                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                                    >
                                        <option value="all">Toutes sources</option>
                                        <option value="ciqual">Aliments bruts (Ciqual)</option>
                                        <option value="off">Emballés (Open Food Facts)</option>
                                    </select>
                                    <button
                                        type="submit"
                                        disabled={loadingFood}
                                        className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        <Search className="w-4 h-4" />
                                        {loadingFood ? 'Recherche...' : 'Rechercher'}
                                    </button>
                                </form>

                                {foodError && <p className="text-sm text-red-600 mb-2">{foodError}</p>}

                                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                    {searchResults.map((food) => (
                                        <div
                                            key={food.id}
                                            className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-teal-300 hover:bg-teal-50/30 transition"
                                        >
                                            <div className="flex items-center gap-3">
                                                {food.image ? (
                                                    <img
                                                        src={food.image}
                                                        alt={food.name}
                                                        className="w-12 h-12 object-cover rounded-lg border border-slate-200 bg-white"
                                                    />
                                                ) : (
                                                    <div className="w-12 h-12 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-extrabold">
                                                        Ciqual
                                                    </div>
                                                )}
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-sm font-bold text-slate-900">{food.name}</p>
                                                        <span
                                                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${food.source.includes('Ciqual')
                                                                ? 'bg-emerald-100 text-emerald-800'
                                                                : 'bg-sky-100 text-sky-800'
                                                                }`}
                                                        >
                                                            {food.source}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-600 mt-0.5">
                                                        <strong className="text-slate-900">{food.carbs100g}g glucides</strong>{' '}
                                                        (dont {food.sugars100g}g sucres) pour 100g
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => addFoodToPlate(food)}
                                                className="bg-teal-700 hover:bg-teal-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <Plus className="w-4 h-4" /> Ajouter
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>

                        <div className="lg:col-span-5 space-y-6">
                            <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                                <div className="flex items-center justify-between mb-3">
                                    <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                                        <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 text-xs font-extrabold flex items-center justify-center">
                                            3
                                        </span>
                                        Mon assiette du repas ({plate.length})
                                    </h2>
                                    {plate.length > 0 && (
                                        <button
                                            onClick={() => setPlate([])}
                                            className="text-xs text-slate-500 hover:text-red-600 font-medium cursor-pointer"
                                        >
                                            Vider l'assiette
                                        </button>
                                    )}
                                </div>

                                {plate.length === 0 ? (
                                    <p className="text-sm text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 mb-5">
                                        Votre assiette est vide. Ajoutez des aliments depuis la recherche.
                                    </p>
                                ) : (
                                    <div className="space-y-2.5 mb-5">
                                        {plate.map((item) => {
                                            const itemCarbs = ((item.carbs100g * item.grams) / 100).toFixed(1);
                                            const itemSugars = ((item.sugars100g * item.grams) / 100).toFixed(1);
                                            return (
                                                <div
                                                    key={item.id}
                                                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                                                >
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                                                        <p className="text-xs text-teal-800 font-medium">
                                                            {itemCarbs} g glucides • {itemSugars} g sucres
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="2000"
                                                            value={item.grams}
                                                            onChange={(e) => updateFoodGrams(item.id, e.target.value)}
                                                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm text-right font-bold bg-white"
                                                        />
                                                        <span className="text-xs font-semibold text-slate-500">g</span>
                                                        <button
                                                            onClick={() => removeFood(item.id)}
                                                            className="p-1.5 text-red-600 hover:bg-red-100 rounded-lg cursor-pointer"
                                                            aria-label="Retirer l'aliment"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                <div className="rounded-2xl bg-gradient-to-br from-teal-900 to-emerald-950 text-white p-5 space-y-3 shadow-md">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-teal-200">Total Glucides :</span>
                                        <span className="font-extrabold text-base">{bolusResult.totalCarbs} g</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-teal-200">Dont Sucres :</span>
                                        <span className="font-bold">{bolusResult.totalSugars} g</span>
                                    </div>
                                    <hr className="border-teal-700/80" />
                                    <div className="flex justify-between text-xs text-teal-200">
                                        <span>Bolus alimentaire (repas) :</span>
                                        <span className="font-semibold">{bolusResult.foodBolus} U</span>
                                    </div>
                                    <div className="flex justify-between text-xs text-teal-200">
                                        <span>Bolus de correction (glycémie) :</span>
                                        <span className="font-semibold">
                                            {bolusResult.correctionBolus >= 0
                                                ? `+${bolusResult.correctionBolus}`
                                                : bolusResult.correctionBolus}{' '}
                                            U
                                        </span>
                                    </div>
                                    <div className="pt-2 flex items-center justify-between border-t border-teal-700/80">
                                        <span className="text-base font-bold">Dose estimée :</span>
                                        <span className="text-3xl font-black text-amber-300">
                                            {bolusResult.recommendedUnits} U
                                        </span>
                                    </div>

                                    <button
                                        onClick={saveMealToJournal}
                                        disabled={plate.length === 0}
                                        className="w-full mt-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-extrabold py-3 rounded-xl text-sm flex items-center justify-center gap-2 transition shadow cursor-pointer"
                                    >
                                        <Save className="w-4 h-4" />
                                        Enregistrer ce repas dans mon journal
                                    </button>
                                </div>
                            </section>
                        </div>
                    </div>
                )}

                {activeTab === 'journal' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-xs font-semibold text-slate-500 uppercase">Glycémie Moyenne</p>
                                <p className="text-2xl font-extrabold text-teal-800 mt-1">{avgGlycemia} g/L</p>
                            </div>
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-xs font-semibold text-slate-500 uppercase">Glucides / Repas</p>
                                <p className="text-2xl font-extrabold text-slate-900 mt-1">{avgCarbs} g</p>
                            </div>
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-xs font-semibold text-slate-500 uppercase">
                                    Total Insuline Journalisée
                                </p>
                                <p className="text-2xl font-extrabold text-amber-600 mt-1">{totalInsulin} U</p>
                            </div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                                <h2 className="text-lg font-bold text-slate-800">
                                    Courbe Glycémique & Historique des Repas
                                </h2>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => exportJournalCSV(journal)}
                                        className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                                    >
                                        <Download className="w-4 h-4" /> Exporter CSV
                                    </button>
                                    <button
                                        onClick={() => exportJournalPDF(journal, ratios)}
                                        className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                                    >
                                        <FileText className="w-4 h-4" /> Rapport PDF Médecin
                                    </button>
                                </div>
                            </div>

                            <div className="h-64 mb-6">
                                <Line
                                    data={chartData}
                                    options={{ responsive: true, maintainAspectRatio: false }}
                                />
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                                            <th className="p-3">Date / Heure</th>
                                            <th className="p-3">Moment</th>
                                            <th className="p-3">Glycémie</th>
                                            <th className="p-3">Glucides</th>
                                            <th className="p-3">Sucres</th>
                                            <th className="p-3">Bolus</th>
                                            <th className="p-3">Composition</th>
                                            <th className="p-3 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {journal.map((entry) => (
                                            <tr key={entry.id} className="border-b border-slate-100 hover:bg-slate-50">
                                                <td className="p-3 font-medium whitespace-nowrap">{entry.date}</td>
                                                <td className="p-3 capitalize">{entry.moment}</td>
                                                <td className="p-3">
                                                    <span
                                                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getGlycemiaBadge(
                                                            entry.glycemia
                                                        )}`}
                                                    >
                                                        {entry.glycemia} g/L
                                                    </span>
                                                </td>
                                                <td className="p-3 font-semibold">{entry.carbs} g</td>
                                                <td className="p-3">{entry.sugars} g</td>
                                                <td className="p-3 font-extrabold text-amber-700">{entry.insulin} U</td>
                                                <td className="p-3 text-xs text-slate-600">{entry.itemsSummary}</td>
                                                <td className="p-3 text-right">
                                                    <button
                                                        onClick={() => deleteJournalEntry(entry.id)}
                                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                                        title="Supprimer cette entrée"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'pharmacies' && (
                    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-bold text-slate-800">
                                    Carte d’urgence — Pharmacies à proximité (rayon 2 km)
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Propulsé par API Adresse (data.gouv.fr), Overpass API & OpenStreetMap
                                </p>
                            </div>
                            <button
                                onClick={handleGeolocate}
                                className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                            >
                                <MapPin className="w-4 h-4" /> Me géolocaliser (GPS)
                            </button>
                        </div>

                        <form onSubmit={handleAddressSubmit} className="flex gap-2">
                            <input
                                type="text"
                                value={addressInput}
                                onChange={(e) => setAddressInput(e.target.value)}
                                placeholder="Saisir une adresse (ex: 6 rue Edouard Vaillant, Saint-Denis)"
                                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                            <button
                                type="submit"
                                disabled={loadingMap}
                                className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer"
                            >
                                {loadingMap ? 'Recherche...' : 'Localiser'}
                            </button>
                        </form>

                        {mapError && <p className="text-sm text-red-600">{mapError}</p>}

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            <div className="lg:col-span-5 space-y-2.5 max-h-96 overflow-y-auto pr-1">
                                {pharmacies.length === 0 && !loadingMap && (
                                    <p className="text-sm text-slate-500">Aucune pharmacie trouvée dans ce rayon.</p>
                                )}
                                {pharmacies.map((ph) => (
                                    <div
                                        key={ph.id}
                                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-teal-400 transition"
                                    >
                                        <div className="flex justify-between items-start gap-2">
                                            <h3 className="font-bold text-sm text-teal-900">{ph.name}</h3>
                                            <span className="text-xs font-extrabold bg-teal-100 text-teal-800 px-2.5 py-0.5 rounded-full shrink-0">
                                                {ph.distance} m
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600 mt-1">{ph.address}</p>
                                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                                            <span className="text-xs text-slate-500">Tél : {ph.phone}</span>
                                            <a
                                                href={`https://www.openstreetmap.org/directions?from=${coords.lat},${coords.lon}&to=${ph.lat},${ph.lon}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-xs font-bold text-teal-700 hover:underline flex items-center gap-1"
                                            >
                                                <Navigation className="w-3.5 h-3.5" /> Itinéraire
                                            </a>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="lg:col-span-7">
                                <div
                                    ref={mapContainerRef}
                                    className="w-full h-96 rounded-2xl border border-slate-300 z-0"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'settings' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-lg font-bold text-slate-800">
                                    Mes Ratios Personnels d’Insuline
                                </h2>
                                <button
                                    onClick={() => {
                                        setRatios(DEFAULT_RATIOS);
                                        notify('Ratios réinitialisés aux valeurs par défaut.');
                                    }}
                                    className="text-xs text-teal-700 hover:underline font-semibold cursor-pointer"
                                >
                                    Réinitialiser
                                </button>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                {[
                                    { key: 'matin', label: 'Ratio Matin (g glucides / 1U)' },
                                    { key: 'midi', label: 'Ratio Midi (g glucides / 1U)' },
                                    { key: 'soir', label: 'Ratio Soir (g glucides / 1U)' },
                                    { key: 'collation', label: 'Ratio Collation (g / 1U)' },
                                    { key: 'targetGlycemia', label: 'Glycémie Cible (g/L)' },
                                    { key: 'sensitivityFactor', label: 'Sensibilité (g/L par 1U)' },
                                ].map((field) => (
                                    <div key={field.key}>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                                            {field.label}
                                        </label>
                                        <input
                                            type="number"
                                            step="0.05"
                                            value={ratios[field.key]}
                                            onChange={(e) =>
                                                setRatios({ ...ratios, [field.key]: Number(e.target.value) })
                                            }
                                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                                        />
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                            <div className="flex items-center gap-2">
                                <Pill className="w-5 h-5 text-teal-700" />
                                <h2 className="text-lg font-bold text-slate-800">
                                    Fiches Médicaments Insuline (API OpenFDA)
                                </h2>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {[
                                    { id: 'insulin lispro', label: 'Insuline Lispro (Humalog)' },
                                    { id: 'insulin aspart', label: 'Insuline Asparte (NovoRapid)' },
                                    { id: 'insulin glargine', label: 'Insuline Glargine (Lantus)' },
                                ].map((drug) => (
                                    <button
                                        key={drug.id}
                                        onClick={() => handleFdaLookup(drug.id)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${selectedInsulin === drug.id
                                            ? 'bg-teal-700 text-white border-teal-700'
                                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                                            }`}
                                    >
                                        {drug.label}
                                    </button>
                                ))}
                            </div>

                            {loadingFda && <p className="text-sm text-slate-500">Chargement OpenFDA...</p>}
                            {fdaError && <p className="text-sm text-red-600">{fdaError}</p>}
                            {fdaData && !loadingFda && (
                                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs leading-relaxed">
                                    <p className="font-extrabold text-sm text-teal-900">
                                        {fdaData.brandName} ({fdaData.genericName})
                                    </p>
                                    <p>
                                        <strong>Indications :</strong> {fdaData.indications}...
                                    </p>
                                    <p className="text-amber-950 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                                        <strong>Précautions :</strong> {fdaData.warnings}...
                                    </p>
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </main>
        </div>
    );
}