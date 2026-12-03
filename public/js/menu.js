
// ==========================
// 1. ELEMENTS AND STATE
// ==========================

const foodGrid = document.getElementById("food-grid");

const searchInput =
    document.getElementById("search-input");

const vegetarianFilter =
    document.getElementById("vegetarian-filter");

const spicyFilter =
    document.getElementById("spicy-filter");

const categoryButtons =
    document.querySelectorAll(".category");

const categoryNames = {
    all: "All Dishes",
    signature: "Star Selections",
    broths: "Signature Soup Bases",
    meat: "Premium Meats",
    seafood: "Fresh Seafood",
    vegetables: "Seasonal Vegetables",
    noodles: "Noodles & Tofu",
    drinks: "Beverages"
};

const urlParams =
    new URLSearchParams(window.location.search);

const requestedCategory = urlParams.get("category");

let activeCategory =
    Object.hasOwn(categoryNames, requestedCategory)
        ? requestedCategory
        : "all";


// ==========================
// 2. CREATE A FOOD CARD
// ==========================

function createFoodCard(food) {

    return `
        <article class="menu-card">

            <div class="menu-image">

                <img src="${foodImage(food)}"
                     alt="${escapeHTML(food.name)}"
                     loading="lazy">

                ${food.signature ? `
                    <span class="signature-label">
                        STAR SELECTION
                    </span>
                ` : ""}

            </div>

            <div class="menu-card-content">

                <span class="dish-chinese">
                    ${escapeHTML(food.chineseName)}
                    · ${escapeHTML(food.portion)}
                </span>

                <h3>${escapeHTML(food.name)}</h3>

                <p class="dish-description">
                    ${escapeHTML(food.description)}
                </p>

                ${food.cookTime ? `
                    <p class="cook-time">
                    <span class="cook-time-label">Cook time</span>
                    <strong>${escapeHTML(food.cookTime)}</strong>
                    </p>
                ` : ""}

                <div class="food-tags">

                    ${food.spicy ? `
                        <span class="food-tag spicy">
                            Spicy
                        </span>
                    ` : ""}

                    ${food.vegetarian ? `
                        <span class="food-tag vegetarian">
                            Vegetarian
                        </span>
                    ` : ""}

                </div>

                <button class="details-button"
                        data-action="details"
                        data-id="${food.id}">
                    View details
                </button>

                <div class="card-bottom">

                    <span class="food-price">
                        ${formatPrice(food.price)}
                    </span>

                    <button class="add-button"
                            data-action="add"
                            data-id="${food.id}"
                            aria-label="Add ${escapeHTML(food.name)}">
                        +
                    </button>

                </div>

            </div>

        </article>
    `;
}


// ==========================
// 3. FILTER MENU DATA
// ==========================

function getFilteredMenu() {

    const searchTerm =
        searchInput.value.trim().toLowerCase();

    let filtered = menuItems.filter(food => {

        // Category filter
        const matchesCategory =
            activeCategory === "all" ||
            (
                activeCategory === "signature"
                    ? food.signature
                    : food.category === activeCategory
            );

        // Search filter
        const matchesSearch =
            food.name.toLowerCase()
                .includes(searchTerm) ||
            food.chineseName.includes(searchTerm) ||
            food.description.toLowerCase()
                .includes(searchTerm);

        // Vegetarian filter
        const matchesVegetarian =
            !vegetarianFilter.checked ||
            food.vegetarian;

        // Spicy filter
        const matchesSpicy =
            !spicyFilter.checked ||
            food.spicy;

        return (
            matchesCategory &&
            matchesSearch &&
            matchesVegetarian &&
            matchesSpicy
        );

    });

    filtered.sort((a, b) =>
        Number(b.signature) - Number(a.signature)
    );

    return filtered;
}


// ==========================
// 4. RENDER MENU
// ==========================

