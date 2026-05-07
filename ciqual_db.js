// Base de données Ciqual allégée (Mock) pour le prototype
// Contient le mapping depuis l'anglais (MobileNet) vers le Français (Ciqual)
const ciqualDB = {
    // Fruits
    "apple": { name: "Pomme crue", carbs100g: 11.6 },
    "banana": { name: "Banane", carbs100g: 19.7 },
    "orange": { name: "Orange", carbs100g: 8.3 },
    "mandarin": { name: "Mandarine / Clémentine", carbs100g: 9.2 },
    "strawberry": { name: "Fraise", carbs100g: 4.0 },
    "lemon": { name: "Citron", carbs100g: 2.5 },
    "pineapple": { name: "Ananas", carbs100g: 11.0 },
    "avocado": { name: "Avocat", carbs100g: 3.7 }, // Guacamole, Avocado
    "guacamole": { name: "Avocat", carbs100g: 3.7 },
    "grape": { name: "Raisin", carbs100g: 16.0 },
    "pear": { name: "Poire", carbs100g: 11.0 },
    
    // Légumes & Féculents
    "potato": { name: "Pomme de terre (cuite)", carbs100g: 16.7 },
    "french fries": { name: "Frites", carbs100g: 38.0 },
    "carrot": { name: "Carotte", carbs100g: 5.2 },
    "broccoli": { name: "Brocoli", carbs100g: 3.1 },
    "corn": { name: "Maïs", carbs100g: 16.0 },
    "rice": { name: "Riz (cuit)", carbs100g: 28.0 }, // Rice
    "pasta": { name: "Pâtes (cuites)", carbs100g: 30.0 },
    "lentils": { name: "Lentilles (cuites)", carbs100g: 12.0 },
    "tomato": { name: "Tomate", carbs100g: 2.6 },
    
    // Plats & Fast Food
    "pizza": { name: "Pizza (moyenne)", carbs100g: 28.0 },
    "hamburger": { name: "Hamburger", carbs100g: 24.0 },
    "cheeseburger": { name: "Hamburger", carbs100g: 24.0 },
    "hotdog": { name: "Hot-dog", carbs100g: 18.0 },
    "sandwich": { name: "Sandwich baguette", carbs100g: 27.0 },
    
    // Petit-déjeuner & Pains
    "bread": { name: "Pain blanc / Baguette", carbs100g: 50.0 },
    "french loaf": { name: "Pain blanc / Baguette", carbs100g: 50.0 }, // Souvent détecté par MobileNet
    "bagel": { name: "Bagel", carbs100g: 48.0 },
    "croissant": { name: "Croissant", carbs100g: 45.0 },
    "pretzel": { name: "Bretzel", carbs100g: 65.0 },
    "cereal": { name: "Céréales petit-déjeuner", carbs100g: 75.0 },
    
    // Viandes, Volailles & Poissons (0 glucides)
    "meat": { name: "Viande rouge", carbs100g: 0.0 },
    "steak": { name: "Steak de bœuf", carbs100g: 0.0 },
    "chicken": { name: "Poulet", carbs100g: 0.0 },
    "pork": { name: "Porc", carbs100g: 0.0 },
    "fish": { name: "Poisson", carbs100g: 0.0 },
    "salmon": { name: "Saumon", carbs100g: 0.0 },
    "egg": { name: "Oeuf", carbs100g: 0.3 },
    
    // Laitages
    "cheese": { name: "Fromage", carbs100g: 1.0 },
    "yogurt": { name: "Yaourt nature", carbs100g: 4.5 },
    "milk": { name: "Lait", carbs100g: 4.8 },
    
    // Divers & Snacks
    "coffee": { name: "Café (sans sucre)", carbs100g: 0.0 },
    "tea": { name: "Thé", carbs100g: 0.0 },
    "chocolate": { name: "Chocolat au lait", carbs100g: 55.0 },
    "icecream": { name: "Crème glacée", carbs100g: 24.0 },
    "cake": { name: "Gâteau au chocolat", carbs100g: 45.0 },
    "cookie": { name: "Biscuit / Cookie", carbs100g: 60.0 }
};

// Fonction de recherche simulée
function searchCiqual(englishTerm) {
    const term = englishTerm.toLowerCase();
    
    // Si correspondance directe
    if (ciqualDB[term]) return ciqualDB[term];
    
    // Sinon recherche par mots clés dans les clés
    for (const key in ciqualDB) {
        if (term.includes(key) || key.includes(term)) {
            return ciqualDB[key];
        }
    }
    
    // Si rien n'est trouvé
    return { name: "Aliment inconnu (" + englishTerm + ")", carbs100g: 15.0 }; // Valeur par défaut
}

// Fonction pour récupérer tous les aliments (pour l'autocomplétion)
function getAllCiqualFoods() {
    const foods = [];
    for (const key in ciqualDB) {
        foods.push(ciqualDB[key]);
    }
    return foods;
}

// Fonction pour chercher par nom français (depuis l'ajout manuel)
function searchCiqualByFrenchName(frenchName) {
    for (const key in ciqualDB) {
        if (ciqualDB[key].name === frenchName) {
            return ciqualDB[key];
        }
    }
    return null;
}
