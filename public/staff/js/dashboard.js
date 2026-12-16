
let currentStaff = null;

let currentPage = "overview";

const staffApp =
    document.getElementById("staff-app");

const authLoading =
    document.getElementById("auth-loading");

const sidebar =
    document.getElementById("staff-sidebar");

const sidebarToggle =
    document.getElementById("mobile-sidebar-toggle");

const dashboardMessage =
    document.getElementById("dashboard-message");

const pageTitles = {

    overview: "Overview",

    tables: "Table Management",

    reservations: "Reservations",

    orders: "Orders",

    requests: "Staff Requests",

    payments: "Payments",

    menu: "Menu Management",

    analytics: "Analytics"

};


// ========================================
// DASHBOARD MESSAGE
// ========================================

let messageTimer;

function showDashboardMessage(message, error = false) {

    clearTimeout(messageTimer);

    dashboardMessage.textContent = message;

    dashboardMessage.classList.toggle(
        "error",
        error
    );

    dashboardMessage.hidden = false;

    messageTimer = setTimeout(() => {

        dashboardMessage.hidden = true;

    }, 6000);

}


// ========================================
// AUTHENTICATION ERROR
// ========================================

function handleStaffError(error) {

    console.error(error);

    if (error.status === 401) {

        window.location.replace(
            "/staff/login.html"
        );

        return;

    }

    showDashboardMessage(
        error.message || "Something went wrong.",
        true
    );

}


// ========================================
// SAFE HTML
// ========================================

function escapeHTML(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}


// ========================================
// FORMAT PRICE AND DATE
// ========================================

function formatPrice(amount) {

    return new Intl.NumberFormat("vi-VN", {

        style: "currency",

        currency: "VND"

    }).format(Number(amount));

}

function formatDateTime(value) {

    if (!value) {
        return "—";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("en-GB", {

        timeZone: "Asia/Ho_Chi_Minh",

        dateStyle: "short",

        timeStyle: "short"

    });

}


// ========================================
// MOBILE NAVIGATION
// ========================================

function closeSidebar() {

    sidebar.classList.remove("open");

    sidebarToggle.setAttribute(
        "aria-expanded",
        "false"
    );

}

sidebarToggle.addEventListener("click", () => {

    const open = sidebar.classList.toggle("open");

    sidebarToggle.setAttribute(
        "aria-expanded",
        String(open)
    );

});

document.addEventListener("click", event => {

    if (
        sidebar.classList.contains("open") &&
        !sidebar.contains(event.target) &&
        !sidebarToggle.contains(event.target)
    ) {

        closeSidebar();

    }

});


// ========================================
// DASHBOARD NAVIGATION
// ========================================

function navigateTo(page) {

    if (!Object.hasOwn(pageTitles, page)) {
        return;
    }

    if (
        ["menu", "analytics"].includes(page) &&
        currentStaff?.role !== "manager"
    ) {

        showDashboardMessage(
            "Manager permission required.",
            true
        );

        return;

    }

    currentPage = page;

    document.querySelectorAll(".staff-page")
        .forEach(section => {

            section.hidden =
                section.id !== `page-${page}`;

        });

    document.querySelectorAll(".nav-item")
        .forEach(button => {

            const active =
                button.dataset.page === page;

            button.classList.toggle(
                "active",
                active
            );

            if (active) {

                button.setAttribute(
                    "aria-current",
                    "page"
                );

            } else {

                button.removeAttribute(
                    "aria-current"
                );

            }

        });

    document.getElementById(
        "header-page-title"
    ).textContent = pageTitles[page];

    closeSidebar();
    window.scrollTo(0, 0);

    if (page === "orders") {
        loadStaffOrders();
    }
    if (page === "reservations") {
        loadReservations();
    }
    if (page === "requests") {
        loadStaffRequests();
    }
        if (page === "payments") {
        loadStaffRequests();
    }
    if (
        page === "menu" &&
        currentStaff?.role === "manager"
    ) {

        loadManagerMenu();
    }
    if (
        page === "analytics" &&
        currentStaff?.role === "manager"
    ) {

        loadAnalytics();

    }

}

let reservationRequest = 0;
const pendingReservationChanges = new Set();
const rescheduleDialog = document.getElementById("reschedule-dialog");
const rescheduleForm = document.getElementById("reschedule-form");
const rescheduleError = document.getElementById("reschedule-error");
const rescheduleSave = rescheduleForm.querySelector('button[type="submit"]');
const rescheduleCancel = document.getElementById("cancel-reschedule");

function openRescheduleDialog(reservation) {
    const [date, time] = reservation.reserved_for.split(" ");
    const dateInput = rescheduleForm.elements.date;
    dateInput.min = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    dateInput.value = date;
    rescheduleForm.elements.time.value = time;
    rescheduleForm.dataset.reservationId = reservation.id;
    document.getElementById("reschedule-title").textContent = `Reschedule reservation #${reservation.id}`;
    rescheduleError.hidden = true;
    rescheduleDialog.showModal();
}

rescheduleCancel.addEventListener("click", () => rescheduleDialog.close());
rescheduleDialog.addEventListener("cancel", event => {
    if (rescheduleSave.disabled) {
        event.preventDefault();
    }
});

rescheduleForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (rescheduleSave.disabled) {
        return;
    }

    const id = Number(rescheduleForm.dataset.reservationId);
    rescheduleSave.disabled = true;
    rescheduleCancel.disabled = true;
    rescheduleError.hidden = true;

    try {
        await staffApiRequest(`/api/staff/reservations/${id}/reschedule`, {
            method: "PATCH",
            body: JSON.stringify(Object.fromEntries(new FormData(rescheduleForm)))
        });
        rescheduleDialog.close();
        showDashboardMessage("Reservation rescheduled.");
        document.getElementById("refresh-reservations").focus();
        await loadReservations();
    } catch (error) {
        rescheduleError.textContent = error.message;
        rescheduleError.hidden = false;
        if (error.status === 401) {
            handleStaffError(error);
        }
    } finally {
        rescheduleSave.disabled = false;
        rescheduleCancel.disabled = false;
    }
});

async function changeReservation(id, deleting, buttons) {
    if (pendingReservationChanges.has(id)) {
        return;
    }
    if (deleting && !confirm(`Permanently delete reservation #${id}?`)) {
        return;
    }

    pendingReservationChanges.add(id);
    for (const button of buttons) {
        button.disabled = true;
    }

    try {
        const url = `/api/staff/reservations/${id}`;
        await staffApiRequest(deleting ? url : `${url}/complete`, {
            method: deleting ? "DELETE" : "PATCH"
        });
        showDashboardMessage(deleting ? "Reservation deleted." : "Reservation marked as completed.");
    } catch (error) {
        handleStaffError(error);
    } finally {
        pendingReservationChanges.delete(id);
        await loadReservations();
    }
}

async function loadReservations() {
    const request = ++reservationRequest;
    const status = document.getElementById("reservation-list-status");
    const list = document.getElementById("reservation-list");
    status.textContent = "Loading reservations...";

    try {
        const reservations = await staffApiRequest("/api/staff/reservations");
        if (request !== reservationRequest) {
            return;
        }

        const rows = reservations.map(reservation => {
            const row = document.createElement("tr");
            const values = [
                `#${reservation.id}`,
                reservation.reserved_for,
                reservation.guest_name,
                reservation.phone,
                reservation.party_size,
                reservation.completed ? "Completed" : "Pending"
            ];

            for (const value of values) {
                const cell = row.insertCell();
                if (row.cells.length === 3) cell.translate = false;
                cell.textContent = value;
            }

            const actions = row.insertCell();
            const controls = document.createElement("div");
            controls.className = "reservation-actions";
            const buttons = [];
            const availableActions = reservation.completed
                ? ["Delete"]
                : ["Reschedule", "Mark complete", "Delete"];

            for (const label of availableActions) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "outline-button";
                button.textContent = label;
                button.setAttribute("aria-label", `${label} reservation #${reservation.id}`);
                button.disabled = pendingReservationChanges.has(reservation.id);
                button.addEventListener("click", () => {
                    if (label === "Reschedule") {
                        openRescheduleDialog(reservation);
                    } else {
                        changeReservation(reservation.id, label === "Delete", buttons);
                    }
                });
                controls.append(button);
                buttons.push(button);
            }

            actions.append(controls);
            return row;
        });
        list.replaceChildren(...rows);
        status.textContent = rows.length ? "" : "No reservations yet.";
    } catch (error) {
        if (request === reservationRequest) {
            list.replaceChildren();
            status.textContent = error.message;
            if (error.status === 401) {
                handleStaffError(error);
            }
        }
    }
}

document.getElementById("refresh-reservations")
    .addEventListener("click", loadReservations);

document.querySelectorAll(".nav-item")
    .forEach(button => {

        button.addEventListener("click", () => {

            navigateTo(button.dataset.page);

        });

    });

