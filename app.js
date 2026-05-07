// --- Variables d'état globales ---
let currentCarbs = 0;
let currentFoods = [];
let userSettings = {
    ratio: 10,       // 1 Unité pour 10g de glucides
    target: 100,     // Glycémie cible (mg/dL)
    sensitivity: 40, // 1 Unité baisse la glycémie de 40 mg/dL
    dbSource: 'both' // 'both' ou 'personal'
};

// --- Initialisation ---
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    loadHistory();
    initNavigation();
    initCalculatorInputs();
});

// --- Navigation ---
function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.view');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            // Retirer l'état actif de tous
            navItems.forEach(nav => nav.classList.remove('active'));
            views.forEach(view => view.classList.remove('active'));

            // Ajouter l'état actif à la cible
            item.classList.add('active');
            const targetId = item.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');
        });
    });
}

// --- Paramètres (Settings) ---
function loadSettings() {
    const saved = localStorage.getItem('glucicheck_settings');
    if (saved) {
        const parsed = JSON.parse(saved);
        userSettings = { ...userSettings, ...parsed }; // Fusionne pour garder la valeur par défaut de dbSource si absent
        document.getElementById('setting-ratio').value = userSettings.ratio;
        document.getElementById('setting-target').value = userSettings.target;
        document.getElementById('setting-sensitivity').value = userSettings.sensitivity;
        if(userSettings.dbSource) document.getElementById('setting-db-source').value = userSettings.dbSource;
    }

    document.getElementById('save-settings-btn').addEventListener('click', () => {
        userSettings.ratio = parseFloat(document.getElementById('setting-ratio').value) || 10;
        userSettings.target = parseFloat(document.getElementById('setting-target').value) || 100;
        userSettings.sensitivity = parseFloat(document.getElementById('setting-sensitivity').value) || 40;
        
        localStorage.setItem('glucicheck_settings', JSON.stringify(userSettings));
        
        const msg = document.getElementById('settings-msg');
        msg.classList.remove('hidden');
        setTimeout(() => msg.classList.add('hidden'), 3000);
        
        calculateBolus(); // Recalculer si on était sur la page calcul
    });

    document.getElementById('setting-db-source').addEventListener('change', (e) => {
        userSettings.dbSource = e.target.value;
        localStorage.setItem('glucicheck_settings', JSON.stringify(userSettings));
    });

    loadPersonalDbList();
    initPersonalDbManager();
}