function renderMenu() {

    const filtered = getFilteredMenu();

    document.getElementById("category-title")
        .textContent = categoryNames[activeCategory];

    document.getElementById("result-count")
        .textContent = `${filtered.length} dishes`;

    document.getElementById("empty-results")
        .hidden = filtered.length !== 0;

    foodGrid.innerHTML = filtered
        .map(createFoodCard)
        .join("");

    attachImageFallback(foodGrid);

    categoryButtons.forEach(button => {

        const isActive =
            button.dataset.category === activeCategory;

        button.classList.toggle("active", isActive);

        button.setAttribute(
            "aria-pressed",
            String(isActive)
        );

    });
}


// ==========================
// 5. CATEGORY EVENTS
// ==========================

categoryButtons.forEach(button => {

    button.addEventListener("click", () => {

        activeCategory = button.dataset.category;

        renderMenu();

    });

});


// ==========================
// 6. SEARCH AND FILTER EVENTS
// ==========================

searchInput.addEventListener("input", renderMenu);

vegetarianFilter.addEventListener("change", renderMenu);

spicyFilter.addEventListener("change", renderMenu);

document.getElementById("clear-filters")
    .addEventListener("click", () => {

        activeCategory = "all";

        searchInput.value = "";

        vegetarianFilter.checked = false;
        spicyFilter.checked = false;

        renderMenu();

    });


// ==========================
// 7. FOOD CARD EVENTS
// ==========================

foodGrid.addEventListener("click", event => {

    const button = event.target.closest(
        "button[data-action]"
    );

    if (!button) return;

    const id = Number(button.dataset.id);

    if (button.dataset.action === "add") {
        const food = menuItems.find(item => item.id === id);

        if (food && food.requiresSoupSelection) {
            openFoodDetails(id);
        } else {
            addToCart(id);
        }
    }

    if (button.dataset.action === "details") {
        openFoodDetails(id);
    }

});


// ==========================
// 8. FOOD DETAILS
// ==========================

const foodDialog =
    document.getElementById("food-dialog");

function openFoodDetails(id) {

    const food = menuItems.find(item => item.id === id);

    if (!food) return;

    let quantity = 1;

    const detail =
        document.getElementById("food-detail");

    detail.innerHTML = `

        <img class="food-detail-image"
             src="${foodImage(food)}"
             alt="${escapeHTML(food.name)}">

        <span class="eyebrow">
            THE XING XING COLLECTION
        </span>

        <h2>${escapeHTML(food.name)}</h2>

        <span class="dish-chinese">
            ${escapeHTML(food.chineseName)}
            · ${escapeHTML(food.portion)}
        </span>

        <p>${escapeHTML(food.description)}</p>

        ${food.requiresSoupSelection ? `
            <fieldset class="soup-selection">
                <legend>Choose two soups for your pot</legend>

                <label for="soup-choice-one">First soup</label>
                <select id="soup-choice-one">
                    <option value="">Select a soup</option>
                    ${menuItems
                        .filter(item =>
                            item.category === "broths" &&
                            !item.requiresSoupSelection
                        )
                        .map(soup => `
                            <option value="${soup.id}">
                                ${escapeHTML(soup.name)}
                            </option>
                        `)
                        .join("")}
                </select>

                <label for="soup-choice-two">Second soup</label>
                <select id="soup-choice-two">
                    <option value="">Select a soup</option>
                    ${menuItems
                        .filter(item =>
                            item.category === "broths" &&
                            !item.requiresSoupSelection
                        )
                        .map(soup => `
                            <option value="${soup.id}">
                                ${escapeHTML(soup.name)}
                            </option>
                        `)
                        .join("")}
                </select>

                <p id="soup-selection-error"
                   class="soup-selection-error"
                   role="alert"
                   hidden>
                    Please choose two different soups.
                </p>
            </fieldset>
        ` : ""}

        ${food.cookTime ? `
            <p class="cook-time detail-cook-time">
            <span class="cook-time-label">Cook time</span>
            <strong>${escapeHTML(food.cookTime)}</strong>
            </p>
        ` : ""}

        <p class="food-price">
            ${formatPrice(food.price)}
        </p>

        <div class="quantity-controls">

            <button id="detail-minus"
                    aria-label="Decrease quantity">
                −
            </button>

            <strong id="detail-quantity">1</strong>

            <button id="detail-plus"
                    aria-label="Increase quantity">
                +
            </button>

        </div>

        <button id="detail-add"
                class="btn btn-primary">
            Add to Your Table — ${formatPrice(food.price)}
        </button>

    `;

    attachImageFallback(detail);

    function updateDetail() {

        document.getElementById("detail-quantity")
            .textContent = quantity;

        document.getElementById("detail-add")
            .textContent =
                `Add to Your Table — ${
                    formatPrice(food.price * quantity)
                }`;

        document.getElementById("detail-minus")
            .disabled = quantity <= 1;

        document.getElementById("detail-plus")
            .disabled = quantity >= 99;
    }

    document.getElementById("detail-minus")
        .addEventListener("click", () => {

            quantity = Math.max(1, quantity - 1);

            updateDetail();
        });

    document.getElementById("detail-plus")
        .addEventListener("click", () => {

            quantity = Math.min(99, quantity + 1);

            updateDetail();
        });

    document.getElementById("detail-add")
        .addEventListener("click", () => {

            let options = {};

            if (food.requiresSoupSelection) {
                const soupOne =
                    document.getElementById("soup-choice-one");
                const soupTwo =
                    document.getElementById("soup-choice-two");
                const soupError =
                    document.getElementById("soup-selection-error");
                const selectedSoups = [
                    Number(soupOne.value),
                    Number(soupTwo.value)
                ];

                if (!soupOne.value ||
                    !soupTwo.value ||
                    selectedSoups[0] === selectedSoups[1]) {
                    soupError.hidden = false;
                    soupOne.setAttribute(
                        "aria-invalid",
                        String(!soupOne.value ||
                            selectedSoups[0] === selectedSoups[1])
                    );
                    soupTwo.setAttribute(
                        "aria-invalid",
                        String(!soupTwo.value ||
                            selectedSoups[0] === selectedSoups[1])
                    );
                    return;
                }

                options = { soups: selectedSoups };
            }

            addToCart(id, quantity, options);

            foodDialog.close();
        });

    updateDetail();

    foodDialog.showModal();
}

