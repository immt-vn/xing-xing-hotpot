
// ========================================
// 1. ELEMENTS AND STATE
// ========================================

const checkoutSection =
    document.getElementById("checkout-section");

const receiptSection =
    document.getElementById("receipt-section");

const paymentStatus =
    document.getElementById("payment-status");

const paymentForm =
    document.getElementById("payment-form");

const paymentMethods =
    document.getElementById("payment-methods");

const confirmPaymentButton =
    document.getElementById("confirm-payment");

const retryPaymentButton =
    document.getElementById("retry-payment");

const methodPreview =
    document.getElementById("method-preview");

let currentPaymentBill = null;

let isProcessingPayment = false;

let isLoadingBill = false;

let paymentCompleted = false;


// ========================================
// 2. UTILITIES
// ========================================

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


function formatPaymentDate(value) {

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Time unavailable";
    }

    return new Intl.DateTimeFormat("en-GB", {

        dateStyle: "medium",

        timeStyle: "short",

        timeZone: "Asia/Ho_Chi_Minh"

    }).format(date);

}


function getMethodName(method) {

    const names = {

        mock_qr: "QR Payment",

        mock_card: "Credit / Debit Card",

        mock_cash: "Cash Payment"

    };

    return names[method] || "Unknown";

}


function getSelectedMethod() {

    return paymentForm.querySelector(
        'input[name="method"]:checked'
    )?.value;

}


function setPaymentStatus(message, isError = false) {

    paymentStatus.textContent = message;

    paymentStatus.hidden = !message;

    paymentStatus.classList.toggle(
        "error",
        isError
    );

}


function updatePaymentControls() {

    const busy =
        isProcessingPayment || isLoadingBill;

    paymentMethods.disabled =
        busy || paymentCompleted;

    confirmPaymentButton.disabled =
        busy ||
        paymentCompleted ||
        !currentPaymentBill ||
        currentPaymentBill.totalAmount <= 0 ||
        !getSelectedMethod();

}


// ========================================
// 3. PAYMENT METHOD PREVIEW
// ========================================

function renderMethodPreview() {

    const method = getSelectedMethod();

    if (method === "mock_qr") {

        // Decorative pattern only.
        // This is NOT a real scannable QR code.

        const pattern = [

            1, 1, 1, 0, 1, 1, 1,

            1, 0, 1, 0, 1, 0, 1,

            1, 1, 1, 0, 1, 1, 1,

            0, 0, 0, 1, 0, 1, 0,

            1, 1, 0, 0, 1, 0, 1,

            1, 0, 1, 1, 0, 1, 0,

            1, 1, 0, 1, 1, 0, 1

        ];

        methodPreview.innerHTML = `

            <div class="preview-symbol">

                <div class="mock-qr"
                     aria-hidden="true">

                    ${pattern.map(value => `

                        <span class="${
                            value ? "" : "light"
                        }"></span>

                    `).join("")}

                </div>

            </div>

            <h3>Digital QR Payment</h3>

            <p>

                DEMO — NON-SCANNABLE PATTERN<br>

                Confirm below to simulate a
                successful mobile payment.

            </p>

        `;

    } else if (method === "mock_card") {

        methodPreview.innerHTML = `

            <div class="preview-symbol">

                <div class="demo-card">

                    <small>XING XING · DEMO</small>

                    <strong>•••• •••• •••• ••••</strong>

                    <small>SIMULATED CARD</small>

                </div>

            </div>

            <h3>Card Payment</h3>

            <p>

                No card number, expiry date
                or security code is required.

            </p>

        `;

    } else if (method === "mock_cash") {

        methodPreview.innerHTML = `

            <div class="preview-symbol">
                ₫
            </div>

            <h3>Cash Payment</h3>

            <p>

                Confirm below to simulate
                a completed cash settlement.

            </p>

        `;

    } else {

        methodPreview.replaceChildren();

    }

    updatePaymentControls();

}


// ========================================
// 4. DISPLAY CURRENT BILL
// ========================================

function renderPaymentBill() {

    if (!currentPaymentBill) {
        return;
    }

    const bill = currentPaymentBill;

    const tableNumber = String(
        bill.tableNumber
    ).padStart(2, "0");

    document.getElementById("payment-table")
        .textContent = `Table ${tableNumber}`;

    document.getElementById("bill-table")
        .textContent = tableNumber;

    document.getElementById("payment-total")
        .textContent = formatPrice(
            bill.totalAmount
        );

    document.getElementById("payment-order-count")
        .textContent = bill.totalOrders;

    document.getElementById("payment-item-count")
        .textContent = bill.totalItems;

    confirmPaymentButton.textContent =
        `Confirm Payment — ${
            formatPrice(bill.totalAmount)
        }`;

    checkoutSection.hidden = false;

    receiptSection.hidden = true;

    if (bill.totalAmount <= 0) {

        setPaymentStatus(
            "There are no submitted orders to pay for."
        );

    } else {

        setPaymentStatus("");

    }

    renderMethodPreview();

}


