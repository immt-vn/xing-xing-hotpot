
(() => {

    const assistanceTypes = [

        {
            id: "general",
            name: "General Assistance",
            description: "Speak to a staff member",
            icon: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>'
        },

        {
            id: "broth",
            name: "Refill Soup",
            description: "Add more hotpot broth",
            icon: '<path d="M3 12h18a9 9 0 0 1-18 0Z"/><path d="M8 3c-3 3 3 3 0 6M12 3c-3 3 3 3 0 6M16 3c-3 3 3 3 0 6"/>'
        },

        {
            id: "water",
            name: "Drinking Water",
            description: "Request drinking water",
            icon: '<path d="M5 3h14l-2 18H7L5 3Z"/><path d="M6 10h12"/>'
        },

        {
            id: "utensils",
            name: "Utensils",
            description: "Request bowls or chopsticks",
            icon: '<path d="M6 3v8M3 3v5c0 4 6 4 6 0V3M6 12v9M18 3c-5 3-5 10 0 10h2M20 3v18"/>'
        },

        {
            id: "cleaning",
            name: "Clean Table",
            description: "Request table cleaning",
            icon: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>'
        },

        {
            id: "other",
            name: "Other",
            description: "Other assistance",
            icon: '<path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>'
        }

    ];

    let selectedType = "general";
    let activeRequest = null;
    let requestSession = null;
    let isProcessing = false;
    let isRefreshingRequest = false;

    // ========================================
    // SVG ICON HELPER
    // ========================================

    function svgIcon(content) {

        return `

            <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >

                ${content}

            </svg>

        `;

    }

    const bellIcon = svgIcon(
        assistanceTypes[0].icon
    );


    // ========================================
    // CREATE FLOATING BUTTON
    // ========================================

    const callButton =
        document.createElement("button");

    callButton.type = "button";

    callButton.className = "call-staff-button";

    callButton.hidden = true;

    callButton.innerHTML = `

        ${bellIcon}

        <span>Call Staff</span>

    `;

    document.body.appendChild(callButton);


    // ========================================
    // CREATE ASSISTANCE DIALOG
    // ========================================

    const dialog =
        document.createElement("dialog");

    dialog.className =
        "staff-request-dialog";

    dialog.setAttribute(
        "aria-label",
        "Request staff assistance"
    );

    dialog.innerHTML = `

        <div class="staff-request-header">

            <strong>星星 · XING XING</strong>

            <button
                type="button"
                class="staff-request-close"
                aria-label="Close assistance dialog"
            >

                ×

            </button>

        </div>

        <div class="staff-request-body">

            <p
                id="staff-request-error"
                class="staff-request-error"
                role="alert"
                hidden
            ></p>

            <div id="staff-request-form-panel">

                <span class="staff-request-eyebrow">

                    AT YOUR SERVICE

                </span>

                <h2>
                    How May We Assist You?
                </h2>

                <p class="staff-request-description">

                    Let our team know how we can make
                    your dining experience better.

                </p>

                <form id="customer-staff-request-form">

                    <div class="staff-request-options">

                        ${assistanceTypes.map(type => `

                            <button

                                type="button"

                                class="staff-request-option

                                    ${type.id === "general"
                                        ? "selected"
                                        : ""}"

                                data-request-type="${type.id}"

                                aria-pressed="${
                                    type.id === "general"
                                }"

                            >

                                ${svgIcon(type.icon)}

                                <strong>
                                    ${type.name}
                                </strong>

                                <small>
                                    ${type.description}
                                </small>

                            </button>

                        `).join("")}

                    </div>

                    <label
                        for="staff-request-note"
                        class="staff-request-label"
                    >

                        Additional notes (optional)

                    </label>

                    <textarea

                        id="staff-request-note"

                        class="staff-request-note"

                        maxlength="200"

                        placeholder="Anything else we should know?"

                    ></textarea>

                    <span

                        id="staff-request-counter"

                        class="staff-request-counter"

                    >

                        0/200

                    </span>

                    <button

                        type="submit"

                        id="staff-request-submit"

                        class="staff-request-submit"

                    >

                        Request Assistance

                    </button>

                </form>

            </div>

            <div

                id="staff-request-status-panel"

                class="staff-request-status-panel"

                hidden

            ></div>

        </div>

    `;

    document.body.appendChild(dialog);


    // ========================================
    // RETRIEVE ELEMENTS
    // ========================================

    const formPanel =
        dialog.querySelector(
            "#staff-request-form-panel"
        );

    const statusPanel =
        dialog.querySelector(
            "#staff-request-status-panel"
        );

    const form =
        dialog.querySelector(
            "#customer-staff-request-form"
        );

    const noteInput =
        dialog.querySelector(
            "#staff-request-note"
        );

    const submitButton =
        dialog.querySelector(
            "#staff-request-submit"
        );

    const errorPanel =
        dialog.querySelector(
            "#staff-request-error"
        );

    const closeButton =
        dialog.querySelector(
            ".staff-request-close"
        );


    // ========================================
    // SAFE HTML
    // ========================================

    function escape(value) {

        return String(value ?? "")

            .replace(/&/g, "&amp;")

            .replace(/</g, "&lt;")

            .replace(/>/g, "&gt;")

            .replace(/"/g, "&quot;")

            .replace(/'/g, "&#039;");

    }


    // ========================================
    // DISPLAY ERROR
    // ========================================

    function showError(message = "") {

        errorPanel.textContent = message;

        errorPanel.hidden = !message;

    }


    // ========================================
    // SELECT ASSISTANCE TYPE
    // ========================================

    dialog.querySelectorAll(
        "[data-request-type]"
    ).forEach(button => {

        button.addEventListener("click", () => {

            if (isProcessing) {
                return;
            }

            selectedType =
                button.dataset.requestType;

            dialog.querySelectorAll(
                "[data-request-type]"
            ).forEach(option => {

                const selected =
                    option.dataset.requestType
                    === selectedType;

                option.classList.toggle(
                    "selected",
                    selected
                );

                option.setAttribute(
                    "aria-pressed",
                    String(selected)
                );

            });

        });

    });

    noteInput.addEventListener("input", () => {

        dialog.querySelector(
            "#staff-request-counter"
        ).textContent =

            `${noteInput.value.length}/200`;

    });


    // ========================================
    // RENDER REQUEST STATUS
    // ========================================

    function renderStatus() {

        const hasRequest =
            activeRequest !== null;

        formPanel.hidden = hasRequest;

        statusPanel.hidden = !hasRequest;

        if (!hasRequest) {
            return;
        }

        const acknowledged =
            activeRequest.status === "acknowledged";

        const completed =
            activeRequest.status === "completed";

        const cancelled =
            activeRequest.status === "cancelled";

        const type = assistanceTypes.find(

            item =>
                item.id === activeRequest.requestType

        );

        const statusLabel = {

            pending: "Pending",

            acknowledged: "Acknowledged",

            completed: "Completed",

            cancelled: "Cancelled"

        }[activeRequest.status];

        statusPanel.innerHTML = `

            <div class="staff-request-status-icon">

                ${completed

                    ? svgIcon(
                        '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'
                    )

                    : bellIcon}

            </div>

            <h2>

                ${completed

                    ? "Happy to Help."

                    : cancelled

                        ? "Request Cancelled."

                        : acknowledged

                            ? "We're On Our Way."

                            : "Request Received."}

            </h2>

            <p class="staff-request-description">

                ${completed

                    ? "Your assistance request has been completed."

                    : cancelled

                        ? "Your assistance request has been cancelled."

                        : acknowledged

                            ? "A staff member has acknowledged your request."

                            : "Our staff will acknowledge your request shortly."}

            </p>

            <div class="staff-request-status-card">

                <div class="staff-request-detail-row">

                    <span>Table</span>

                    <strong>

                        ${String(
                            requestSession?.tableNumber || ""
                        ).padStart(2, "0")}

                    </strong>

                </div>

                <div class="staff-request-detail-row">

                    <span>Request</span>

                    <strong>

                        ${escape(
                            type?.name || "Assistance"
                        )}

                    </strong>

                </div>

                <div class="staff-request-detail-row">

                    <span>Status</span>

                    <strong>
                        ${escape(statusLabel)}
                    </strong>

                </div>

            </div>

            <div class="staff-request-status-actions">

                ${completed || cancelled ? `

                    <button

                        type="button"

                        id="new-staff-request"

                        class="staff-request-submit"

                    >

                        Make Another Request

                    </button>

                ` : `

                    <button

                        type="button"

                        id="refresh-staff-request"

                        class="staff-request-submit"

                    >

                        Refresh Status

                    </button>

                `}

                ${activeRequest.status === "pending" ? `

                    <button

                        type="button"

                        id="cancel-staff-request"

                        class="staff-request-secondary"

                    >

                        Cancel Request

                    </button>

                ` : ""}

            </div>

        `;

        statusPanel.querySelector(
            "#refresh-staff-request"
        )?.addEventListener(
            "click",
            refreshRequestStatus
        );

        statusPanel.querySelector(
            "#cancel-staff-request"
        )?.addEventListener(
            "click",
            cancelRequest
        );

        statusPanel.querySelector(
            "#new-staff-request"
        )?.addEventListener("click", () => {

            activeRequest = null;

            showError();

            renderStatus();

        });

    }


    // ========================================
    // REFRESH CUSTOMER REQUEST STATUS
    // ========================================

    async function refreshRequestStatus() {

        if (isProcessing || isRefreshingRequest) {

            return;

        }

        isRefreshingRequest = true;

        try {

            requestSession =
                await refreshDiningSession();

            if (!requestSession) {

                activeRequest = null;

                callButton.hidden = true;

                dialog.close();

                return;

            }

            const data = await apiRequest(
                "/api/requests"
            );

            if (
                Number(data.sessionId)
                !== Number(requestSession.id)
            ) {

                throw new Error(
                    "Your dining session has changed."
                );

            }

            const unresolved =
                data.requests.find(request =>

                    ["pending", "acknowledged"]
                        .includes(request.status)

                );

            const previous =
                data.requests.find(request =>

                    request.id === activeRequest?.id

                );

            activeRequest =
                unresolved || previous || null;

            callButton.hidden = false;

            showError();

            renderStatus();

        } catch (error) {

            if (error.status === 401) {

                callButton.hidden = true;

                dialog.close();

                activeRequest = null;

                return;

            }

            showError(
                error.message ||
                "Unable to load request status."
            );

        } finally {

            isRefreshingRequest = false;

        }

    }

    // ========================================
    // SUBMIT CUSTOMER REQUEST
    // ========================================

    form.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            if (isProcessing) {
                return;
            }

            isProcessing = true;

            submitButton.disabled = true;

            submitButton.textContent =
                "Sending Request...";

            showError();

            try {

                const previousSessionId =
                    requestSession?.id;

                const session =
                    await refreshDiningSession();

                if (!session) {

                    throw new Error(
                        "An active dining session is required."
                    );

                }

                if (
                    previousSessionId !== session.id
                ) {

                    throw new Error(
                        "Your dining session has changed. " +
                        "Close and reopen Call Staff."
                    );

                }

                requestSession = session;

                activeRequest = await apiRequest(

                    "/api/requests",

                    {

                        method: "POST",

                        body: JSON.stringify({

                            expectedSessionId:
                                session.id,

                            requestType:
                                selectedType,

                            note:
                                noteInput.value.trim()

                        })

                    }

                );

                noteInput.value = "";

                dialog.querySelector(
                    "#staff-request-counter"
                ).textContent = "0/200";

                renderStatus();

            } catch (error) {

                showError(error.message);

                if (error.status === 409) {

                    isProcessing = false;

                    await refreshRequestStatus();

                }

            } finally {

                isProcessing = false;

                submitButton.disabled = false;

                submitButton.textContent =
                    "Request Assistance";

            }

        }

    );


    // ========================================
    // CANCEL PENDING REQUEST
    // ========================================

    async function cancelRequest() {

        if (
            isProcessing ||
            !activeRequest ||
            !requestSession
        ) {
            return;
        }

        if (!confirm("Cancel your assistance request?")) {
            return;
        }

        isProcessing = true;

        try {

            await apiRequest(

                `/api/requests/${activeRequest.id}/cancel`,

                {

                    method: "PATCH",

                    body: JSON.stringify({

                        expectedSessionId:
                            requestSession.id

                    })

                }

            );

            activeRequest.status = "cancelled";

            showError();

            renderStatus();

        } catch (error) {

            showError(error.message);

        } finally {

            isProcessing = false;

        }

    }


    // ========================================
    // OPEN AND CLOSE DIALOG
    // ========================================

    callButton.addEventListener(
        "click",
        async () => {

            if (!dialog.open) {

                dialog.showModal();

            }

            await refreshRequestStatus();

        }
    );

    closeButton.addEventListener("click", () => {

        if (!isProcessing) {

            dialog.close();

        }

    });

    dialog.addEventListener("cancel", event => {

        if (isProcessing) {

            event.preventDefault();

        }

    });


    // ========================================
    // CHECK CUSTOMER SESSION
    // ========================================

    async function updateButtonVisibility() {

        try {

            const session =
                await refreshDiningSession();

            callButton.hidden = !session;

        } catch {

            callButton.hidden = true;

        }

    }

    updateButtonVisibility();

    // Temporary polling.
// Fallback polling in case realtime events are missed

    setInterval(() => {

        if (
            document.hidden ||
            isProcessing ||
            isRefreshingRequest
        ) {

            return;

        }

        if (dialog.open) {

            refreshRequestStatus();

        } else {

            updateButtonVisibility();

        }

    }, 30000);
// ========================================
// REAL-TIME ASSISTANCE STATUS
// ========================================

    document.addEventListener(
        "xing:request-updated",
        () => {

            if (dialog.open && !isProcessing) {

                refreshRequestStatus();

            }

        }
    );

    document.addEventListener(
        "xing:reconnected",
        () => {

            if (dialog.open && !isProcessing) {

                refreshRequestStatus();

            }

        }
    );

})();
