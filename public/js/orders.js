
// ============================================
// 1. ELEMENTS AND STATE
// ============================================

const ordersList =
    document.getElementById("orders-list");

const ordersStatus =
    document.getElementById("orders-status");

const refreshButton =
    document.getElementById("refresh-orders");

const requestBillButton =
    document.getElementById("request-bill");

let currentOrders = [];

let currentBill = 0;

let soupNames = new Map();

let isLoadingOrders = false;


// ============================================
// 2. UTILITIES
// ============================================

function formatPrice(price) {

    return new Intl.NumberFormat("vi-VN", {

        style: "currency",

        currency: "VND"

    }).format(price);

}


function escapeHTML(value) {

    return String(value ?? "")
        .replace(/[&<>"']/g, char => ({

            "&": "&amp;",

            "<": "&lt;",

            ">": "&gt;",

            '"': "&quot;",

            "'": "&#39;"

        })[char]);

}


function formatDateTime(value) {

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {

        return "Time unavailable";

    }

    return new Intl.DateTimeFormat("en-GB", {

        day: "numeric",

        month: "short",

        hour: "2-digit",

        minute: "2-digit"

    }).format(date);

}


// ============================================
// 3. LOAD SOUP BASE NAMES
// ============================================

async function loadSoupNames() {

    try {

        const soups = await apiRequest(
            "/api/menu/broths"
        );

        soupNames = new Map(

            soups.map(soup => [

                Number(soup.id),

                soup.name

            ])

        );

    } catch (error) {

        console.error(
            "Unable to load soup names:",
            error
        );

    }

}


// ============================================
// 4. DISPLAY CUSTOMIZATIONS
// ============================================

function getCustomizationText(item) {

    let customization =
        item.customization;

    if (typeof customization === "string") {

        try {

            customization =
                JSON.parse(customization);

        } catch {

            return "";

        }

    }

    if (customization?.drink) return "Drink: " + customization.drink;

    if (
        !customization ||
        !Array.isArray(customization.soups)
    ) {

        return "";

    }

    const names = customization.soups.map(
        id => soupNames.get(Number(id))
            || `Soup #${id}`
    );

    return names.join(" + ");

}


// ============================================
// 5. CREATE ORDER ITEM
// ============================================

function createOrderItem(item) {

    const customization =
        getCustomizationText(item);

    const image = encodeURIComponent(
        item.image || ""
    );

    return `

        <article class="history-item">

            <img src="/assets/images/menu/${image}"
                 alt="${escapeHTML(item.name)}"
                 loading="lazy">

            <div>

                <h4>

                    ${escapeHTML(item.name)}

                </h4>

                <span class="history-quantity">

                    ${escapeHTML(item.quantity)}
                    ×
                    ${formatPrice(item.unitPrice)}

                </span>

                ${customization ? `

                    <p class="history-customization">

                        ${escapeHTML(customization)}

                    </p>

                ` : ""}

            </div>

            <strong class="history-price">

                ${item.status === "cancelled" ? "Cancelled" : formatPrice(item.subtotal)}
                ${item.status === "completed" ? `<small class="history-item-status">Completed</small>` : ""}

            </strong>

        </article>

    `;

}


// ============================================
// 6. CREATE ORDER CARD
// ============================================

function createOrderCard(order) {

    const status =
        order.status === "cancelled"
            ? "cancelled"
            : "";

    return `

        <article class="order-card">

            <header class="order-card-header">

                <div>

                    <h3>

                        Order #${escapeHTML(
                            String(order.id)
                                .padStart(3, "0")
                        )}

                    </h3>

                    <span class="order-time">

                        ${escapeHTML(
                            formatDateTime(
                                order.createdAt
                            )
                        )}

                    </span>

                </div>

                <span class="order-status ${status}">

                    ${escapeHTML(order.status)}

                </span>

            </header>

            <div class="order-items">

                ${order.items
                    .map(createOrderItem)
                    .join("")}

            </div>

            <footer class="order-card-footer">

                <span>Order Subtotal</span>

                <strong>

                    ${formatPrice(order.total)}

                </strong>

            </footer>

        </article>

    `;

}

// ============================================
// 7. EMPTY STATE
// ============================================