document.querySelectorAll("[data-navigate]")
    .forEach(button => {

        button.addEventListener("click", () => {

            navigateTo(button.dataset.navigate);

        });

    });

document.getElementById("notification-button")
    .addEventListener("click", () => {

        navigateTo("requests");

    });


// ========================================
// RENDER STAFF INFORMATION
// ========================================

function renderStaffInformation() {

    const fullName = currentStaff.fullName;

    const role = currentStaff.role === "manager"
        ? "Restaurant Manager"
        : "Restaurant Staff";

    document.getElementById(
        "sidebar-staff-name"
    ).textContent = fullName;

    document.getElementById(
        "sidebar-staff-role"
    ).textContent = role;

    document.getElementById(
        "welcome-staff-name"
    ).textContent = fullName;

    document.getElementById(
        "staff-avatar"
    ).textContent =
        fullName.charAt(0).toUpperCase();

    document.getElementById(
        "manager-navigation"
    ).hidden =
        currentStaff.role !== "manager";

    document.getElementById(
        "dashboard-date"
    ).textContent =
        new Date().toLocaleDateString("en-GB", {

            timeZone: "Asia/Ho_Chi_Minh",

            weekday: "long",

            day: "numeric",

            month: "long",

            year: "numeric"

        });

}
// ========================================
// LOGOUT
// ========================================

async function signOutStaff(button, confirmation) {

    if (!confirm(confirmation)) {
        return;
    }

    button.disabled = true;

    try {

        await staffLogout();

    } catch (error) {

        handleStaffError(error);

        button.disabled = false;

    }

}

document.getElementById("staff-logout")
    .addEventListener("click", event => {

        signOutStaff(
            event.currentTarget,
            "Sign out of the Staff Portal?"
        );

    });

document.getElementById("staff-switch-account")
    .addEventListener("click", event => {

        signOutStaff(
            event.currentTarget,
            "Sign out and switch staff accounts?"
        );

    });


// ========================================
// INITIALIZE STAFF DASHBOARD
// ========================================

async function initializeDashboard() {

    try {

        currentStaff = await getCurrentStaff();

        if (!currentStaff) {

            window.location.replace(
                "/staff/login.html"
            );

            return;

        }

        renderStaffInformation();

        authLoading.hidden = true;

        staffApp.hidden = false;

        navigateTo("overview");
        await refreshDashboardData();
        window.connectStaffRealtime?.();

    } catch (error) {

        console.error(error);

        document.getElementById(
            "auth-loading-message"
        ).textContent =
            "Unable to verify staff access. Please try again.";

    }

}

initializeDashboard();


// ========================================
// RESTAURANT DATA
// ========================================

let restaurantTables = [];

let selectedTableId = null;

let isLoadingTables = false;
let isManagingAccessCode = false;
let isCancellingTable = false;

const generatedAccessCodes = new Map();
const tableStatusLabels = {

    available: "Available",

    reserved: "Code Issued",

    occupied: "Occupied"

};


// ========================================
// LOAD DASHBOARD STATISTICS
// ========================================

async function loadOverview() {

    const data = await staffApiRequest(
        "/api/staff/overview"
    );

    document.getElementById(
        "stat-tables"
    ).textContent =
        `${data.occupiedTables} / ${data.totalTables}`;

    document.getElementById(
        "stat-orders"
    ).textContent =
        data.pendingOrders;

    document.getElementById(
        "stat-revenue"
    ).textContent =
        formatPrice(data.todayRevenue);

    document.getElementById(
        "stat-requests"
    ).textContent =
        data.staffRequests ?? "—";

    updateCountBadge(
        document.getElementById("nav-table-count"),
        data.occupiedTables
    );

    updateCountBadge(
        document.getElementById("nav-order-count"),
        data.openOrders ?? data.pendingOrders
    );

    updateRequestCount(
        Number(data.openRequests ?? data.staffRequests ?? 0)
    );
}

function updateCountBadge(element, count) {

    const value = Number(count);

    element.textContent =
        Number.isFinite(value) ? String(value) : "0";

    element.hidden =
        !Number.isFinite(value) || value <= 0;

}

// ========================================
// CREATE TABLE ILLUSTRATION
// ========================================

function createTableIllustration(table) {

    const colors = {

        available: {

            table: "#527858",

            chair: "#a0b59b"

        },

        reserved: {

            table: "#b88731",

            chair: "#d7bf88"

        },

        occupied: {

            table: "#781f26",

            chair: "#c69696"

        }

    };

    const color =
        colors[table.status] || colors.available;

    const number = String(
        Number(table.tableNumber)
    ).padStart(2, "0");

    const chairs = Array.from(

        { length: 8 },

        (_, index) => `

            <rect

                x="43"

                y="2"

                width="14"

                height="13"

                rx="3"

                fill="${color.chair}"

                transform="rotate(
                    ${index * 45} 50 50
                )"

            />

        `

    ).join("");

    return `

        <svg viewBox="0 0 100 100"
             aria-hidden="true">

            ${chairs}

            <circle
                cx="50"
                cy="50"
                r="30"
                fill="${color.table}"
            />

            <circle
                cx="50"
                cy="50"
                r="24"
                fill="none"
                stroke="#ffffff55"
            />

            <text

                x="50"

                y="56"

                text-anchor="middle"

                fill="#ffffff"

                font-size="18"

                font-weight="600"

            >

                ${number}

            </text>

        </svg>

    `;

}


// ========================================
// RENDER TABLE CARDS
// ========================================

function renderTableCards(containerId) {

    const container =
        document.getElementById(containerId);

    if (!restaurantTables.length) {

        container.innerHTML = `
            <p class="empty-message">
                No restaurant tables found.
            </p>
        `;

        return;

    }

    container.innerHTML = restaurantTables.map(table => {

        const selected =
            table.id === selectedTableId;

        return `

            <button

                type="button"

                class="table-card
                    ${selected ? "selected" : ""}"

                data-table-id="${Number(table.id)}"

                aria-pressed="${selected}"

            >

                ${createTableIllustration(table)}

                <strong>

                    Table ${String(
                        Number(table.tableNumber)
                    ).padStart(2, "0")}

                </strong>

                <span class="table-status
                    ${escapeHTML(table.status)}">

                    ${escapeHTML(
                        tableStatusLabels[table.status]
                    )}

                </span>

                <small>

                    ${table.status === "occupied"

                        ? formatPrice(table.billTotal)

                        : "Ready for service"}

                </small>

            </button>

        `;

    }).join("");


    container.querySelectorAll(".table-card")
        .forEach(button => {

            button.addEventListener("click", () => {

                selectedTableId =
                    Number(button.dataset.tableId);

                navigateTo("tables");

                renderRestaurantTables();

            });

        });

}


// ========================================
// RENDER TABLE DETAILS
// ========================================

// ========================================
// GENERATE TABLE ACCESS CODE
// ========================================

async function generateTableAccessCode(tableId) {

    if (isManagingAccessCode || isLoadingTables) {
        return;
    }

    const table = restaurantTables.find(

        item => item.id === tableId

    );

    if (!table || table.status === "occupied") {

        showDashboardMessage(
            "This table is not available.",
            true
        );

        return;

    }


    // Confirm replacement of existing code

    if (table.status === "reserved") {

        const confirmed = confirm(

            "Generate a new access code? " +

            "The previous code will be replaced."

        );

        if (!confirmed) {
            return;
        }

    }

    isManagingAccessCode = true;

    generatedAccessCodes.delete(tableId);

    renderTableDetails();

    try {

        const result = await staffApiRequest(

            `/api/staff/tables/${tableId}/access-code`,

            {

                method: "POST"

            }

        );


        // Temporarily retain generated code

        generatedAccessCodes.set(tableId, {

            code: result.code,

            expiresAt: result.expiresAt,

            validForMinutes:
                result.validForMinutes

        });


        showDashboardMessage(

            `Access code generated for Table ${
                String(result.tableNumber)
                    .padStart(2, "0")
            }.`

        );


        // Refresh real database information

        await refreshDashboardData();

    } catch (error) {

        generatedAccessCodes.delete(tableId);

        await refreshDashboardData();

        handleStaffError(error);

    } finally {

        isManagingAccessCode = false;

        renderTableDetails();

    }

}


// ========================================
// REVOKE TABLE ACCESS CODE
// ========================================

async function revokeTableAccessCode(tableId) {

    if (isManagingAccessCode || isLoadingTables) {
        return;
    }

    const confirmed = confirm(

        "Revoke this table's access code? " +

        "Customers will no longer be able " +

        "to activate this table using that code."

    );

    if (!confirmed) {
        return;
    }

    isManagingAccessCode = true;

    generatedAccessCodes.delete(tableId);

    renderTableDetails();

    try {

        await staffApiRequest(

            `/api/staff/tables/${tableId}/access-code`,

            {

                method: "DELETE"

            }

        );

        showDashboardMessage(
            "Access code revoked successfully."
        );

        await refreshDashboardData();

    } catch (error) {

        await refreshDashboardData();

        handleStaffError(error);

    } finally {

        isManagingAccessCode = false;

        renderTableDetails();

    }

}

