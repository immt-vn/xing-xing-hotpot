
let menuItems = [];


// ==========================
// LOAD MENU FROM MYSQL
// ==========================

async function loadMenuData() {

    const data = await apiRequest("/api/menu");

    if (!Array.isArray(data)) {
        throw new Error("Invalid menu response.");
    }

    menuItems = data.map(food => ({

        ...food,

        id: Number(food.id),

        name: String(food.name ?? ""),

        chineseName: String(
            food.chineseName ?? ""
        ),

        category: String(food.category ?? ""),

        description: String(
            food.description ?? ""
        ),

        portion: String(food.portion ?? ""),

        image: String(food.image ?? ""),

        price: Number(food.price),

        spicy: Boolean(food.spicy),

        vegetarian: Boolean(food.vegetarian),

        signature: Boolean(food.signature),

        requiresSoupSelection: Boolean(
            food.requiresSoupSelection
        )

    }));

    return menuItems;

}