// --- Calculateur & Inputs ---
function initCalculatorInputs() {
    const cameraInput = document.getElementById('camera-input');
    const voiceBtn = document.getElementById('voice-btn');
    const manualBtn = document.getElementById('manual-btn');
    const currentBgInput = document.getElementById('current-bg');
    const saveMealBtn = document.getElementById('save-meal-btn');
    const modal = document.getElementById('add-food-modal');

    // 1. Caméra (TensorFlow.js AI)
    cameraInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            analyzeImageWithAI(e.target.files[0]);
        }
    });

    // 2. Dictée Vocale (Web Speech API)
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = 'fr-FR';
        
        voiceBtn.addEventListener('click', () => {
            voiceBtn.innerHTML = '<i class="fa-solid fa-microphone-lines fa-fade"></i> Écoute...';
            recognition.start();
        });

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            simulateAIAnalysis('voix', transcript);
            voiceBtn.innerHTML = '<i class="fa-solid fa-microphone"></i> Dicter';
        };

        recognition.onerror = () => {
            alert("Erreur de reconnaissance vocale.");
            voiceBtn.innerHTML = '<i class="fa-solid fa-microphone"></i> Dicter';
        };
    } else {
        voiceBtn.addEventListener('click', () => alert("La dictée vocale n'est pas supportée."));
    }

    // 3. Ajout Manuel (Modale avancée, Slider, Autocomplétion Custom)
    // Support de l'ancien ID (manual-name) en cas de cache agressif de l'HTML par Safari
    const nameInput = document.getElementById('food-search-input') || document.getElementById('manual-name');
    const weightInput = document.getElementById('manual-weight');
    const weightDisplay = document.getElementById('weight-display');
    const carbsInput = document.getElementById('manual-carbs100');
    const autocompleteList = document.getElementById('autocomplete-list');
    const lockMsg = document.getElementById('carbs-locked-msg');
    const totalPreview = document.getElementById('manual-total-preview');

    // Force les attributs anti-iOS au cas où l'HTML soit mis en cache
    if (nameInput) {
        nameInput.type = 'search'; // Le type search désactive l'autofill de contact sur Safari iOS
        nameInput.setAttribute('autocomplete', 'off');
        nameInput.setAttribute('autocorrect', 'off');
        nameInput.setAttribute('autocapitalize', 'none');
        nameInput.setAttribute('spellcheck', 'false');
        nameInput.setAttribute('data-form-type', 'other');
    }
    
    // Récupérer la base personnelle depuis localStorage
    const getPersonalDb = () => JSON.parse(localStorage.getItem('glucicheck_personal_db') || '[]');

    function updateManualPreview() {
        const weight = parseFloat(weightInput.value) || 0;
        const carbs100 = parseFloat(carbsInput.value) || 0;
        totalPreview.textContent = ((weight * carbs100) / 100).toFixed(1) + ' g';
    }

    // Mettre à jour l'affichage du slider et du total
    weightInput.addEventListener('input', (e) => {
        weightDisplay.textContent = e.target.value + ' g';
        updateManualPreview();
    });
    
    // Mettre à jour le total si on tape des glucides
    carbsInput.addEventListener('input', updateManualPreview);

    // Autocomplétion
    nameInput.addEventListener('focus', renderAutocomplete);
    nameInput.addEventListener('input', function() {
        unlockCarbs(); // Déverrouiller systématiquement dès qu'on tape au clavier
        renderAutocomplete.call(this);
    });

    function renderAutocomplete() {
        try {
            const val = nameInput.value || '';
            autocompleteList.innerHTML = '';
            
            // On force le style pour écraser le CSS si besoin (position relative pour pousser le contenu)
            autocompleteList.style.position = 'relative';
            autocompleteList.style.maxHeight = '180px';
            autocompleteList.style.boxShadow = 'none';
            autocompleteList.style.border = '1px solid var(--border-color)';
            autocompleteList.style.borderRadius = '8px';
            autocompleteList.style.marginTop = '5px';
            autocompleteList.style.zIndex = '9999';
            
            autocompleteList.classList.remove('hidden');
            
            // 1. Chercher dans Ciqual (si activé)
            let ciqualFoods = [];
            if (!userSettings.dbSource || userSettings.dbSource === 'both') {
                ciqualFoods = typeof getAllCiqualFoods === 'function' ? getAllCiqualFoods() : [];
            }
            // 2. Chercher dans la base perso
            const personalFoods = getPersonalDb();
            
            const allFoods = [...ciqualFoods, ...personalFoods].filter(f => f && f.name);
            
            let matches = 0;
            allFoods.forEach(food => {
                if (!val || food.name.toLowerCase().includes(val.toLowerCase())) {
                    matches++;
                    const div = document.createElement('div');
                    div.style.padding = '12px';
                    div.style.borderBottom = '1px solid #eee';
                    div.innerHTML = `<strong>${food.name}</strong> <em style="color:#666">(${food.carbs100g}g/100g)</em>`;
                    
                    // mousedown pour contrer le blur
                    div.addEventListener('mousedown', (e) => {
                        e.preventDefault();
                        nameInput.value = food.name;
                        carbsInput.value = food.carbs100g;
                        lockCarbs();
                        autocompleteList.innerHTML = '';
                        autocompleteList.classList.add('hidden');
                        updateManualPreview();
                    });
                    autocompleteList.appendChild(div);
                }
            });
            
            if(matches === 0) {
                if(val) unlockCarbs();
                autocompleteList.classList.add('hidden');
            }
        } catch(e) {
            console.error("Erreur Autocomplete:", e);
        }
    }
    
    // Cacher l'autocomplétion si clic ailleurs
    document.addEventListener('click', (e) => {
        if(e.target.id !== 'food-search-input' && e.target.id !== 'manual-name') {
            if(autocompleteList) autocompleteList.classList.add('hidden');
        }
    });

    function lockCarbs() {
        carbsInput.setAttribute('disabled', 'true');
        carbsInput.style.backgroundColor = 'var(--bg-color)';
        lockMsg.classList.remove('hidden');
    }
    
    function unlockCarbs() {
        carbsInput.removeAttribute('disabled');
        carbsInput.style.backgroundColor = 'transparent';
        lockMsg.classList.add('hidden');
    }

    manualBtn.addEventListener('click', () => {
        modal.classList.remove('hidden');
        nameInput.value = '';
        carbsInput.value = '';
        weightInput.value = '0';
        weightDisplay.textContent = '0 g';
        unlockCarbs();
        updateManualPreview();
    });
    
    document.getElementById('cancel-manual-btn').addEventListener('click', () => modal.classList.add('hidden'));
    
    document.getElementById('confirm-manual-btn').addEventListener('click', () => {
        const name = nameInput.value;
        const weight = parseFloat(weightInput.value) || 0;
        const carbs100 = parseFloat(carbsInput.value) || 0;
        
        if (name && weight > 0) {
            // Si c'est un aliment inconnu (champ non verrouillé)
            if (!carbsInput.hasAttribute('disabled')) {
                const saveToDb = confirm(`"${name}" est inconnu. Voulez-vous l'ajouter à votre base de données personnelle pour la prochaine fois ?`);
                if (saveToDb) {
                    const personalDb = getPersonalDb();
                    // Vérifier s'il n'existe pas déjà
                    if (!personalDb.find(f => f.name.toLowerCase() === name.toLowerCase())) {
                        personalDb.push({ name: name, carbs100g: carbs100 });
                        localStorage.setItem('glucicheck_personal_db', JSON.stringify(personalDb));
                    }
                }
            }

            currentFoods.push({
                id: Date.now(),
                name: name,
                weight: weight,
                carbsPer100g: carbs100,
                carbs: (weight * carbs100) / 100
            });
            updateFoodList();
            modal.classList.add('hidden');
        } else {
            alert("Veuillez remplir le nom et avoir un poids supérieur à 0.");
        }
    });

    // 4. Glycémie Actuelle
    currentBgInput.addEventListener('input', calculateBolus);

    // 5. Sauvegarder Repas
    saveMealBtn.addEventListener('click', saveMealToHistory);
}

