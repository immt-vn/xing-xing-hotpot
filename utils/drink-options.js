const softDrinks = ["Pepsi", "Coke", "Sprite", "Fanta"];

module.exports = function drinkOptions(food) {
    return food.name === "Soft Drinks" ? softDrinks : null;
};