// ========================================
// 5. LOAD BILL FROM MYSQL
// ========================================

async function loadPaymentBill() {

    if (
        isLoadingBill ||
        isProcessingPayment ||
        paymentCompleted
    ) {
        return;
    }

    isLoadingBill = true;

    retryPaymentButton.hidden = true;

    setPaymentStatus("Preparing your bill...");

    updatePaymentControls();

    try {

        const session =
            await refreshDiningSession();

        // No active session may mean
        // payment was already completed.

        if (!session) {

            try {

                const receipt = await apiRequest(
                    "/api/payments/receipt"
                );

                renderReceipt(receipt);

                return;

            } catch (error) {

                if (
                    error.status === 401 ||
                    error.status === 404
                ) {

                    currentPaymentBill = null;

                    checkoutSection.hidden = true;

                    setPaymentStatus(
                        "No active dining session. " +
                        "Please return to the menu " +
                        "and select your table."
                    );

                    return;

                }

                throw error;

            }

        }


        const bill = await apiRequest(
            "/api/payments/bill"
        );

        if (
            !Number.isSafeInteger(
                bill.totalAmount
            ) ||
            bill.totalAmount < 0
        ) {

            throw new Error(
                "Invalid bill amount."
            );

        }

        // Prevent using a bill from a changed session

        if (
            Number(bill.sessionId) !== session.id
        ) {

            throw new Error(
                "Your dining session has changed. " +
                "Please refresh the page."
            );

        }

        currentPaymentBill = bill;

        renderPaymentBill();

    } catch (error) {

        console.error(error);

        currentPaymentBill = null;

        checkoutSection.hidden = true;

        retryPaymentButton.hidden = false;

        setPaymentStatus(
            error.message ||
            "Unable to load your bill.",
            true
        );

    } finally {

        isLoadingBill = false;

        updatePaymentControls();

    }

}


// ========================================
// 6. CLEAR PAID SESSION CART
// ========================================

function clearPaidCart(sessionId) {

    try {

        const storedSessionId = JSON.parse(
            localStorage.getItem("xingCartSession")
            || "null"
        );

        // Only clear the cart belonging
        // to the completed session.

        if (storedSessionId === Number(sessionId)) {

            localStorage.removeItem("xingCart");

            localStorage.removeItem(
                "xingCartSession"
            );

            localStorage.removeItem(
                "xingCartVersion"
            );

        }

    } catch (error) {

        console.warn(
            "Unable to clear saved cart:",
            error
        );

    }

}


// ========================================
// 7. DISPLAY SUCCESSFUL RECEIPT
// ========================================

function renderReceipt(receipt) {

    if (
        receipt.status !== "success" ||
        receipt.simulated !== true
    ) {

        throw new Error(
            "Invalid payment receipt."
        );

    }

    paymentCompleted = true;

    currentPaymentBill = null;

    checkoutSection.hidden = true;

    receiptSection.hidden = false;

    retryPaymentButton.hidden = true;

    document.getElementById("back-to-orders")
        .hidden = true;

    setPaymentStatus("");

    const tableNumber = String(
        receipt.tableNumber
    ).padStart(2, "0");

    document.getElementById("payment-table")
        .textContent = `Table ${tableNumber}`;

    document.getElementById("receipt-total")
        .textContent = formatPrice(
            receipt.amount
        );

    const details = [

        [
            "Payment ID",
            `#${receipt.paymentId}`
        ],

        [
            "Table",
            tableNumber
        ],

        [
            "Dining Session",
            `#${receipt.sessionId}`
        ],

        [
            "Payment Method",
            getMethodName(receipt.method)
        ],

        [
            "Transaction Reference",
            receipt.transactionReference
        ],

        [
            "Payment Time",
            formatPaymentDate(receipt.paidAt)
        ],

        [
            "Payment Status",
            "Successful"
        ],

        [
            "Session Status",
            "Completed"
        ]

    ];

    document.getElementById("receipt-details")
        .innerHTML = details.map(([label, value]) => `

            <div class="receipt-row">

                <span>
                    ${escapeHTML(label)}
                </span>

                <strong>
                    ${escapeHTML(value)}
                </strong>

            </div>

        `).join("");

    clearPaidCart(receipt.sessionId);

    updatePaymentControls();

    window.scrollTo({
        top: 0,
        behavior: "instant"
    });

}