function renderEmptyOrders() {

    ordersList.innerHTML = `

        <div class="orders-empty">

            <span>星星</span>

            <h3>Your table awaits.</h3>

            <p>

                You haven't submitted any orders yet.

                Discover our signature dishes and
                begin your dining experience.

            </p>

            <a href="/menu.html">

                Explore Our Menu →

            </a>

        </div>

    `;

}

// ============================================
// 8. RENDER ORDER HISTORY
// ============================================

function renderOrders() {

    if (currentOrders.length === 0) {

        renderEmptyOrders();

        return;

    }

    ordersList.innerHTML =
        currentOrders
            .map(createOrderCard)
            .join("");

    ordersList.querySelectorAll("img")
        .forEach(image => {

            image.addEventListener(
                "error",
                () => {

                    image.src =
                        "/assets/images/hero.webp";

                },
                { once: true }
            );

        });

}


// ============================================
// 9. RENDER BILL SUMMARY
// ============================================

function renderBillSummary() {

    const activeOrders =
        currentOrders.filter(order =>
            order.status !== "cancelled"
        );

    const totalItems =
        activeOrders.reduce((sum, order) => {

            return sum + order.items.reduce(
                (itemSum, item) =>
                    itemSum + Number(item.quantity),
                0
            );

        }, 0);

    document.getElementById("bill-order-count")
        .textContent = activeOrders.length;

    document.getElementById("bill-item-count")
        .textContent = totalItems;

    document.getElementById("bill-total")
        .textContent = formatPrice(currentBill);

    requestBillButton.disabled =
        activeOrders.length === 0 ||
        currentBill <= 0;

}


// ============================================
// 10. LOAD ORDER HISTORY
// ============================================

async function loadOrders() {

    if (isLoadingOrders) {

        return;

    }

    isLoadingOrders = true;

    refreshButton.disabled = true;

    refreshButton.textContent = "Loading...";

    requestBillButton.disabled = true;

    ordersStatus.textContent =
        "Loading your orders...";

    try {

        const session =
            await refreshDiningSession();

        if (!session) {

            currentOrders = [];

            currentBill = 0;

            document.getElementById(
                "orders-table-number"
            ).textContent = "No active table";

            ordersStatus.textContent =
                "Please select your table first.";

            renderEmptyOrders();

            renderBillSummary();

            return;

        }


        // Display current table

        document.getElementById(
            "orders-table-number"
        ).textContent = `Table ${
            String(session.tableNumber)
                .padStart(2, "0")
        }`;


        // Retrieve actual order history

        const [data] = await Promise.all([

            apiRequest("/api/orders"),

            loadSoupNames()

        ]);

        if (!Array.isArray(data.orders)) {

            throw new Error(
                "Invalid order history response."
            );

        }

        currentOrders = data.orders;

        currentBill = Number(data.total || 0);


        // Update the interface

        renderOrders();

        renderBillSummary();

        ordersStatus.textContent =
            `${currentOrders.length} submitted order(s)`;

    } catch (error) {

        console.error(error);

        currentOrders = [];

        currentBill = 0;

        ordersList.replaceChildren();

        renderBillSummary();

        ordersStatus.textContent =
            error.message ||
            "Unable to load your orders. Please try again.";

    } finally {

        isLoadingOrders = false;

        refreshButton.disabled = false;

        refreshButton.textContent = "Refresh";

    }

}

// ============================================
// 11. EVENT LISTENERS
// ============================================

refreshButton.addEventListener(
    "click",
    loadOrders
);


requestBillButton.addEventListener(
    "click",
    () => {

        if (
            currentBill <= 0 ||
            isLoadingOrders
        ) {

            return;

        }

        window.location.href =
            "/payment.html";

    }
);

// Refresh when returning to the page

window.addEventListener("pageshow", event => {

    if (event.persisted) {

        loadOrders();

    }

});

// ============================================
// 12. INITIALIZE PAGE
// ============================================

loadOrders();

// ========================================
// REAL-TIME ORDER STATUS UPDATES
// ========================================

document.addEventListener(
    "xing:order-updated",
    () => {

        loadOrders();

    }
);

document.addEventListener(
    "xing:reconnected",
    () => {

        loadOrders();

    }
);