// ========================================
// CANCEL ACTIVE TABLE SESSION
// ========================================

async function cancelTableSession(tableId) {

    if (isCancellingTable || isLoadingTables) {
        return;
    }

    const table = restaurantTables.find(
        item => item.id === tableId
    );

    if (!table || table.status !== "occupied") {

        showDashboardMessage(
            "This table has no active session.",
            true
        );

        return;

    }

    const tableNumber = String(
        table.tableNumber
    ).padStart(2, "0");

    const confirmed = confirm(

        `End the active dining session for Table ${tableNumber}? ` +
        "The customer will lose access to ordering and payment. " +
        "Existing orders will remain recorded. Continue?"

    );

    if (!confirmed) {
        return;
    }

    isCancellingTable = true;

    renderTableDetails();

    try {

        await staffApiRequest(

            `/api/staff/tables/${tableId}/session`,

            {

                method: "DELETE"

            }

        );

        showDashboardMessage(
            `Table ${tableNumber} session cancelled. ` +
            "Existing orders were retained."
        );

        await refreshDashboardData();

    } catch (error) {

        handleStaffError(error);

    } finally {

        isCancellingTable = false;

        renderTableDetails();

    }

}


// ========================================
// COPY ACCESS CODE
// ========================================

async function copyTableAccessCode(tableId) {

    const access = getDisplayedAccessCode(tableId);

    if (!access) {

        showDashboardMessage(
            "Access code is no longer available.",
            true
        );

        renderTableDetails();

        return;

    }

    try {

        await navigator.clipboard.writeText(
            access.code
        );

        showDashboardMessage(
            "Access code copied to clipboard."
        );

    } catch (error) {

        showDashboardMessage(
            "Unable to copy. Please copy the code manually.",
            true
        );

    }

}


// ========================================
// CHECK TEMPORARILY STORED ACCESS CODE
// ========================================

function getDisplayedAccessCode(tableId) {

    const access =
        generatedAccessCodes.get(tableId);

    const table = restaurantTables.find(

        item => item.id === tableId

    );

    if (!access) {
        return null;
    }

    const expiry =
        new Date(access.expiresAt).getTime();

    const serverExpiry =
        new Date(table?.codeExpiresAt).getTime();

    if (

        !table ||

        table.status !== "reserved" ||

        !Number.isFinite(expiry) ||

        expiry <= Date.now() ||

        expiry !== serverExpiry

    ) {

        generatedAccessCodes.delete(tableId);

        return null;

    }

    return access;

}


function renderTableDetails() {

    const panel =
        document.getElementById("table-details");

    const table = restaurantTables.find(

        item => item.id === selectedTableId

    );

    if (!table) {

        panel.innerHTML = `

            <h2>Table Details</h2>

            <p>
                Select a table to view its information.
            </p>

        `;

        return;

    }

    const number = String(
        table.tableNumber
    ).padStart(2, "0");

    const occupied =
        table.status === "occupied";

    const reserved =
        table.status === "reserved";

    const access =
        isManagingAccessCode
            ? null
            : getDisplayedAccessCode(table.id);


    // Render table information

    panel.innerHTML = `

        <span class="eyebrow">
            RESTAURANT TABLE
        </span>

        <div class="table-detail-illustration">

            ${createTableIllustration(table)}

        </div>

        <h2>Table ${number}</h2>

        <span class="table-status
            ${escapeHTML(table.status)}">

            ${escapeHTML(
                tableStatusLabels[table.status]
            )}

        </span>

        <p>

            ${occupied

                ? "Customer dining session is active."

                : reserved

                    ? "Waiting for customer verification."

                    : "Ready to welcome new customers."}

        </p>


        ${occupied ? `

            <div class="detail-row">

                <span>Session ID</span>

                <strong>
                    #${Number(table.sessionId)}
                </strong>

            </div>

            <div class="detail-row">

                <span>Started At</span>

                <strong>

                    ${escapeHTML(
                        formatDateTime(table.startedAt)
                    )}

                </strong>

            </div>

            <div class="detail-row">

                <span>Total Orders</span>

                <strong>
                    ${Number(table.orderCount)}
                </strong>

            </div>

            <div class="detail-row">

                <span>Current Bill</span>

                <strong>
                    ${formatPrice(table.billTotal)}
                </strong>

            </div>

            ${table.sessionExpired ? `

                <p class="dashboard-message error">

                    Session expired. Customer can
                    complete payment but cannot
                    submit new orders.

                </p>

            ` : ""}

            <div class="details-actions">

                <button

                    id="view-table-orders"

                    class="outline-button"

                >

                    View Orders →

                </button>

                <button

                    id="cancel-table-session"

                    class="danger-outline-button"

                    ${isCancellingTable
                        ? "disabled"
                        : ""}

                >

                    ${isCancellingTable
                        ? "Cancelling Session..."
                        : "Cancel Table Session"}

                </button>

            </div>

        ` : `

            <div class="detail-row">

                <span>Access Code</span>

                <strong>

                    ${reserved

                        ? "Issued"

                        : "Not issued"}

                </strong>

            </div>


            ${reserved ? `

                <div class="detail-row">

                    <span>Expires At</span>

                    <strong>

                        ${escapeHTML(
                            formatDateTime(
                                table.codeExpiresAt
                            )
                        )}

                    </strong>

                </div>

            ` : ""}


            ${access ? `

                <div class="access-code-box">

                    <small>
                        TEMPORARY ACCESS CODE
                    </small>

                    <strong class="access-code-value">

                        ${escapeHTML(access.code)}

                    </strong>

                    <small>

                        Single use · Valid until

                        ${escapeHTML(
                            formatDateTime(access.expiresAt)
                        )}

                    </small>

                    <button

                        id="copy-table-code"

                        class="outline-button copy-code-button"

                    >

                        Copy Code

                    </button>

                </div>

                <p class="access-code-instructions">

                    Ask the customer to scan their
                    table QR code and enter this
                    six-digit access code.

                </p>

            ` : reserved && !isManagingAccessCode ? `

                <p class="access-code-instructions">

                    An access code has already been issued.
                    Generate a new one if you no longer
                    have the original code.

                </p>

            ` : ""}


            <div class="details-actions">

                <button

                    id="generate-table-code"

                    class="primary-button"

                    ${isManagingAccessCode
                        ? "disabled"
                        : ""}

                >

                    ${isManagingAccessCode

                        ? "Processing..."

                        : reserved

                            ? "Generate New Code"

                            : "Generate Access Code"}

                </button>


                ${reserved ? `

                    <button

                        id="revoke-table-code"

                        class="danger-outline-button"

                        ${isManagingAccessCode
                            ? "disabled"
                            : ""}

                    >

                        Revoke Access Code

                    </button>

                ` : ""}

            </div>

        `}

    `;


    // Attach button events

    document.getElementById("generate-table-code")
        ?.addEventListener("click", () => {

            generateTableAccessCode(table.id);

        });


    document.getElementById("revoke-table-code")
        ?.addEventListener("click", () => {

            revokeTableAccessCode(table.id);

        });


    document.getElementById("copy-table-code")
        ?.addEventListener("click", () => {

            copyTableAccessCode(table.id);

        });


    document.getElementById("view-table-orders")
        ?.addEventListener("click", () => {

            populateOrderTableFilter();

            orderTableFilter.value =
                String(table.id);

            orderStatusFilter.value = "all";

            navigateTo("orders");

        });

    document.getElementById("cancel-table-session")
        ?.addEventListener("click", () => {

            cancelTableSession(table.id);

        });

}


// ========================================
// RENDER ALL RESTAURANT TABLES
// ========================================

function renderRestaurantTables() {

    renderTableCards("overview-tables");

    renderTableCards("staff-tables-grid");

    renderTableDetails();

}


// ========================================
// LOAD RESTAURANT TABLES
// ========================================

async function loadRestaurantTables() {

    if (isLoadingTables) {
        return;
    }

    isLoadingTables = true;

    const refreshButton =
        document.getElementById("refresh-tables");

    refreshButton.disabled = true;

    refreshButton.textContent = "Refreshing...";

    try {

        restaurantTables =
            await staffApiRequest(
                "/api/staff/tables"
            );
        for (const tableId of generatedAccessCodes.keys()) {

            getDisplayedAccessCode(tableId);

        }
        if (

            selectedTableId === null &&

            restaurantTables.length > 0

        ) {

            selectedTableId =
                restaurantTables[0].id;

        }

        renderRestaurantTables();

    } finally {

        isLoadingTables = false;

        refreshButton.disabled = false;

        refreshButton.textContent =
            "Refresh Tables";

    }

}


// ========================================
// REFRESH DASHBOARD DATA
// ========================================

