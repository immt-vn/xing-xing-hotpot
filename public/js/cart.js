
// ==========================
// 1. STORAGE AND UTILITIES
// ==========================

const CART_KEY = "xingCart";
const CART_VERSION_KEY = "xingCartVersion";
const CART_VERSION = 2;
const SESSION_KEY = "xingDiningSession";

function readStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch {
        return fallback;
    }
}

function getDiningSession() {
    const session = readStorage(SESSION_KEY, null);

    if (
        !session ||
        !Number.isInteger(session.tableNumber) ||
        session.tableNumber < 1 ||
        session.tableNumber > 8
    ) {
        return null;
    }

    return session;
}

function formatPrice(price) {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(price);
}

// Escape data before inserting it into HTML
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function foodImage(item) {
    return `/assets/images/menu/${encodeURIComponent(item.image)}`;
}

function attachImageFallback(container) {
    container.querySelectorAll("img").forEach(img => {
        img.addEventListener("error", () => {
            img.src = "/assets/images/hero.webp";
        }, { once: true });
    });
}


// ==========================
// 2. LOAD EXISTING CART
// ==========================

const savedCartVersion =
    readStorage(CART_VERSION_KEY, 1);
const storedCart = readStorage(CART_KEY, []);
const savedCart = savedCartVersion === 1 &&
    Array.isArray(storedCart)
        ? storedCart.map(item => {
            if (!item || !Number.isInteger(item.id)) {
                return item;
            }

            return {
                ...item,
                id: item.id === 30 ? 1 : item.id + 1,
                ...(Array.isArray(item.soups)
                    ? {
                        soups: item.soups.map(soupId =>
                            Number.isInteger(soupId)
                                ? soupId + 1
                                : soupId
                        )
                    }
                    : {})
            };
        })
        : storedCart;

let cart = Array.isArray(savedCart)
    ? savedCart.filter(item => {
        if (!item ||
            !menuItems.some(food => food.id === item.id) ||
            !Number.isInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 99) {
            return false;
        }

        const food = menuItems.find(food => food.id === item.id);

        if (!food.requiresSoupSelection) {
            return true;
        }

        return Array.isArray(item.soups) &&
            item.soups.length === 2 &&
            item.soups.every(soupId =>
                menuItems.some(soup =>
                    soup.id === soupId &&
                    soup.category === "broths" &&
                    !soup.requiresSoupSelection
                )
            ) &&
            item.soups[0] !== item.soups[1];
    })
    : [];

if (savedCartVersion === 1) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    localStorage.setItem(
        CART_VERSION_KEY,
        JSON.stringify(CART_VERSION)
    );
}


function saveCart() {
    localStorage.setItem(
        CART_KEY,
        JSON.stringify(cart)
    );
}


// ==========================
// 3. ADD FOOD TO CART
// ==========================

function addToCart(id, quantity = 1, options = {}) {

    const food = menuItems.find(item => item.id === id);

    if (!food ||
        !Number.isInteger(quantity) ||
        quantity < 1) {
        return false;
    }

    const soups = food.requiresSoupSelection
        ? options.soups
        : undefined;

    if (food.requiresSoupSelection &&
        (!Array.isArray(soups) ||
            soups.length !== 2 ||
            soups[0] === soups[1] ||
            !soups.every(soupId =>
                menuItems.some(soup =>
                    soup.id === soupId &&
                    soup.category === "broths" &&
                    !soup.requiresSoupSelection
                )
            ))) {
        return false;
    }

    const existingItem = cart.find(item =>
        item.id === id &&
        JSON.stringify(item.soups || []) ===
            JSON.stringify(soups || [])
    );

    if (existingItem) {
        existingItem.quantity = Math.min(
            99,
            existingItem.quantity + quantity
        );
    } else {
        cart.push({
            id: id,
            quantity: Math.min(quantity, 99),
            ...(soups ? { soups } : {})
        });
    }

    saveCart();
    renderCart();

    showToast(`${food.name} added to your table.`);
    return true;
}


// ==========================
// 4. UPDATE FOOD QUANTITY
// ==========================

function updateQuantity(index, change) {

    const item = cart[index];

    if (!item) return;

    item.quantity = Math.min(99, item.quantity + change);

    if (item.quantity <= 0) {
        cart.splice(index, 1);
    }

    saveCart();
    renderCart();
}


// ==========================
// 5. REMOVE FOOD
// ==========================

function removeFromCart(index) {

    cart.splice(index, 1);

    saveCart();
    renderCart();
}

function clearCart() {

    cart = [];

    saveCart();
    renderCart();
}


// ==========================
// 6. CALCULATE CART TOTAL
// ==========================

function getCartTotal() {

    return cart.reduce((total, item) => {

        const food = menuItems.find(
            food => food.id === item.id
        );

        return total +
            (food ? food.price * item.quantity : 0);

    }, 0);
}

