// Reuses the existing Prisma 7 client + dotenv setup from Step 3.
// Note the `.js` extension because `package.json` uses `"type": "module"`.
import { prisma } from "../src/db/prisma.js";

const SHARED_FOODS = [
    { name: "Chicken Breast (Raw, Skinless)", servingG: 150, kcal100g: 120, protein100g: 22.5, carbs100g: 0, fat100g: 2.6 },
    { name: "Paneer (Regular)", servingG: 100, kcal100g: 265, protein100g: 18.3, carbs100g: 1.2, fat100g: 20.8 },
    { name: "Whole Egg (Boiled)", servingG: 50, kcal100g: 155, protein100g: 12.6, carbs100g: 1.1, fat100g: 10.6 },
    { name: "Rolled Oats (Dry)", servingG: 50, kcal100g: 389, protein100g: 16.9, carbs100g: 66.3, fat100g: 6.9 },
    { name: "White Rice (Cooked)", servingG: 150, kcal100g: 130, protein100g: 2.7, carbs100g: 28.2, fat100g: 0.3 },
    { name: "Whole Wheat Chapati / Roti", servingG: 40, kcal100g: 260, protein100g: 8.5, carbs100g: 48.0, fat100g: 3.5 },
    { name: "Soya Chunks (Dry)", servingG: 50, kcal100g: 345, protein100g: 52.0, carbs100g: 33.0, fat100g: 0.5 },
    { name: "Moong Dal (Dry)", servingG: 50, kcal100g: 347, protein100g: 24.0, carbs100g: 60.0, fat100g: 1.2 },
    { name: "Tur Dal / Toor Dal (Dry)", servingG: 50, kcal100g: 343, protein100g: 22.0, carbs100g: 62.0, fat100g: 1.5 },
    { name: "Whole Milk", servingG: 250, kcal100g: 62, protein100g: 3.2, carbs100g: 4.8, fat100g: 3.3 },
    { name: "Plain Curd / Dahi", servingG: 150, kcal100g: 60, protein100g: 3.5, carbs100g: 4.5, fat100g: 3.0 },
    { name: "Peanut Butter (Unsweetened)", servingG: 32, kcal100g: 588, protein100g: 25.0, carbs100g: 20.0, fat100g: 50.0 },
    { name: "Whey Protein Concentrate", servingG: 30, kcal100g: 400, protein100g: 80.0, carbs100g: 8.0, fat100g: 6.0 },
    { name: "Banana (Ripe)", servingG: 120, kcal100g: 89, protein100g: 1.1, carbs100g: 22.8, fat100g: 0.3 },
    { name: "Potato (Boiled)", servingG: 150, kcal100g: 87, protein100g: 1.9, carbs100g: 20.1, fat100g: 0.1 },
];

async function seedFoods() {
    let added = 0;

    for (const food of SHARED_FOODS) {
        // Check first because `foods.name` is not UNIQUE (users can have custom foods with the same name).
        // Filtering by `createdBy: null` checks only the shared catalogue.
        const existing = await prisma.food.findFirst({
            where: {
                name: food.name,
                createdBy: null,
            },
            select: { id: true },
        });

        if (!existing) {
            await prisma.food.create({
                data: {
                    createdBy: null, // marks this as a shared catalogue item
                    name: food.name,
                    servingG: food.servingG,
                    kcal100g: food.kcal100g,
                    protein100g: food.protein100g,
                    carbs100g: food.carbs100g,
                    fat100g: food.fat100g,
                },
            });
            added += 1;
        }
    }

    console.log(`Seed complete: added ${added} new shared foods.`);
}

// Disconnect cleanly and exit so the external `pg.Pool` doesn't keep the terminal hanging
seedFoods()
    .then(async () => {
        await prisma.$disconnect();
        process.exit(0);
    })
    .catch(async (err) => {
        console.error("Seed failed:", err);
        await prisma.$disconnect();
        process.exit(1);
    });