// --- TensorFlow.js AI Image Recognition ---
let mobilenetModel = null;

// Charger le modèle discrètement en arrière-plan
if (typeof mobilenet !== 'undefined') {
    mobilenet.load().then(model => {
        mobilenetModel = model;
        console.log("Modèle d'IA chargé !");
    });
}

async function analyzeImageWithAI(file) {
    const loader = document.getElementById('ai-loader');
    loader.classList.remove('hidden');
    loader.querySelector('p').textContent = "L'IA analyse votre photo...";

    if (!mobilenetModel) {
        alert("Le modèle d'IA est encore en cours de téléchargement (env. 2Mo). Veuillez patienter quelques secondes.");
        loader.classList.add('hidden');
        return;
    }

    try {
        // Créer un élément image pour lire le fichier
        const img = document.createElement('img');
        const reader = new FileReader();
        
        reader.onload = async (e) => {
            img.src = e.target.result;
            img.onload = async () => {
                // Classer l'image via TensorFlow
                const predictions = await mobilenetModel.classify(img);
                console.log("Prédictions de l'IA :", predictions);
                
                // Prendre le nom du meilleur résultat (en anglais)
                const bestMatch = predictions[0].className.split(',')[0]; 
                
                // Chercher dans notre base Ciqual (ciqual_db.js)
                const foodData = searchCiqual(bestMatch);
                
                // L'IA ne connaît pas le poids sur une photo 2D, on met 150g par défaut
                const estimatedWeight = 150; 
                
                currentFoods.push({
                    id: Date.now(),
                    name: foodData.name + " (Auto)",
                    weight: estimatedWeight,
                    carbsPer100g: foodData.carbs100g,
                    carbs: (estimatedWeight * foodData.carbs100g) / 100
                });
                
                updateFoodList();
                loader.classList.add('hidden');
            };
        };
        reader.readAsDataURL(file);
    } catch (error) {
        console.error(error);
        alert("Erreur lors de l'analyse.");
        loader.classList.add('hidden');
    }
}