async function refreshDashboardData() {

    try {

        await Promise.all([

            loadOverview(),

            loadRestaurantTables()

        ]);

    } catch (error) {

        handleStaffError(error);

    }

}

document.getElementById("refresh-tables")
    .addEventListener(
        "click",
        refreshDashboardData
    );
setInterval(() => {

    if (!currentStaff || isManagingAccessCode) {
        return;
    }

    const previousSize =
        generatedAccessCodes.size;

    for (const tableId of generatedAccessCodes.keys()) {

        getDisplayedAccessCode(tableId);

    }

    if (
        previousSize !== generatedAccessCodes.size
    ) {

        renderTableDetails();

    }

}, 1000);

// ========================================
// STAFF ORDER MANAGEMENT
// ========================================

let staffOrders = [];

let isLoadingStaffOrders = false;

let isUpdatingOrder = false;

let reloadStaffOrders = false;

const staffSoupNames = new Map();

const orderStatusLabels = {

    submitted: "New Order",

    preparing: "Preparing",

    served: "Served",

    cancelled: "Cancelled"

};

const orderStatusFilter =
    document.getElementById("order-status-filter");

const orderTableFilter =
    document.getElementById("order-table-filter");


// ========================================
// LOAD SOUP BASE NAMES
// ========================================

async function loadStaffSoupNames() {

    const broths = await staffApiRequest(
        "/api/menu/broths"
    );

    for (const broth of broths) {

        staffSoupNames.set(
            Number(broth.id),
            broth.name
        );

    }

}


// ========================================
// DISPLAY DUO POT CUSTOMIZATION
// ========================================

function formatStaffCustomization(item) {

    if (item.customization?.drink) return item.customization.drink;

    const soups = item.customization?.soups;

    if (!Array.isArray(soups)) {
        return "";
    }

    return soups.map(id =>

        staffSoupNames.get(Number(id)) ||
        `Soup #${Number(id)}`

    ).join(" + ");

}


// ========================================
// POPULATE TABLE FILTER
// ========================================

function populateOrderTableFilter() {

    const previousValue =
        orderTableFilter.value;

    orderTableFilter.replaceChildren(

        new Option("All Tables", "all")

    );

    for (const table of restaurantTables) {

        orderTableFilter.add(

            new Option(

                `Table ${
                    String(table.tableNumber)
                        .padStart(2, "0")
                }`,

                String(table.id)

            )

        );

    }

    const exists = Array.from(
        orderTableFilter.options
    ).some(option =>

        option.value === previousValue

    );

    orderTableFilter.value =
        exists ? previousValue : "all";

}


// ========================================
// RENDER ORDER STATISTICS
// ========================================

function renderStaffOrderStats() {

    for (const status of [

        "submitted",

        "preparing",

        "served"

    ]) {

        document.getElementById(
            `orders-${status}`
        ).textContent =

            staffOrders.filter(
                order => order.status === status
            ).length;

    }

}


// ========================================
// RENDER INDIVIDUAL ORDER
// ========================================

function createStaffOrderCard(order) {

    const tableNumber = String(
        order.tableNumber
    ).padStart(2, "0");

    const canCancelItem =

        !order.isPaid &&

        order.sessionStatus === "active" &&

        order.status !== "cancelled";

    const canCancel = canCancelItem && order.status !== "served";

    const itemsHTML = order.items.map(item => {

        const customization =
            formatStaffCustomization(item);

        const cancelled = item.status === "cancelled";
        const completed = item.status === "completed";
        const itemAction = (status, label) => `
            <button type="button" class="order-item-action"
                data-order-id="${Number(order.id)}"
                data-order-item-id="${Number(item.id)}"
                data-order-item-status="${status}"
                aria-label="${label}: ${escapeHTML(item.name)}"
                ${isUpdatingOrder ? "disabled" : ""}>
                ${label}
            </button>
        `;

        return `

            <div class="staff-order-item">

                <img

                    src="/assets/images/menu/${
                        escapeHTML(
                            encodeURIComponent(
                                item.image || ""
                            )
                        )
                    }"

                    alt="${escapeHTML(item.name)}"

                    loading="lazy"

                >

                <div class="order-item-info">

                    <strong>

                        ${escapeHTML(item.name)}

                    </strong>

                    <small>

                        Quantity: ${Number(item.quantity)}

                    </small>

                    ${customization ? `

                        <small>

                            ${item.customization?.drink ? "Drink" : "Soup Bases"}:
                            ${escapeHTML(customization)}

                        </small>

                    ` : ""}

                </div>

                <div class="order-item-controls">
                    <span class="order-item-price">
                        ${cancelled ? "Excluded from bill" : formatPrice(item.subtotal)}
                    </span>
                    <small class="order-item-status ${cancelled ? "cancelled" : completed ? "completed" : ""}">
                        ${cancelled ? "Cancelled" : completed ? "Completed" : "Pending"}
                    </small>
                    ${!cancelled && (!completed || canCancelItem) ? `
                        <div class="order-item-actions">
                            ${completed ? "" : itemAction("completed", "Mark complete")}
                            ${canCancelItem ? itemAction("cancelled", "Remove") : ""}
                        </div>
                    ` : ""}
                </div>

            </div>

        `;

    }).join("");


    return `

        <article class="staff-order-card">

            <div class="staff-order-header">

                <div>

                    <h2>
                        Order #${Number(order.id)}
                    </h2>

                    <p>Table ${tableNumber}</p>

                    <p>

                        ${escapeHTML(
                            formatDateTime(order.createdAt)
                        )}

                    </p>

                </div>

                <span class="order-status-label
                    ${escapeHTML(order.status)}">

                    ${escapeHTML(
                        orderStatusLabels[order.status]
                    )}

                </span>

            </div>


            <div class="staff-order-items">

                ${itemsHTML}

            </div>


            <div class="staff-order-footer">

                <div class="staff-order-total">

                    <span>Order Total</span>

                    <strong>

                        ${formatPrice(order.total)}

                    </strong>

                </div>

                <span class="order-payment-label
                    ${order.isPaid ? "paid" : ""}">

                    ${order.status === "cancelled"

                        ? "Excluded from bill"

                        : order.isPaid

                            ? "✓ Payment completed"

                            : "Payment pending"}

                </span>


                <div class="staff-order-actions">

                    ${order.status === "submitted" ? `

                        <button

                            class="primary-button"

                            data-order-id="${Number(order.id)}"

                            data-order-status="preparing"

                            ${isUpdatingOrder
                                ? "disabled"
                                : ""}

                        >

                            Start Preparing

                        </button>

                    ` : ""}


                    ${order.status === "preparing" ? `

                        <button

                            class="primary-button"

                            data-order-id="${Number(order.id)}"

                            data-order-status="served"

                            ${isUpdatingOrder
                                ? "disabled"
                                : ""}

                        >

                            Mark as Served

                        </button>

                    ` : ""}


                    ${canCancel ? `

                        <button

                            class="danger-outline-button"

                            data-order-id="${Number(order.id)}"

                            data-order-status="cancelled"

                            ${isUpdatingOrder
                                ? "disabled"
                                : ""}

                        >

                            Cancel Order

                        </button>

                    ` : ""}


                    ${order.status === "served" ? `

                        <span class="order-completed-message">

                            ✓ Successfully served

                        </span>

                    ` : ""}

                </div>

            </div>

        </article>

    `;

}


// ========================================
// RENDER ALL STAFF ORDERS
// ========================================

function renderStaffOrders() {

    const container =
        document.getElementById("staff-orders");

    const selectedStatus =
        orderStatusFilter.value;

    const filteredOrders = staffOrders.filter(order =>

        selectedStatus === "all" ||

        order.status === selectedStatus

    );

    document.getElementById(
        "staff-order-count"
    ).textContent =

        `Showing ${filteredOrders.length} order(s)`;

    if (!filteredOrders.length) {

        container.innerHTML = `

            <p class="empty-message">

                No matching orders found.

            </p>

        `;

        return;

    }

    container.innerHTML = filteredOrders.map(createStaffOrderCard).join("");


    // Attach order action events

    container.querySelectorAll(
        "[data-order-status], [data-order-item-status]"
    ).forEach(button => {

        button.addEventListener("click", () => {

            updateStaffOrderStatus(

                Number(button.dataset.orderId),

                button.dataset.orderItemStatus || button.dataset.orderStatus,

                button.dataset.orderItemId

            );

        });

    });

}


// ========================================
// LOAD CUSTOMER ORDERS
// ========================================

