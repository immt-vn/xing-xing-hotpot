
// ==========================
// 1. ELEMENTS AND STATE
// ==========================

const foodGrid = document.getElementById("food-grid");
let menuReady = false;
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
            window.xingTranslate?.(food.name).toLowerCase().includes(searchTerm) ||
            window.xingTranslate?.(food.description).toLowerCase().includes(searchTerm) ||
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

    if (!menuReady) {
        return;
    }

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

        if (food && (food.requiresSoupSelection || food.drinkOptions)) {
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

        ${food.drinkOptions ? `
            <fieldset class="soup-selection">
                <legend>Choose your soft drink</legend>
                <label for="drink-choice">Drink</label>
                <select id="drink-choice" required>
                    <option value="">Select a drink</option>
                    ${food.drinkOptions.map(drink =>
                        `<option>${escapeHTML(drink)}</option>`
                    ).join("")}
                </select>
            </fieldset>
        ` : ""}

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

            if (food.drinkOptions) {
                const choice = document.getElementById("drink-choice");
                if (!choice.reportValidity()) return;
                options.drink = choice.value;
            }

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

const menuTableForm =
    document.getElementById("menu-table-form");

const menuTableNumber =
    document.getElementById("menu-table-number");

const menuAccessInput =
    document.getElementById("menu-access-code");

const menuAccessError =
    document.getElementById("menu-access-error");

menuAccessInput.addEventListener("input", () => {

    menuAccessInput.value =
        menuAccessInput.value
            .replace(/\D/g, "")
            .slice(0, 6);

    menuAccessError.hidden = true;

    menuAccessInput.removeAttribute(
        "aria-invalid"
    );

});


tableDialog.addEventListener("close", () => {

    menuAccessInput.value = "";

    menuAccessError.hidden = true;

    menuAccessInput.removeAttribute(
        "aria-invalid"
    );

});

// Display current table information

function renderTableInfo() {

    const session = getDiningSession();

    const tableInfo =
        document.getElementById("table-info");

    const changeTable =
        document.getElementById("change-table");

    if (session) {

        tableInfo.textContent =
            `Table ${
                String(session.tableNumber)
                    .padStart(2, "0")
            }`;

        changeTable.textContent = "Table Selected";

        changeTable.disabled = true;

    } else {

        tableInfo.textContent = "Browsing Menu";

        changeTable.textContent = "Select Table";

        changeTable.disabled = false;

    }

}


// Open table selection dialog

async function openMenuTableDialog() {

    try {

        const previousSession = getDiningSession();

        const session =
            await refreshDiningSession();

        if (
            previousSession &&
            previousSession.id !== session?.id
        ) {
            clearCart();
        }

        renderTableInfo();

        if (session) {

            saveCart();

            showToast(
                `You are already at Table ${
                    session.tableNumber
                }.`
            );

            return;

        }

        if (!tableDialog.open) {
            tableDialog.showModal();
        }

        await loadTableOptions(menuTableNumber);

    } catch (error) {

        showToast(error.message);

    }

}


// Open dialog button

document.getElementById("change-table")
    .addEventListener("click", openMenuTableDialog);


// Close dialog button

document.getElementById("close-table-dialog")
    .addEventListener("click", () => {

        tableDialog.close();

    });


// Close when clicking outside

tableDialog.addEventListener("click", event => {

    if (event.target === tableDialog) {

        tableDialog.close();

    }

});


// Submit selected table


menuTableForm.addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        if (!menuReady) {

            showToast(
                "Please wait for the menu to load."
            );

            return;

        }

        const tableNumber = Number(
            menuTableNumber.value
        );

        const accessCode =
            menuAccessInput.value.trim();

        const submitButton =
            menuTableForm.querySelector(
                'button[type="submit"]'
            );

        if (submitButton.disabled) {
            return;
        }

        menuAccessError.hidden = true;


        // Validate selected table

        if (
            !Number.isInteger(tableNumber) ||
            tableNumber < 1
        ) {

            menuAccessError.textContent =
                "Please select your table.";

            menuAccessError.hidden = false;

            return;

        }


        // Validate access code

        if (!/^\d{6}$/.test(accessCode)) {

            menuAccessError.textContent =
                "Please enter a six-digit access code.";

            menuAccessError.hidden = false;

            menuAccessInput.focus();

            return;

        }


        // Prevent repeated submissions

        submitButton.disabled = true;

        submitButton.textContent =
            "Verifying Access...";

        menuAccessInput.disabled = true;

        try {

            const previousSession =
                getDiningSession();


            // Authenticate and join table

            const session =
                await joinDiningSession(

                    tableNumber,

                    accessCode

                );


            // Prevent transferring another
            // dining session's cart

            if (
                previousSession &&
                previousSession.id !== session.id
            ) {

                clearCart();

            }


            // Associate current browsing cart

            saveCart();

            renderCart();


            // Update the page URL

            const url = new URL(
                window.location.href
            );

            url.searchParams.set(
                "table",
                session.tableNumber
            );

            history.replaceState(
                null,
                "",
                url
            );


            // Update interface

            menuAccessInput.value = "";

            tableDialog.close();

            renderTableInfo();

            showToast(
                `Welcome to Table ${
                    session.tableNumber
                }.`
            );

        } catch (error) {

            console.error(error);

            menuAccessError.textContent =
                error.message ||
                "Unable to verify your access code.";

            menuAccessError.hidden = false;

            menuAccessInput.setAttribute(
                "aria-invalid",
                "true"
            );

            menuAccessInput.value = "";

            if (error.status === 409) {

                try {

                    await loadTableOptions(
                        menuTableNumber
                    );

                } catch (loadError) {

                    console.error(loadError);

                }

            }

        } finally {

            submitButton.disabled = false;

            submitButton.textContent =
                "Confirm Table";

            menuAccessInput.disabled = false;

        }

    }
);

