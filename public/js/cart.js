
// ==========================
// 1. STORAGE AND UTILITIES
// ==========================
const CART_KEY = "xingCart";
const CART_VERSION_KEY = "xingCartVersion";
const CART_SESSION_KEY = "xingCartSession";
const CART_VERSION = 3;

function readStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch {
        return fallback;
    }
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

let cart = [];

function initializeCart() {

    const session = getDiningSession();

    const savedSessionId = readStorage(
        CART_SESSION_KEY,
        null
    );

    const savedVersion = readStorage(
        CART_VERSION_KEY,
        0
    );

    const storedCart = readStorage(
        CART_KEY,
        []
    );

    const currentSessionId = session?.id ?? null;

    // Do not restore another session's cart
    if (
        savedVersion !== CART_VERSION ||
        savedSessionId !== currentSessionId
    ) {

        cart = [];

        saveCart();

        renderCart();

        return;

    }

    // Validate saved items against the current menu
    cart = Array.isArray(storedCart)
        ? storedCart.filter(item => {

            if (
                !item ||
                !Number.isInteger(item.id) ||
                !Number.isInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 99
            ) {
                return false;
            }

            const food = menuItems.find(
                food => food.id === item.id
            );

            if (!food) {
                return false;
            }

            if (food.drinkOptions) {
                return food.drinkOptions.includes(item.drink);
            }

            if (item.drink !== undefined) return false;

            if (!food.requiresSoupSelection) {
                return true;
            }

            return (
                Array.isArray(item.soups) &&
                item.soups.length === 2 &&
                item.soups[0] !== item.soups[1] &&

                item.soups.every(soupId =>
                    menuItems.some(soup =>
                        soup.id === soupId &&
                        soup.category === "broths" &&
                        !soup.requiresSoupSelection
                    )
                )
            );

        })

        : [];

    saveCart();

    renderCart();

}


// ==========================
// SAVE CART
// ==========================

function saveCart() {

    const session = getDiningSession();

    localStorage.setItem(
        CART_KEY,
        JSON.stringify(cart)
    );

    localStorage.setItem(
        CART_SESSION_KEY,
        JSON.stringify(session?.id ?? null)
    );

    localStorage.setItem(
        CART_VERSION_KEY,
        JSON.stringify(CART_VERSION)
    );

}


// ==========================
// 3. ADD FOOD TO CART
// ==========================