// --- Simulation Vocale ---
function simulateAIAnalysis(type, text = "") {
    const loader = document.getElementById('ai-loader');
    loader.classList.remove('hidden');
    loader.querySelector('p').textContent = "Analyse de la dictée...";

    setTimeout(() => {
        loader.classList.add('hidden');
        
        let newFoods = [];
        if (type === 'voix') {
            // Recherche simple des mots dans la base Ciqual
            const foodData = searchCiqual(text);
            newFoods = [
                { id: Date.now(), name: "Vocale: " + foodData.name, weight: 150, carbsPer100g: foodData.carbs100g, carbs: (150 * foodData.carbs100g)/100 }
            ];
        }

        currentFoods = currentFoods.concat(newFoods);
        updateFoodList();
        
    }, 1500);
}

function updateFoodList() {
    const listEl = document.getElementById('food-list');
    listEl.innerHTML = '';
    currentCarbs = 0;

    if (currentFoods.length === 0) {
        listEl.classList.add('hidden');
    } else {
        listEl.classList.remove('hidden');
        currentFoods.forEach(food => {
            currentCarbs += food.carbs;
            listEl.innerHTML += `
                <div class="food-item">
                    <div class="food-info">
                        <span class="food-name">${food.name}</span>
                        <div class="food-details">
                            ${food.weight}g • ${food.carbsPer100g}g/100g
                        </div>
                    </div>
                    <strong class="food-carbs">${food.carbs.toFixed(1)}g</strong>
                    <button class="btn-icon" onclick="removeFood(${food.id})">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            `;
        });
    }

    document.getElementById('total-carbs-val').textContent = currentCarbs.toFixed(1) + ' g';
    calculateBolus();
}

// Fonction globale pour supprimer appelée par le onclick
window.removeFood = function(id) {
    currentFoods = currentFoods.filter(f => f.id !== id);
    updateFoodList();
};

// --- Calcul du Bolus ---
function calculateBolus() {
    const bgInput = document.getElementById('current-bg').value;
    const currentBg = parseFloat(bgInput);
    
    let bolus = 0;

    // 1. Bolus Alimentaire (Glucides / Ratio)
    if (currentCarbs > 0 && userSettings.ratio > 0) {
        bolus += currentCarbs / userSettings.ratio;
    }

    // 2. Bolus de Correction ((Actuelle - Cible) / Sensibilité)
    if (!isNaN(currentBg) && userSettings.sensitivity > 0) {
        const correction = (currentBg - userSettings.target) / userSettings.sensitivity;
        // On ne corrige que si on est au-dessus de la cible, ou on soustrait si on est en hypo (attention en vrai on mangerait du sucre)
        bolus += correction; 
    }

    // Ne pas afficher de bolus négatif
    bolus = Math.max(0, bolus);

    document.getElementById('suggested-bolus').textContent = bolus.toFixed(1);

    // Activer le bouton de sauvegarde si un bolus est calculé
    document.getElementById('save-meal-btn').disabled = (bolus === 0 && currentCarbs === 0);
}