async function loadStaffOrders() {

    if (isLoadingStaffOrders) {

        reloadStaffOrders = true;

        return;

    }

    isLoadingStaffOrders = true;

    const refreshButton =
        document.getElementById(
            "refresh-staff-orders"
        );

    refreshButton.disabled = true;

    refreshButton.textContent = "Refreshing...";

    try {

        populateOrderTableFilter();

        const parameters = new URLSearchParams();

        if (orderTableFilter.value !== "all") {

            parameters.set(

                "tableId",

                orderTableFilter.value

            );

        }

        const query = parameters.toString();

        if (!staffSoupNames.size) {

            await loadStaffSoupNames();

        }

        staffOrders = await staffApiRequest(

            `/api/staff/orders${query ? `?${query}` : ""}`

        );

        renderStaffOrderStats();

        renderStaffOrders();

    } catch (error) {

        handleStaffError(error);

    } finally {

        isLoadingStaffOrders = false;

        refreshButton.disabled = false;

        refreshButton.textContent = "Refresh Orders";

        if (reloadStaffOrders) {

            reloadStaffOrders = false;

            await loadStaffOrders();

        }

    }

}


// ========================================
// UPDATE ORDER STATUS
// ========================================

async function updateStaffOrderStatus(
    orderId,
    status,
    itemId
) {

    if (isUpdatingOrder) {
        return;
    }

    if (status === "cancelled") {

        const confirmed = confirm(

            itemId
                ? "Remove this dish and its full quantity from the customer's bill?"
                : `Cancel Order #${orderId}? This order will be removed from the customer's bill.`

        );

        if (!confirmed) {
            return;
        }

    }

    isUpdatingOrder = true;

    renderStaffOrders();

    try {

        await staffApiRequest(

            itemId
                ? `/api/staff/orders/${orderId}/items/${itemId}/status`
                : `/api/staff/orders/${orderId}/status`,

            {

                method: "PATCH",

                body: JSON.stringify({

                    status

                })

            }

        );

        showDashboardMessage(

            itemId
                ? (status === "cancelled" ? "Dish removed from the bill." : "Dish marked complete.")
                : `Order #${orderId} updated successfully.`

        );

    } catch (error) {

        handleStaffError(error);

    } finally {

        isUpdatingOrder = false;

        await loadStaffOrders();

        await refreshDashboardData();

        renderStaffOrders();

    }

}


// ========================================
// FILTER AND REFRESH EVENTS
// ========================================

orderStatusFilter.addEventListener(
    "change",
    renderStaffOrders
);

orderTableFilter.addEventListener(
    "change",
    loadStaffOrders
);

document.getElementById(
    "refresh-staff-orders"
).addEventListener(
    "click",
    loadStaffOrders
);

// ========================================
// CUSTOMER ASSISTANCE MANAGEMENT
// ========================================

let staffRequests = [];

let isLoadingStaffRequests = false;

let isUpdatingStaffRequest = false;

const requestTypeLabels = {

    general: "General Assistance",

    broth: "Refill Soup",

    water: "Drinking Water",

    utensils: "Utensils",

    cleaning: "Clean Table",

    other: "Other Assistance"

};

const requestStatusLabels = {

    pending: "Pending",

    acknowledged: "Acknowledged",

    completed: "Completed",

    cancelled: "Cancelled"

};

const requestStatusFilter =
    document.getElementById(
        "request-status-filter"
    );


// ========================================
// RENDER REQUEST STATISTICS
// ========================================

function renderStaffRequestStats() {

    for (const status of [

        "pending",

        "acknowledged",

        "completed"

    ]) {

        document.getElementById(
            `requests-${status}`
        ).textContent =

            staffRequests.filter(
                request =>
                    request.status === status
            ).length;

    }

}


// ========================================
// CREATE REQUEST CARD
// ========================================

function createStaffRequestCard(request) {

    const tableNumber = String(
        request.tableNumber
    ).padStart(2, "0");

    const pending =
        request.status === "pending";

    const acknowledged =
        request.status === "acknowledged";

    return `

        <article class="staff-request-card
            ${escapeHTML(request.status)}">

            <div class="staff-request-card-header">

                <div>

                    <h2>Table ${tableNumber}</h2>

                    <p>

                        Request #${Number(request.id)}

                    </p>

                    <p>

                        ${escapeHTML(
                            formatDateTime(
                                request.createdAt
                            )
                        )}

                    </p>

                </div>

                <span class="request-label
                    ${escapeHTML(request.status)}">

                    ${escapeHTML(
                        requestStatusLabels[
                            request.status
                        ]
                    )}

                </span>

            </div>


            <div class="staff-request-card-content">

                <h3>

                    ${escapeHTML(
                        requestTypeLabels[
                            request.requestType
                        ]
                    )}

                </h3>

                ${request.note ? `

                    <p class="staff-customer-note" translate="no">

                        ${escapeHTML(request.note)}

                    </p>

                ` : ""}

                ${request.sessionStatus !== "active" ? `

                    <p class="dashboard-message">

                        This dining session is closed.

                    </p>

                ` : ""}

                ${request.assignedStaff ? `

                    <div class="detail-row">

                        <span>Assigned Staff</span>

                        <strong>

                            ${escapeHTML(
                                request.assignedStaff
                            )}

                        </strong>

                    </div>

                ` : ""}

            </div>


            <div class="staff-request-card-footer">

                ${pending ? `

                    <button

                        class="primary-button"

                        data-request-id="${
                            Number(request.id)
                        }"

                        data-request-status="acknowledged"

                        ${isUpdatingStaffRequest
                            ? "disabled"
                            : ""}

                    >

                        Acknowledge Request

                    </button>

                ` : ""}

                ${acknowledged ? `

                    <button

                        class="primary-button"

                        data-request-id="${
                            Number(request.id)
                        }"

                        data-request-status="completed"

                        ${isUpdatingStaffRequest
                            ? "disabled"
                            : ""}

                    >

                        Mark as Completed

                    </button>

                ` : ""}

                ${pending || acknowledged ? `

                    <button

                        class="danger-outline-button"

                        data-request-id="${
                            Number(request.id)
                        }"

                        data-request-status="cancelled"

                        ${isUpdatingStaffRequest
                            ? "disabled"
                            : ""}

                    >

                        Cancel Request

                    </button>

                ` : ""}

                ${request.status === "completed" ? `

                    <small>

                        ✓ Assistance successfully completed.

                    </small>

                ` : ""}

            </div>

        </article>

    `;

}


// ========================================
// RENDER CUSTOMER REQUESTS
// ========================================

function renderStaffRequests() {

    const container =
        document.getElementById(
            "staff-requests-list"
        );

    const status =
        requestStatusFilter.value;

    const filtered =
        staffRequests.filter(request =>

            status === "all" ||

            request.status === status

        );

    if (!filtered.length) {

        container.innerHTML = `

            <p class="empty-message">

                No matching assistance requests.

            </p>

        `;

        return;

    }

    container.innerHTML = filtered

        .map(createStaffRequestCard)

        .join("");

    container.querySelectorAll(
        "[data-request-status]"
    ).forEach(button => {

        button.addEventListener("click", () => {

            updateStaffRequestStatus(

                Number(button.dataset.requestId),

                button.dataset.requestStatus

            );

        });

    });

}


// ========================================
// UPDATE NOTIFICATION COUNT
// ========================================

function updateRequestCount(count) {

    const elements = [

        document.getElementById(
            "nav-request-count"
        ),

        document.getElementById(
            "header-request-count"
        )

    ];

    for (const element of elements) {

        updateCountBadge(element, count);

    }

}


// ========================================
// LOAD REQUESTS
// ========================================

async function loadStaffRequests() {

    if (isLoadingStaffRequests) {
        return;
    }

    isLoadingStaffRequests = true;

    const button =
        document.getElementById(
            "refresh-staff-requests"
        );

    button.disabled = true;

    button.textContent = "Refreshing...";

    try {

        staffRequests =
            await staffApiRequest(
                "/api/staff/requests"
            );

        renderStaffRequestStats();

        renderStaffRequests();

    } catch (error) {

        handleStaffError(error);

    } finally {

        isLoadingStaffRequests = false;

        button.disabled = false;

        button.textContent = "Refresh Requests";

    }

}


// ========================================
// UPDATE REQUEST STATUS
// ========================================

async function updateStaffRequestStatus(
    requestId,
    status
) {

    if (isUpdatingStaffRequest) {
        return;
    }

    if (
        status === "cancelled" &&
        !confirm("Cancel this assistance request?")
    ) {

        return;

    }

    isUpdatingStaffRequest = true;

    renderStaffRequests();

    try {

        await staffApiRequest(

            `/api/staff/requests/${requestId}/status`,

            {

                method: "PATCH",

                body: JSON.stringify({

                    status

                })

            }

        );

        showDashboardMessage(

            `Request #${requestId} updated successfully.`

        );

    } catch (error) {

        handleStaffError(error);

    } finally {

        isUpdatingStaffRequest = false;

        await loadStaffRequests();

        await loadOverview().catch(
            handleStaffError
        );

        renderStaffRequests();

    }

}

// ========================================
// REQUEST FILTER AND REFRESH
// ========================================

requestStatusFilter.addEventListener(
    "change",
    renderStaffRequests
);