// ==========================
// 10. INITIALIZE PAGE
// ==========================

async function initializeMenuPage() {

    const resultCount =
        document.getElementById("result-count");

    resultCount.textContent = "Loading menu...";

    document.getElementById("submit-order")
        .disabled = true;

    foodGrid.innerHTML = `
        <p>Loading our menu collection...</p>
    `;

    try {

        // Wait for menu data and session information
        await Promise.all([
            loadMenuData(),
            refreshDiningSession()
        ]);

        // Restore cart after menu is available
        initializeCart();

        menuReady = true;

        renderTableInfo();
        renderMenu();

        // Synchronize table URL with verified session
        const session = getDiningSession();

        const url = new URL(window.location.href);

        if (session) {

            url.searchParams.set(
                "table",
                session.tableNumber
            );

        } else {

            url.searchParams.delete("table");

        }

        history.replaceState(null, "", url);

    } catch (error) {

        console.error(error);

        resultCount.textContent =
            "Unable to load menu";

        foodGrid.innerHTML = `
            <div class="empty-cart">

                <h3>Unable to load our menu.</h3>

                <p>
                    Please check your connection
                    and try again.
                </p>

                <button id="retry-menu"
                        class="btn btn-primary">
                    Try Again
                </button>

            </div>
        `;

        document.getElementById("retry-menu")
            .addEventListener("click", () => {

                window.location.reload();

            });

    }

}
initializeMenuPage();

const backToTopButton = document.getElementById("menu-back-to-top");
const menuBrandLink = document.querySelector(".menu-header .brand");

function updateBackToTopVisibility() {
    backToTopButton.hidden = window.scrollY < 300;
}

backToTopButton.addEventListener("click", () => {
    menuBrandLink.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
});

window.addEventListener("scroll", updateBackToTopVisibility, { passive: true });
window.addEventListener("pageshow", updateBackToTopVisibility);
updateBackToTopVisibility();

// ========================================
// CUSTOMER MENU UPDATE NOTIFICATION
// ========================================

function showMenuUpdateNotice() {

    if (
        document.getElementById("menu-update-notice")
    ) {
        return;
    }

    const notice = document.createElement("div");

    notice.id = "menu-update-notice";

    notice.setAttribute("role", "status");

    notice.innerHTML = `

        <div>

            <strong>
                Our menu has been updated.
            </strong>

            <p>
                Some dishes may have changed availability.
            </p>

        </div>

        <button
            type="button"
            id="reload-updated-menu"
        >

            Refresh Menu

        </button>

    `;

    document.body.appendChild(notice);

    document.getElementById(
        "reload-updated-menu"
    ).addEventListener("click", () => {

        window.location.reload();

    });

}

document.addEventListener(
    "xing:menu-updated",
    showMenuUpdateNotice
);