// --- Historique & Sauvegarde ---
function saveMealToHistory() {
    const bg = document.getElementById('current-bg').value || "Non mesurée";
    const bolus = document.getElementById('suggested-bolus').textContent;
    
    const meal = {
        id: Date.now(),
        date: new Date().toLocaleString('fr-FR'),
        foodsArray: [...currentFoods], // Sauvegarde du tableau complet pour édition future
        foodsStr: currentFoods.map(f => f.name).join(', '),
        carbs: currentCarbs,
        bg: bg,
        bolus: bolus
    };

    let history = JSON.parse(localStorage.getItem('glucicheck_history') || '[]');
    history.unshift(meal); // Ajouter au début
    localStorage.setItem('glucicheck_history', JSON.stringify(history));

    // Réinitialiser le calculateur
    currentFoods = [];
    document.getElementById('current-bg').value = '';
    updateFoodList();
    
    // Aller à l'historique
    document.querySelector('[data-target="view-history"]').click();
    loadHistory();
}

function loadHistory() {
    const historyList = document.getElementById('history-list');
    const history = JSON.parse(localStorage.getItem('glucicheck_history') || '[]');

    if (history.length === 0) {
        historyList.innerHTML = '<p class="empty-state">Aucun repas sauvegardé pour le moment.</p>';
        return;
    }

    historyList.innerHTML = '';
    history.forEach(meal => {
        historyList.innerHTML += `
            <div class="history-item">
                <div class="history-header">
                    <span>${meal.date}</span>
                    <span>Glycémie: ${meal.bg}</span>
                </div>
                <div class="history-body">
                    <div class="history-foods">
                        <strong>${parseFloat(meal.carbs).toFixed(1)}g</strong> - ${meal.foodsStr || meal.foods || 'Repas générique'}
                    </div>
                    <div class="history-bolus">${meal.bolus} U</div>
                </div>
                <div class="history-actions">
                    <button class="btn btn-small" onclick="editHistoryMeal(${meal.id})"><i class="fa-solid fa-pen"></i> Modifier</button>
                    <button class="btn btn-small" style="color:var(--danger-color); border-color:var(--danger-color)" onclick="deleteHistoryMeal(${meal.id})"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `;
    });

    document.getElementById('export-btn').onclick = exportCSV;
}

// Fonction globale pour supprimer un repas
window.deleteHistoryMeal = function(id) {
    if(confirm("Supprimer ce repas de l'historique ?")) {
        let history = JSON.parse(localStorage.getItem('glucicheck_history') || '[]');
        history = history.filter(m => m.id !== id);
        localStorage.setItem('glucicheck_history', JSON.stringify(history));
        loadHistory();
    }
};

// Fonction globale pour modifier un repas (le recharge dans le calculateur)
window.editHistoryMeal = function(id) {
    let history = JSON.parse(localStorage.getItem('glucicheck_history') || '[]');
    const meal = history.find(m => m.id === id);
    
    if (meal) {
        // Recharger les aliments (si disponibles)
        if (meal.foodsArray) {
            currentFoods = meal.foodsArray;
        } else {
            // Rétrocompatibilité avec les vieux repas (sans foodsArray)
            currentFoods = [{ id: Date.now(), name: meal.foods || "Repas générique", weight: 0, carbsPer100g: 0, carbs: meal.carbs }];
        }
        
        // Recharger la glycémie
        if (meal.bg !== "Non mesurée") {
            document.getElementById('current-bg').value = meal.bg;
        } else {
            document.getElementById('current-bg').value = '';
        }

        // Supprimer l'ancien repas de l'historique
        history = history.filter(m => m.id !== id);
        localStorage.setItem('glucicheck_history', JSON.stringify(history));
        
        // Mettre à jour l'UI
        updateFoodList();
        
        // Basculer sur l'onglet Calculs
        document.querySelector('[data-target="view-calc"]').click();
        
        // L'alerte a été supprimée selon la demande
    }
};