document.getElementById("close-food-dialog")
    .addEventListener("click", () => {

        foodDialog.close();

    });


// ==========================
// 9. TABLE INFORMATION
// ==========================

const tableDialog =
    document.getElementById("menu-table-dialog");

function renderTableInfo() {

    const session = getDiningSession();

    const tableInfo =
        document.getElementById("table-info");

    const changeTable =
        document.getElementById("change-table");

    if (session) {

        tableInfo.textContent =
            `Table ${
                String(session.tableNumber).padStart(2, "0")
            }`;

        changeTable.textContent = "Change Table";

    } else {

        tableInfo.textContent = "Browsing Menu";

        changeTable.textContent = "Select Table";

    }
}

document.getElementById("change-table")
    .addEventListener("click", () => {

        const session = getDiningSession();

        if (session) {

            document.getElementById("menu-table-number")
                .value = session.tableNumber;
        }

        tableDialog.showModal();

    });

document.getElementById("close-table-dialog")
    .addEventListener("click", () => {

        tableDialog.close();

    });

document.getElementById("menu-table-form")
    .addEventListener("submit", event => {

        event.preventDefault();

        const tableNumber = Number(
            document.getElementById("menu-table-number").value
        );

        const previous = getDiningSession();

        if (previous &&
            previous.tableNumber !== tableNumber &&
            cart.length > 0) {

            if (!confirm(
                "Changing tables will clear your current selection. Continue?"
            )) {
                return;
            }

            clearCart();
        }

        const session = {
            tableNumber,
            startedAt:
                previous && previous.tableNumber === tableNumber
                    ? previous.startedAt
                    : new Date().toISOString()
        };

        localStorage.setItem(
            SESSION_KEY,
            JSON.stringify(session)
        );

        const url = new URL(window.location.href);

        url.searchParams.set("table", tableNumber);

        history.replaceState(null, "", url);

        tableDialog.close();

        renderTableInfo();

        showToast(`Table ${tableNumber} selected.`);

    });


// ==========================
// 10. INITIALIZE PAGE
// ==========================

renderTableInfo();
renderMenu();