// ========================================
// 8. CHECK UNSUBMITTED CART
// ========================================

function hasUnsubmittedItems() {

    try {

        const cartSessionId = JSON.parse(
            localStorage.getItem(
                "xingCartSession"
            ) || "null"
        );

        const cart = JSON.parse(
            localStorage.getItem(
                "xingCart"
            ) || "[]"
        );

        return (
            cartSessionId ===
                Number(currentPaymentBill.sessionId) &&
            Array.isArray(cart) &&
            cart.length > 0
        );

    } catch {

        return false;

    }

}


// ========================================
// 9. PROCESS SIMULATED PAYMENT
// ========================================

paymentForm.addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        if (
            isProcessingPayment ||
            isLoadingBill ||
            paymentCompleted ||
            !currentPaymentBill ||
            currentPaymentBill.totalAmount <= 0
        ) {
            return;
        }

        const method = getSelectedMethod();

        if (!method) {

            setPaymentStatus(
                "Please select a payment method.",
                true
            );

            return;

        }

        // Warn about dishes not yet submitted.

        if (hasUnsubmittedItems()) {

            const proceed = confirm(

                "You still have unsubmitted items " +
                "in your shopping cart. " +

                "These items are not included in " +
                "your bill and will be discarded " +
                "after payment. Continue?"

            );

            if (!proceed) {
                return;
            }

        }


        const expectedAmount =
            currentPaymentBill.totalAmount;

        const expectedSessionId =
            Number(currentPaymentBill.sessionId);

        isProcessingPayment = true;

        updatePaymentControls();

        confirmPaymentButton.textContent =
            "Processing Payment...";

        setPaymentStatus("");

        let reloadBill = false;

        try {

            // Verify that the session
            // has not changed.

            const session =
                await refreshDiningSession();

            if (
                !session ||
                session.id !== expectedSessionId
            ) {

                throw Object.assign(

                    new Error(
                        "Your dining session has changed."
                    ),

                    { status: 409 }

                );

            }


            // Send payment request to Express.

            const receipt = await apiRequest(

                "/api/payments/checkout",

                {

                    method: "POST",

                    body: JSON.stringify({

                        method,

                        expectedAmount,

                        expectedSessionId

                    })

                }

            );


            // Only display success after
            // the backend confirms payment.

            renderReceipt(receipt);


            // Synchronize frontend session state.

            try {

                await refreshDiningSession();

            } catch (error) {

                console.warn(error);

            }

        } catch (error) {

            console.error(error);


            // Check whether the payment actually
            // succeeded but its response was lost.

            try {

                const receipt = await apiRequest(
                    "/api/payments/receipt"
                );

                if (
                    Number(receipt.sessionId) ===
                    expectedSessionId
                ) {

                    renderReceipt(receipt);

                    return;

                }

            } catch (receiptError) {

                console.warn(receiptError);

            }


            setPaymentStatus(

                error.message ||
                "Unable to complete payment. " +
                "Please try again.",

                true

            );

            if (
                error.status === 409 ||
                error.status === 401
            ) {

                reloadBill = true;

            }

        } finally {

            isProcessingPayment = false;

            updatePaymentControls();

            if (
                !paymentCompleted &&
                currentPaymentBill
            ) {

                confirmPaymentButton.textContent =
                    `Confirm Payment — ${
                        formatPrice(
                            currentPaymentBill.totalAmount
                        )
                    }`;

            }

        }

        if (reloadBill && !paymentCompleted) {

            await loadPaymentBill();

            if (
                !paymentCompleted &&
                currentPaymentBill
            ) {

                setPaymentStatus(
                    "Your bill has been refreshed. " +
                    "Please review the amount before paying.",
                    true
                );

            }

        }

    }
);


// ========================================
// 10. EVENT LISTENERS
// ========================================

paymentMethods.addEventListener(
    "change",
    renderMethodPreview
);

retryPaymentButton.addEventListener(
    "click",
    loadPaymentBill
);

document.getElementById("print-receipt")
    .addEventListener("click", () => {

        if (paymentCompleted) {

            window.print();

        }

    });

window.addEventListener(
    "pageshow",
    event => {

        if (
            event.persisted &&
            !paymentCompleted
        ) {

            loadPaymentBill();

        }

    }
);


// ========================================
// 11. INITIALIZE PAYMENT PAGE
// ========================================

loadPaymentBill();