function addToCart(id, quantity = 1, options = {}) {
    if (hasPendingOrderRequest()) {

        showToast(
            "Please confirm your pending order first."
        );

        return;

    }
    const food = menuItems.find(item => item.id === id);
    if (isSubmittingOrder) {
        return false;
    }
    if (!food ||
        !Number.isInteger(quantity) ||
        quantity < 1) {
        return false;
    }

    const drink = food.drinkOptions ? options.drink : undefined;
    if (food.drinkOptions && !food.drinkOptions.includes(drink)) return;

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
        item.drink === drink &&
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
            ...(drink ? { drink } : {}),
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
    if (hasPendingOrderRequest()) {
        showToast(
            "Please confirm your pending order first."
        );

        return;

    }
    const item = cart[index];

    if (isSubmittingOrder) {
        return;
    }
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
    if (hasPendingOrderRequest()) {
        showToast(
            "Please confirm your pending order first."
        );

        return;
    }
    if (isSubmittingOrder) {
        return;
    }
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

    const orderSubmitButton =
    document.getElementById("submit-order");

    const pendingRequest =
        hasPendingOrderRequest();

    orderSubmitButton.disabled =

        isSubmittingOrder ||

        (
            cart.length === 0 &&
            !pendingRequest
        );

    orderSubmitButton.textContent =

        isSubmittingOrder

            ? "Submitting..."

            : pendingRequest

                ? "Retry Order"

                : "Confirm Selection";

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

                    ${item.drink ? `
                        <p class="cart-item-soups">Drink: ${escapeHTML(item.drink)}</p>
                    ` : ""}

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
// 11. SUBMIT ORDER TO BACKEND
// ==========================

let isSubmittingOrder = false;

// ========================================
// PENDING ORDER REQUEST STORAGE
// ========================================

const PENDING_ORDER_KEY = "xingPendingOrder";


function getPendingOrder() {

    const raw = sessionStorage.getItem(
        PENDING_ORDER_KEY
    );

    return raw ? JSON.parse(raw) : null;

}


function savePendingOrder(order) {

    sessionStorage.setItem(

        PENDING_ORDER_KEY,

        JSON.stringify(order)

    );

}


function clearPendingOrder() {

    sessionStorage.removeItem(
        PENDING_ORDER_KEY
    );

}


function createOrderItemsSnapshot() {

    return cart.map(item => ({

        id: item.id,

        quantity: item.quantity,

        ...(item.drink ? { drink: item.drink } : {}),
        ...(item.soups
            ? { soups: [...item.soups] }
            : {})

    }));

}


function createPendingOrder(sessionId) {

    const pendingOrder = {

        expectedSessionId: sessionId,

        idempotencyKey: crypto.randomUUID(),

        items: createOrderItemsSnapshot()

    };

    savePendingOrder(pendingOrder);

    return pendingOrder;

}


// ========================================
// SUBMIT ORDER WITH DUPLICATE PROTECTION
// ========================================

document.getElementById("submit-order")
    .addEventListener("click", async () => {

        if (isSubmittingOrder) {
            return;
        }

        const submitButton =
            document.getElementById("submit-order");

        isSubmittingOrder = true;

        submitButton.disabled = true;

        submitButton.textContent = "Submitting...";

        let pendingOrder = null;

        try {

            // 1. Verify current dining session

            const previousSession =
                getDiningSession();

            const session =
                await refreshDiningSession();

            if (
                previousSession &&
                previousSession.id !== session?.id
            ) {

                clearPendingOrder();

                clearCart();

                renderTableInfo();

                showToast(
                    "Your dining session has changed."
                );

                return;

            }

            if (!session) {

                closeCart();

                await openMenuTableDialog();

                return;

            }


            // 2. Retrieve unfinished order request

            pendingOrder = getPendingOrder();


            // Never reuse a request from
            // another dining session

            if (
                pendingOrder &&
                pendingOrder.expectedSessionId !== session.id
            ) {

                clearPendingOrder();

                pendingOrder = null;

            }


            // 3. Create a new order request
            // only if no pending request exists

            if (!pendingOrder) {

                if (cart.length === 0) {

                    showToast("Your cart is empty.");

                    return;

                }

                pendingOrder =
                    createPendingOrder(session.id);

            } else {

                // A previous request may already
                // have reached the server

                const proceed = confirm(

                    "A previous order request has not " +
                    "been confirmed. Retry that original " +
                    "order safely?"

                );

                if (!proceed) {
                    return;
                }

            }


            // 4. Submit or retry the same request

            const order = await apiRequest(

                "/api/orders",

                {

                    method: "POST",

                    body: JSON.stringify(pendingOrder)

                }

            );


            // 5. Check whether cart contents
            // changed since the original request

            const cartUnchanged =

                JSON.stringify(
                    createOrderItemsSnapshot()
                ) ===

                JSON.stringify(
                    pendingOrder.items
                );


            // 6. Remove confirmed pending request

            clearPendingOrder();


            // Only clear the cart if it still
            // matches the confirmed order

            if (cartUnchanged) {

                clearCart();

            }


            // 7. Display successful confirmation

            closeCart();

            if (!cartUnchanged) {

                showToast(
                    `Order #${order.orderId} confirmed. ` +
                    "Your changed cart has been preserved."
                );

            } else if (order.duplicate) {

                showToast(
                    `Order #${order.orderId} ` +
                    "was already submitted successfully."
                );

            } else {

                showToast(
                    `Order #${order.orderId} ` +
                    "submitted successfully!"
                );

            }

        } catch (error) {

            console.error(error);


            // Definitive validation rejection:
            // allow the customer to correct the order

            if (
                pendingOrder &&
                error.status === 400
            ) {

                clearPendingOrder();

                showToast(
                    error.message ||
                    "Please check your order."
                );

            } else {

                // Preserve the pending key when
                // the result may be uncertain

                showToast(

                    pendingOrder

                        ? (
                            error.message +
                            " Review Your Orders or retry " +
                            "the original submission."
                        )

                        : (
                            error.message ||
                            "Unable to submit your order."
                        )

                );

            }

        } finally {

            isSubmittingOrder = false;

            let hasPendingOrder = false;

            try {

                hasPendingOrder =
                    Boolean(getPendingOrder());

            } catch (error) {

                console.error(error);

            }

            submitButton.disabled =

                cart.length === 0 &&
                !hasPendingOrder;

            submitButton.textContent =

                hasPendingOrder

                    ? "Retry Order"

                    : "Confirm Selection";

        }

    });

function hasPendingOrderRequest() {

    try {

        const pending = getPendingOrder();

        const session = getDiningSession();

        return Boolean(

            pending &&
            session &&
            pending.expectedSessionId === session.id

        );

    } catch (error) {

        console.error(error);

        return false;

    }

}