document.getElementById(
    "refresh-staff-requests"
).addEventListener(

    "click",

    loadStaffRequests

);

// ========================================
// STAFF PAYMENT MANAGEMENT
// ========================================

let staffPayments = [];

let outstandingBills = [];

let isLoadingStaffPayments = false;

let reloadStaffPayments = false;

const paymentMethodLabels = {

    mock_qr: "QR Payment",

    mock_card: "Card Payment",

    mock_cash: "Cash Payment"

};

const paymentStatusLabels = {

    success: "Success",

    pending: "Pending",

    failed: "Failed"

};

const paymentMethodFilter =
    document.getElementById(
        "payment-method-filter"
    );


// ========================================
// LOAD PAYMENT STATISTICS
// ========================================

async function loadPaymentSummary() {

    const data = await staffApiRequest(
        "/api/staff/payments/summary"
    );

    document.getElementById(
        "payment-stat-revenue"
    ).textContent =
        formatPrice(data.todayRevenue);

    document.getElementById(
        "payment-stat-success"
    ).textContent =
        data.successfulPayments;

    document.getElementById(
        "payment-stat-outstanding"
    ).textContent =
        formatPrice(data.outstandingAmount);

    document.getElementById(
        "payment-stat-unpaid"
    ).textContent =
        data.unpaidTables;

}


// ========================================
// RENDER OUTSTANDING BILLS
// ========================================

function renderOutstandingBills() {

    const container =
        document.getElementById(
            "outstanding-bills"
        );

    if (!outstandingBills.length) {

        container.innerHTML = `

            <p class="empty-message">

                No outstanding customer bills.

            </p>

        `;

        return;

    }

    container.innerHTML = outstandingBills.map(bill => `

        <article class="outstanding-bill-card">

            <span class="eyebrow">

                AWAITING PAYMENT

            </span>

            <h3>

                Table ${
                    String(bill.tableNumber)
                        .padStart(2, "0")
                }

            </h3>

            <p>

                Session #${Number(bill.sessionId)}

                <br>

                ${Number(bill.orderCount)} order(s)

                ·

                ${Number(bill.itemCount)} item(s)

            </p>

            <strong class="outstanding-amount">

                ${formatPrice(bill.totalAmount)}

            </strong>

            <p>

                Started:

                ${escapeHTML(
                    formatDateTime(bill.startedAt)
                )}

            </p>

            <button

                class="outline-button"

                data-bill-table="${Number(bill.tableId)}"

            >

                View Table Orders →

            </button>

        </article>

    `).join("");


    container.querySelectorAll(
        "[data-bill-table]"
    ).forEach(button => {

        button.addEventListener("click", () => {

            populateOrderTableFilter();

            orderTableFilter.value =
                button.dataset.billTable;

            orderStatusFilter.value = "all";

            navigateTo("orders");

        });

    });

}


// ========================================
// RENDER PAYMENT HISTORY
// ========================================