// --- Exportation CSV ---
function exportCSV() {
    const history = JSON.parse(localStorage.getItem('glucicheck_history') || '[]');
    if (history.length === 0) return alert("Rien à exporter.");

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Date,Aliments,Glucides (g),Glycémie,Bolus (U)\n";

    history.forEach(meal => {
        const row = `"${meal.date}","${meal.foods}",${meal.carbs},${meal.bg},${meal.bolus}`;
        csvContent += row + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "glucicheck_historique.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// --- Gestionnaire de Base Personnelle ---
function loadPersonalDbList() {
    const dbList = document.getElementById('personal-db-list');
    if (!dbList) return;
    
    const db = JSON.parse(localStorage.getItem('glucicheck_personal_db') || '[]');

    if (db.length === 0) {
        dbList.innerHTML = '<p class="empty-state">Votre base est vide.</p>';
        return;
    }

    dbList.innerHTML = '';
    db.forEach((food, index) => {
        dbList.innerHTML += `
            <div class="history-item" style="padding: 10px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <strong>${food.name}</strong> <br>
                    <small class="text-muted">${food.carbs100g}g / 100g</small>
                </div>
                <button class="btn btn-small" style="color:var(--danger-color); border-color:var(--danger-color); padding: 5px;" onclick="deletePersonalFood(${index})"><i class="fa-solid fa-trash"></i></button>
            </div>
        `;
    });
}

window.deletePersonalFood = function(index) {
    if(confirm("Supprimer cet aliment de votre base ?")) {
        let db = JSON.parse(localStorage.getItem('glucicheck_personal_db') || '[]');
        db.splice(index, 1);
        localStorage.setItem('glucicheck_personal_db', JSON.stringify(db));
        loadPersonalDbList();
    }
};

function initPersonalDbManager() {
    // Export
    document.getElementById('export-db-btn').addEventListener('click', () => {
        const db = localStorage.getItem('glucicheck_personal_db') || '[]';
        const blob = new Blob([db], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "glucicheck_base_perso.json";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });

    // Import
    document.getElementById('import-db-input').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const importedDb = JSON.parse(event.target.result);
                if (Array.isArray(importedDb)) {
                    let currentDb = JSON.parse(localStorage.getItem('glucicheck_personal_db') || '[]');
                    // Fusionner sans doublons (basé sur le nom)
                    importedDb.forEach(importedItem => {
                        if (!currentDb.find(item => item.name.toLowerCase() === importedItem.name.toLowerCase())) {
                            currentDb.push(importedItem);
                        }
                    });
                    localStorage.setItem('glucicheck_personal_db', JSON.stringify(currentDb));
                    loadPersonalDbList();
                    alert("Base personnelle importée avec succès !");
                } else {
                    alert("Le fichier ne contient pas une base valide.");
                }
            } catch (err) {
                alert("Erreur de lecture du fichier JSON.");
            }
        };
        reader.readAsText(file);
    });

    // Print
    document.getElementById('print-db-btn').addEventListener('click', () => {
        const db = JSON.parse(localStorage.getItem('glucicheck_personal_db') || '[]');
        let printWin = window.open('', '', 'width=800,height=600');
        if (!printWin) {
            alert("Veuillez autoriser les fenêtres pop-up pour imprimer.");
            return;
        }
        printWin.document.write('<html><head><title>Base Personnelle GluciCheck</title>');
        printWin.document.write('<style>body { font-family: sans-serif; padding: 20px; } table { width: 100%; border-collapse: collapse; margin-top:20px; } th, td { padding: 8px; border-bottom: 1px solid #ddd; text-align: left; } th { background-color: #f2f2f2; }</style>');
        printWin.document.write('</head><body>');
        printWin.document.write('<h2>Ma Base Alimentaire Personnelle</h2>');
        if(db.length === 0) {
            printWin.document.write('<p>Votre base est vide.</p>');
        } else {
            printWin.document.write('<table><tr><th>Aliment</th><th>Glucides / 100g</th></tr>');
            db.forEach(food => {
                printWin.document.write(`<tr><td>${food.name}</td><td>${food.carbs100g} g</td></tr>`);
            });
            printWin.document.write('</table>');
        }
        printWin.document.write('</body></html>');
        printWin.document.close();
        // Délai pour laisser le DOM se charger avant impression
        setTimeout(() => printWin.print(), 500);
    });
}