function getCartCount() {

    return cart.reduce(
        (total, item) => total + item.quantity,
        0
    );
}


// ==========================
// 7. DISPLAY CART
// ==========================

function renderCart() {

    const container = document.getElementById("cart-items");

    const count = getCartCount();
    const total = getCartTotal();

    document.getElementById("header-cart-count")
        .textContent = count;

    document.getElementById("cart-count")
        .textContent = `${count} items selected`;

    document.getElementById("cart-total")
        .textContent = formatPrice(total);

    document.getElementById("cart-subtotal")
        .textContent = formatPrice(total);

    document.getElementById("submit-order")
        .disabled = count === 0;

    if (cart.length === 0) {

        container.innerHTML = `
            <div class="empty-cart">
                <h3>Your table is empty.</h3>
                <p>Discover our menu and select
                   your favorite dishes.</p>
            </div>
        `;

        return;
    }

    container.innerHTML = cart.map((item, index) => {

        const food = menuItems.find(
            food => food.id === item.id
        );
        const selectedSoups = item.soups
            ? item.soups.map(soupId =>
                menuItems.find(soup => soup.id === soupId).name
            )
            : [];

        return `
            <article class="cart-item">

                <img src="${foodImage(food)}"
                     alt="${escapeHTML(food.name)}">

                <div>
                    <h3>${escapeHTML(food.name)}</h3>

                    <p class="cart-item-price">
                        ${formatPrice(food.price * item.quantity)}
                    </p>

                    ${selectedSoups.length ? `
                        <p class="cart-item-soups">
                            Soups: ${selectedSoups
                                .map(escapeHTML)
                                .join(" + ")}
                        </p>
                    ` : ""}

                    <div class="quantity-controls">

                        <button data-action="decrease"
                                data-line-index="${index}"
                                aria-label="Decrease quantity">
                            −
                        </button>

                        <span>${item.quantity}</span>

                        <button data-action="increase"
                                data-line-index="${index}"
                                aria-label="Increase quantity"
                                ${item.quantity >= 99 ? "disabled" : ""}>
                            +
                        </button>

                    </div>

                    <button class="remove-button"
                            data-action="remove"
                            data-line-index="${index}">
                        Remove
                    </button>

                </div>

            </article>
        `;

    }).join("");

    attachImageFallback(container);
}


// ==========================
// 8. CART EVENT DELEGATION
// ==========================

document.getElementById("cart-items")
    .addEventListener("click", event => {

        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button) return;

        const index = Number(button.dataset.lineIndex);
        const action = button.dataset.action;

        if (action === "increase") {
            updateQuantity(index, 1);
        }

        if (action === "decrease") {
            updateQuantity(index, -1);
        }

        if (action === "remove") {
            removeFromCart(index);
        }

    });


// ==========================
// 9. CART DRAWER
// ==========================

const cartDrawer = document.getElementById("cart-drawer");
const cartOverlay = document.getElementById("cart-overlay");

let previousCartFocus = null;

function openCart() {

    previousCartFocus = document.activeElement;

    cartDrawer.inert = false;
    cartDrawer.setAttribute("aria-hidden", "false");
    cartDrawer.classList.add("open");

    cartOverlay.hidden = false;
    document.body.style.overflow = "hidden";

    document.getElementById("close-cart").focus();
}

function closeCart() {

    cartDrawer.classList.remove("open");
    cartOverlay.hidden = true;

    document.body.style.overflow = "";

    if (previousCartFocus) {
        previousCartFocus.focus();
    }

    cartDrawer.inert = true;
    cartDrawer.setAttribute("aria-hidden", "true");
}

document.getElementById("open-cart")
    .addEventListener("click", openCart);

document.getElementById("header-cart")
    .addEventListener("click", openCart);

document.getElementById("close-cart")
    .addEventListener("click", closeCart);

cartOverlay.addEventListener("click", closeCart);

document.addEventListener("keydown", event => {
    if (event.key === "Escape" &&
        cartDrawer.classList.contains("open")) {
        closeCart();
    }
});

document.getElementById("clear-cart")
    .addEventListener("click", () => {

        if (cart.length &&
            confirm("Clear your entire selection?")) {
            clearCart();
        }

    });


// ==========================
// 10. TOAST NOTIFICATIONS
// ==========================

let toastTimer;

function showToast(message) {

    const toast = document.getElementById("toast");

    toast.textContent = message;
    toast.hidden = false;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.hidden = true;
    }, 2500);
}


// ==========================
// 11. TEMPORARY CONFIRMATION
// ==========================

document.getElementById("submit-order")
    .addEventListener("click", () => {

        if (!getDiningSession()) {

            closeCart();

            document.getElementById(
                "menu-table-dialog"
            ).showModal();

            return;
        }

        showToast(
            "Selection saved. Order submission " +
            "will be connected on Day 4."
        );

    });


// INITIAL CART RENDER
renderCart();