function renderStaffPayments() {

    const container =
        document.getElementById(
            "staff-payments"
        );

    document.getElementById(
        "payment-record-count"
    ).textContent =

        `Showing ${staffPayments.length} transaction(s)`;


    if (!staffPayments.length) {

        container.innerHTML = `

            <tr>

                <td colspan="6"
                    class="empty-message">

                    No payment transactions found.

                </td>

            </tr>

        `;

        return;

    }

    container.innerHTML = staffPayments.map(payment => `

        <tr>

            <td>

                <span class="payment-reference">

                    ${escapeHTML(
                        payment.transactionReference ||
                        `Payment #${payment.paymentId}`
                    )}

                </span>

                <span class="payment-session-reference">

                    Session #${Number(payment.sessionId)}

                </span>

            </td>

            <td>

                Table ${
                    String(payment.tableNumber)
                        .padStart(2, "0")
                }

            </td>

            <td>

                <span class="payment-method-label">

                    ${escapeHTML(

                        paymentMethodLabels[payment.method] ||

                        payment.method

                    )}

                </span>

            </td>

            <td class="payment-amount">

                ${formatPrice(payment.amount)}

            </td>

            <td>

                <span class="payment-status-label
                    ${escapeHTML(payment.status)}">

                    ${escapeHTML(

                        paymentStatusLabels[payment.status] ||

                        payment.status

                    )}

                </span>

            </td>

            <td>

                ${escapeHTML(
                    formatDateTime(payment.createdAt)
                )}

            </td>

        </tr>

    `).join("");

}

// ========================================
// LOAD ALL PAYMENT INFORMATION
// ========================================

async function loadStaffPayments() {

    if (isLoadingStaffPayments) {

        reloadStaffPayments = true;

        return;

    }

    isLoadingStaffPayments = true;

    const refreshButton =
        document.getElementById(
            "refresh-staff-payments"
        );

    refreshButton.disabled = true;

    refreshButton.textContent = "Refreshing...";

    try {

        const method =
            paymentMethodFilter.value;

        const parameters = new URLSearchParams({

            method

        });

        const [payments, outstanding] =
            await Promise.all([

                staffApiRequest(

                    `/api/staff/payments?${parameters}`

                ),

                staffApiRequest(

                    "/api/staff/payments/outstanding"

                ),

                loadPaymentSummary()

            ]);

        staffPayments = payments;

        outstandingBills = outstanding;

        renderStaffPayments();

        renderOutstandingBills();

    } catch (error) {

        handleStaffError(error);

    } finally {

        isLoadingStaffPayments = false;

        refreshButton.disabled = false;

        refreshButton.textContent =
            "Refresh Payments";

        if (reloadStaffPayments) {

            reloadStaffPayments = false;

            await loadStaffPayments();

        }

    }

}
// ========================================
// PAYMENT FILTER AND REFRESH
// ========================================

paymentMethodFilter.addEventListener(

    "change",

    loadStaffPayments

);

document.getElementById(
    "refresh-staff-payments"
).addEventListener(

    "click",

    loadStaffPayments

);

// ========================================
// MANAGER MENU MANAGEMENT
// ========================================

let managerMenuItems = [];

let isLoadingManagerMenu = false;

let isUpdatingMenuItem = false;

let reloadManagerMenu = false;

const managerMenuSearch =
    document.getElementById("manager-menu-search");

const managerCategoryFilter =
    document.getElementById("manager-category-filter");

const managerAvailabilityFilter =
    document.getElementById("manager-availability-filter");


// ========================================
// MENU STATISTICS
// ========================================

function renderManagerMenuStats() {

    const total = managerMenuItems.length;

    const available = managerMenuItems.filter(
        item => item.available
    ).length;

    document.getElementById(
        "menu-stat-total"
    ).textContent = total;

    document.getElementById(
        "menu-stat-available"
    ).textContent = available;

    document.getElementById(
        "menu-stat-soldout"
    ).textContent = total - available;

}


// ========================================
// POPULATE CATEGORY FILTER
// ========================================

function populateManagerCategories() {

    const previousValue =
        managerCategoryFilter.value;

    const categories = new Map();

    for (const item of managerMenuItems) {

        categories.set(
            String(item.categoryId),
            item.categoryName
        );

    }

    managerCategoryFilter.replaceChildren(
        new Option("All Categories", "all")
    );

    for (const [id, name] of categories) {

        managerCategoryFilter.add(
            new Option(name, id)
        );

    }

    const exists = Array.from(
        managerCategoryFilter.options
    ).some(option =>
        option.value === previousValue
    );

    managerCategoryFilter.value =
        exists ? previousValue : "all";

}


// ========================================
// CREATE MENU ITEM CARD
// ========================================

function createManagerMenuCard(item) {

    return `

        <article class="manager-menu-card
            ${item.available ? "" : "soldout"}">

            <div class="manager-menu-image">

                <img

                    src="/assets/images/menu/${
                        escapeHTML(
                            encodeURIComponent(item.image || "")
                        )
                    }"

                    alt="${escapeHTML(item.name)}"

                    loading="lazy"

                >

                <span class="manager-food-status">

                    ${item.available
                        ? "AVAILABLE"
                        : "SOLD OUT"}

                </span>

            </div>

            <div class="manager-menu-content">

                <span class="manager-food-category">

                    ${escapeHTML(item.categoryName)}

                </span>

                <h3>

                    ${escapeHTML(item.name)}

                </h3>

                <p class="manager-food-chinese">

                    ${escapeHTML(item.chineseName)}

                </p>

                <strong class="manager-food-price">

                    ${formatPrice(item.price)}

                </strong>

                <span class="manager-food-portion">

                    ${escapeHTML(item.portion || "")}

                </span>

            </div>

            <div class="manager-availability-row">

                <div class="availability-text">

                    <strong>

                        ${item.available
                            ? "Available"
                            : "Sold Out"}

                    </strong>

                    <small>

                        ${item.available
                            ? "Visible to customers"
                            : "Unavailable for ordering"}

                    </small>

                </div>

                <button

                    type="button"

                    class="availability-switch"

                    role="switch"

                    aria-checked="${item.available}"

                    aria-label="${
                        escapeHTML(item.name)
                    } availability"

                    data-menu-item="${Number(item.id)}"

                    ${isUpdatingMenuItem
                        ? "disabled"
                        : ""}

                >

                    <span></span>

                </button>

            </div>

        </article>

    `;

}


// ========================================
// RENDER AND FILTER MENU ITEMS
// ========================================

function renderManagerMenu() {

    const container =
        document.getElementById("staff-menu");

    const search =
        managerMenuSearch.value
            .trim()
            .toLowerCase();

    const category =
        managerCategoryFilter.value;

    const availability =
        managerAvailabilityFilter.value;


    const filtered = managerMenuItems.filter(item => {

        const searchableText = [

            item.name,

            item.chineseName,

            item.categoryName,

            item.description

        ].join(" ").toLowerCase();

        const matchesSearch =
            searchableText.includes(search);

        const matchesCategory =

            category === "all" ||

            String(item.categoryId) === category;

        const matchesAvailability =

            availability === "all" ||

            (
                availability === "available" &&
                item.available
            ) ||

            (
                availability === "soldout" &&
                !item.available
            );

        return (

            matchesSearch &&

            matchesCategory &&

            matchesAvailability

        );

    });


    document.getElementById(
        "manager-menu-count"
    ).textContent =
        `Showing ${filtered.length} dish(es)`;


    if (!filtered.length) {

        container.innerHTML = `

            <p class="empty-message">
                No matching dishes found.
            </p>

        `;

        return;

    }

    container.innerHTML = filtered
        .map(createManagerMenuCard)
        .join("");


    // Availability switch events

    container.querySelectorAll(
        "[data-menu-item]"
    ).forEach(button => {

        button.addEventListener("click", () => {

            const itemId =
                Number(button.dataset.menuItem);

            const item = managerMenuItems.find(
                food => food.id === itemId
            );

            if (item) {

                updateMenuAvailability(
                    item.id,
                    !item.available
                );

            }

        });

    });


    // Fallback for missing food images

    container.querySelectorAll("img")
        .forEach(image => {

            image.addEventListener("error", () => {

                image.style.visibility = "hidden";

            }, { once: true });

        });

}


// ========================================
// LOAD COMPLETE MANAGER MENU
// ========================================

async function loadManagerMenu() {

    if (currentStaff?.role !== "manager") {
        return;
    }

    if (isLoadingManagerMenu) {

        reloadManagerMenu = true;

        return;

    }

    isLoadingManagerMenu = true;

    const refreshButton =
        document.getElementById("refresh-manager-menu");

    refreshButton.disabled = true;

    refreshButton.textContent = "Refreshing...";

    try {

        managerMenuItems =
            await staffApiRequest(
                "/api/staff/menu"
            );

        populateManagerCategories();

        renderManagerMenuStats();

        renderManagerMenu();

    } catch (error) {

        handleStaffError(error);

    } finally {

        isLoadingManagerMenu = false;

        refreshButton.disabled = false;

        refreshButton.textContent = "Refresh Menu";

        if (reloadManagerMenu) {

            reloadManagerMenu = false;

            await loadManagerMenu();

        }

    }

}


// ========================================
// UPDATE DISH AVAILABILITY
// ========================================

async function updateMenuAvailability(
    itemId,
    available
) {

    if (
        currentStaff?.role !== "manager" ||
        isUpdatingMenuItem ||
        isLoadingManagerMenu
    ) {
        return;
    }

    const item = managerMenuItems.find(
        food => food.id === itemId
    );

    if (!item) {
        return;
    }


    // Confirm before disabling a dish

    if (!available) {

        const confirmed = confirm(

            `Mark "${item.name}" as sold out? ` +

            "Customers will no longer be able " +

            "to submit new orders for this dish."

        );

        if (!confirmed) {
            return;
        }

    }

    isUpdatingMenuItem = true;

    renderManagerMenu();

    try {

        const result = await staffApiRequest(

            `/api/staff/menu/${itemId}/availability`,

            {

                method: "PATCH",

                body: JSON.stringify({
                    available
                })

            }

        );

        showDashboardMessage(

            result.available

                ? `${result.name} is now available.`

                : `${result.name} is now sold out.`

        );

    } catch (error) {

        handleStaffError(error);

    } finally {

        isUpdatingMenuItem = false;

        await loadManagerMenu();

        renderManagerMenu();

    }

}

// ========================================
// SEARCH AND FILTER EVENTS
// ========================================

managerMenuSearch.addEventListener(
    "input",
    renderManagerMenu
);

managerCategoryFilter.addEventListener(
    "change",
    renderManagerMenu
);

managerAvailabilityFilter.addEventListener(
    "change",
    renderManagerMenu
);

document.getElementById(
    "refresh-manager-menu"
).addEventListener(
    "click",
    loadManagerMenu
);

// ========================================
// MANAGER RESTAURANT ANALYTICS
// ========================================

let isLoadingAnalytics = false;

let reloadAnalytics = false;

const analyticsPeriod =
    document.getElementById("analytics-period");


// ========================================
// FORMAT ANALYTICS DATE
// ========================================

function formatAnalyticsDate(value) {

    if (!value) return "—";

    const [year, month, day] = value.split("-");

    return `${day}/${month}/${year}`;

}


// ========================================
// RENDER ANALYTICS SUMMARY
// ========================================

function renderAnalyticsSummary(data) {

    const summary = data.summary;

    document.getElementById(
        "analytics-revenue"
    ).textContent =
        formatPrice(summary.totalRevenue);

    document.getElementById(
        "analytics-orders"
    ).textContent =
        summary.totalOrders;

    document.getElementById(
        "analytics-average"
    ).textContent =
        formatPrice(summary.averageBill);

    document.getElementById(
        "analytics-sessions"
    ).textContent =
        summary.completedSessions;

    document.getElementById(
        "analytics-date-range"
    ).textContent =
        `${formatAnalyticsDate(data.startDate)} — ${
            formatAnalyticsDate(data.endDate)
        }`;

}


// ========================================
// REVENUE AND ORDER CHARTS
// ========================================

function renderAnalyticsChart(
    containerId,
    daily,
    field,
    color,
    currency = false
) {

    const container =
        document.getElementById(containerId);

    if (!daily.length) {

        container.textContent = "No data available.";

        return;

    }

    const width = 760;
    const height = 280;

    const left = 95;
    const right = 25;
    const top = 20;
    const bottom = 45;

    const chartWidth = width - left - right;

    const chartHeight = height - top - bottom;

    const values = daily.map(
        day => Number(day[field]) || 0
    );

    const highest = Math.max(...values, 0);

    // Round chart scale to a readable number

    const scaleStep = Math.max(
        1,
        Math.ceil(highest / 4)
    );

    const maxValue = scaleStep * 4;

    const points = daily.map((day, index) => ({

        x: left + index * chartWidth /
            Math.max(daily.length - 1, 1),

        y: top + chartHeight -
            (values[index] / maxValue) * chartHeight,

        date: day.date,

        value: values[index]

    }));


    // Horizontal grid lines and Y-axis labels

    const gridLines = Array.from(
        { length: 5 },
        (_, index) => {

            const y =
                top + index * chartHeight / 4;

            const value =
                maxValue - index * scaleStep;

            const label = currency

                ? new Intl.NumberFormat("vi-VN", {
                    notation: "compact",
                    maximumFractionDigits: 1
                }).format(value) + " ₫"

                : value;

            return `

                <line
                    x1="${left}"
                    x2="${width - right}"
                    y1="${y}"
                    y2="${y}"
                    stroke="#e4ddd1"
                    stroke-dasharray="4 4"
                />

                <text
                    x="${left - 12}"
                    y="${y + 4}"
                    text-anchor="end"
                >
                    ${escapeHTML(label)}
                </text>

            `;

        }
    ).join("");


    // Build line chart path

    const line = points.map(
        (point, index) =>

            `${index === 0 ? "M" : "L"} ${
                point.x
            } ${point.y}`

    ).join(" ");

    const last = points[points.length - 1];

    const area = `

        ${line}

        L ${last.x} ${top + chartHeight}

        L ${points[0].x} ${top + chartHeight}

        Z

    `;


    // Display fewer date labels on longer periods

    const labelInterval = Math.max(
        1,
        Math.ceil(daily.length / 7)
    );

    const dateLabels = points.map((point, index) => {

        if (index % labelInterval !== 0) {
            return "";
        }

        const label = formatAnalyticsDate(
            point.date
        ).slice(0, 5);

        return `

            <text
                x="${point.x}"
                y="${height - 12}"
                text-anchor="middle"
            >
                ${escapeHTML(label)}
            </text>

        `;

    }).join("");


    // Chart points with hover tooltips

    const pointElements = points.map(point => `

        <circle

            cx="${point.x}"

            cy="${point.y}"

            r="4"

            fill="${color}"

            stroke="white"

            stroke-width="1.5"

        >

            <title>

                ${escapeHTML(
                    formatAnalyticsDate(point.date)
                )}:

                ${escapeHTML(
                    currency
                        ? formatPrice(point.value)
                        : `${point.value} orders`
                )}

            </title>

        </circle>

    `).join("");


    const description = points.map(point =>
        `${formatAnalyticsDate(point.date)}: ${
            currency
                ? formatPrice(point.value)
                : point.value + " orders"
        }`
    ).join("; ");

    container.innerHTML = `

        <svg

            viewBox="0 0 ${width} ${height}"

            role="img"

            aria-label="${escapeHTML(
                currency
                    ? "Daily revenue chart"
                    : "Daily paid order volume chart"
            )}"

        >

            <desc>${escapeHTML(description)}</desc>

            ${gridLines}

            <path
                d="${area}"
                fill="${color}"
                opacity="0.09"
            />

            <path
                d="${line}"
                fill="none"
                stroke="${color}"
                stroke-width="2.5"
                stroke-linejoin="round"
            />

            ${pointElements}

            ${dateLabels}

        </svg>

    `;

}


// ========================================
// RENDER BEST-SELLING DISHES
// ========================================

function renderAnalyticsBestSellers(items) {

    const container =
        document.getElementById(
            "analytics-best-sellers"
        );

    if (!items.length) {

        container.innerHTML = `

            <p class="empty-message">

                No completed dish sales
                in this period.

            </p>

        `;

        return;

    }

    const highest = Math.max(
        ...items.map(item => item.quantitySold),
        1
    );

    container.innerHTML = items.map((item, index) => `

        <div class="analytics-ranking-item">

            <div class="analytics-ranking-header">

                <span class="analytics-ranking-number">

                    ${String(index + 1).padStart(2, "0")}

                </span>

                <img

                    class="analytics-ranking-image"

                    src="/assets/images/menu/${
                        escapeHTML(
                            encodeURIComponent(item.image || "")
                        )
                    }"

                    alt="${escapeHTML(item.name)}"

                    loading="lazy"

                >

                <div class="analytics-ranking-info">

                    <strong>
                        ${escapeHTML(item.name)}
                    </strong>

                    <small>
                        ${formatPrice(item.salesRevenue)}
                    </small>

                </div>

                <strong class="analytics-ranking-quantity">

                    ${Number(item.quantitySold)} sold

                </strong>

            </div>

            <div class="analytics-bar-track">

                <div

                    class="analytics-bar-fill"

                    style="width: ${
                        item.quantitySold / highest * 100
                    }%"

                ></div>

            </div>

        </div>

    `).join("");

    container.querySelectorAll("img")
        .forEach(image => {

            image.addEventListener("error", () => {

                image.style.visibility = "hidden";

            }, { once: true });

        });

}


// ========================================
// RENDER PAYMENT DONUT CHART
// ========================================

function renderAnalyticsPaymentMethods(methods) {

    const container =
        document.getElementById(
            "analytics-payment-chart"
        );

    const configuration = [

        {
            method: "mock_qr",
            label: "QR Payment",
            color: "#781f26"
        },

        {
            method: "mock_card",
            label: "Card Payment",
            color: "#b49a6a"
        },

        {
            method: "mock_cash",
            label: "Cash Payment",
            color: "#527858"
        }

    ];

    const total = methods.reduce(
        (sum, item) => sum + item.paymentCount,
        0
    );

    if (!total) {

        container.innerHTML = `

            <p class="empty-message">

                No successful payments
                in this period.

            </p>

        `;

        return;

    }

    const radius = 42;

    const circumference =
        2 * Math.PI * radius;

    let offset = 0;

    const chartData = configuration.map(config => {

        const payment = methods.find(
            item => item.method === config.method
        );

        const count =
            Number(payment?.paymentCount || 0);

        return {

            ...config,

            count,

            revenue:
                Number(payment?.revenue || 0),

            percentage:
                count / total * 100

        };

    });

    const segments = chartData.map(item => {

        const length =
            item.count / total * circumference;

        const segment = `

            <circle

                cx="60"

                cy="60"

                r="${radius}"

                fill="none"

                stroke="${item.color}"

                stroke-width="18"

                stroke-dasharray="${
                    length
                } ${
                    circumference - length
                }"

                stroke-dashoffset="${-offset}"

                transform="rotate(-90 60 60)"

            >

                <title>

                    ${item.label}:

                    ${item.percentage.toFixed(1)}%

                </title>

            </circle>

        `;

        offset += length;

        return segment;

    }).join("");

    container.innerHTML = `

        <div class="analytics-donut">

            <svg viewBox="0 0 120 120"
                 role="img"
                 aria-label="Payment method distribution">

                <circle

                    cx="60"

                    cy="60"

                    r="${radius}"

                    fill="none"

                    stroke="#f0e9de"

                    stroke-width="18"

                />

                ${segments}

                <text

                    x="60"

                    y="57"

                    text-anchor="middle"

                    fill="#781f26"

                    font-size="18"

                    font-weight="600"

                >

                    ${total}

                </text>

                <text

                    x="60"

                    y="71"

                    text-anchor="middle"

                    fill="#857465"

                    font-size="8"

                >

                    Payments

                </text>

            </svg>

        </div>

        <div class="analytics-payment-legend">

            ${chartData.map(item => `

                <div class="analytics-legend-row">

                    <span

                        class="analytics-legend-color"

                        style="background:${item.color}"

                    ></span>

                    <div class="analytics-legend-info">

                        <strong>
                            ${item.label}
                        </strong>

                        <small>

                            ${item.count} payments

                            ·

                            ${formatPrice(item.revenue)}

                        </small>

                    </div>

                    <span class="analytics-percentage">

                        ${item.percentage.toFixed(1)}%

                    </span>

                </div>

            `).join("")}

        </div>

    `;

}


// ========================================
// RENDER TABLE PERFORMANCE
// ========================================

function renderAnalyticsTablePerformance(tables) {

    const container =
        document.getElementById(
            "analytics-table-performance"
        );

    if (!tables.length) {

        container.innerHTML = `

            <tr>

                <td colspan="4">
                    No table information available.
                </td>

            </tr>

        `;

        return;

    }

    container.innerHTML = tables.map(table => {

        const average = table.completedSessions > 0

            ? Math.round(
                table.revenue /
                table.completedSessions
            )

            : 0;

        return `

            <tr>

                <td>

                    <strong>

                        Table ${
                            String(table.tableNumber)
                                .padStart(2, "0")
                        }

                    </strong>

                </td>

                <td>

                    ${Number(table.completedSessions)}

                </td>

                <td class="payment-amount">

                    ${formatPrice(table.revenue)}

                </td>

                <td>

                    ${formatPrice(average)}

                </td>

            </tr>

        `;

    }).join("");

}


// ========================================
// LOAD COMPLETE RESTAURANT ANALYTICS
// ========================================

async function loadAnalytics() {

    if (currentStaff?.role !== "manager") {
        return;
    }

    if (isLoadingAnalytics) {

        reloadAnalytics = true;

        return;

    }

    isLoadingAnalytics = true;

    const refreshButton =
        document.getElementById(
            "refresh-analytics"
        );

    refreshButton.disabled = true;

    refreshButton.textContent = "Refreshing...";

    try {

        const days = Number(
            analyticsPeriod.value
        );

        const data = await staffApiRequest(

            `/api/staff/analytics?days=${days}`

        );

        // Ignore results if the period changed
        // while the request was being processed.

        if (
            Number(analyticsPeriod.value)
            !== days
        ) {

            reloadAnalytics = true;

            return;

        }

        renderAnalyticsSummary(data);

        renderAnalyticsChart(

            "analytics-revenue-chart",

            data.daily,

            "revenue",

            "#781f26",

            true

        );

        renderAnalyticsChart(

            "analytics-order-chart",

            data.daily,

            "orders",

            "#b49a6a"

        );

        renderAnalyticsBestSellers(
            data.bestSelling
        );

        renderAnalyticsPaymentMethods(
            data.paymentMethods
        );

        renderAnalyticsTablePerformance(
            data.tablePerformance
        );

        document.getElementById(
            "analytics-last-updated"
        ).textContent =

            `Last updated: ${
                formatDateTime(new Date())
            }`;

    } catch (error) {

        handleStaffError(error);

    } finally {

        isLoadingAnalytics = false;

        refreshButton.disabled = false;

        refreshButton.textContent =
            "Refresh Analytics";

        if (reloadAnalytics) {

            reloadAnalytics = false;

            await loadAnalytics();

        }

    }

}
// ========================================
// ANALYTICS EVENT LISTENERS
// ========================================

analyticsPeriod.addEventListener(
    "change",
    loadAnalytics
);

document.getElementById(
    "refresh-analytics"
).addEventListener(

    "click",

    loadAnalytics

);

initializeDashboard();
