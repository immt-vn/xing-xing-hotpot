
// ==========================
// 1. MOBILE NAVIGATION
// ==========================

const mobileToggle =
    document.getElementById("mobile-toggle");

const navigation =
    document.getElementById("navigation");

mobileToggle.addEventListener("click", () => {

    const isOpen =
        navigation.classList.toggle("active");

    mobileToggle.setAttribute(
        "aria-expanded",
        String(isOpen)
    );

});

navigation.querySelectorAll("a").forEach(link => {

    link.addEventListener("click", () => {

        navigation.classList.remove("active");

        mobileToggle.setAttribute(
            "aria-expanded",
            "false"
        );

    });

});


// ==========================
// 2. TABLE SELECTION
// ==========================

const tableDialog =
    document.getElementById("table-dialog");

const tableForm =
    document.getElementById("table-form");

const tableAccessInput =
    document.getElementById("table-access-code");

const tableAccessError =
    document.getElementById("table-access-error");

const closeDialog =
    document.getElementById("close-dialog");

const orderButtons =
    document.querySelectorAll("[data-open-table]");


// Open the dialog
orderButtons.forEach(button => {

    button.addEventListener("click", async () => {

        try {

            const session =
                await refreshDiningSession();

            // Resume an existing dining session
            if (session) {

                window.location.href = "/menu.html";

                return;

            }

            tableDialog.showModal();

            await loadTableOptions(
                document.getElementById("table-number")
            );

        } catch (error) {

            alert(error.message);

        }

    });

});

// Close the dialog using the close button
closeDialog.addEventListener("click", () => {

    tableDialog.close();

});


// Close the dialog when clicking outside
tableDialog.addEventListener("click", event => {

    if (event.target === tableDialog) {
        tableDialog.close();
    }

});


// Reset the dialog after closing
tableDialog.addEventListener("close", () => {

    tableAccessInput.value = "";

    tableAccessError.hidden = true;

    tableAccessInput.removeAttribute("aria-invalid");
    tableAccessInput.disabled = false;
    // Reset QR table selection
    qrTableNumber = null;

    // Restore normal table selection
    const select = document.getElementById("table-number");

    select.disabled = false;

    // Restore submit button
    const submitButton = tableForm.querySelector(
        'button[type="submit"]'
    );

    submitButton.disabled = false;

    submitButton.textContent = "Begin Ordering";

    // Restore default instructions
    const help = tableForm.querySelector(".access-code-help");

    if (help) {

        help.textContent =
            "Please ask our staff for your " +
            "six-digit table access code.";

    }

    // Remove table parameter from URL
    const url = new URL(window.location.href);

    url.searchParams.delete("table");

    history.replaceState(null, "", url);

});



// ==========================
// 3. CREATE SECURE DINING SESSION
// ==========================

tableAccessInput.addEventListener("input", () => {

    tableAccessInput.value =
        tableAccessInput.value
            .replace(/\D/g, "")
            .slice(0, 6);

    tableAccessError.hidden = true;

    tableAccessInput.removeAttribute(
        "aria-invalid"
    );

});

tableForm.addEventListener("submit", async event => {

    event.preventDefault();

    const select =
        document.getElementById("table-number");

    const tableNumber =
        qrTableNumber ?? Number(select.value);

    const accessCode =
        tableAccessInput.value.trim();

    const submitButton =
        tableForm.querySelector(
            'button[type="submit"]'
        );

    if (submitButton.disabled) {
        return;
    }

    tableAccessError.hidden = true;


    // Validate table number

    if (
        !Number.isSafeInteger(tableNumber) ||
        tableNumber < 1
    ) {

        tableAccessError.textContent =
            "Please select your table.";

        tableAccessError.hidden = false;

        return;

    }


    // Validate access code

    if (!/^\d{6}$/.test(accessCode)) {

        tableAccessError.textContent =
            "Please enter a six-digit access code.";

        tableAccessError.hidden = false;

        tableAccessInput.focus();

        return;

    }


    // Disable controls during verification

    submitButton.disabled = true;

    submitButton.textContent =
        "Verifying Access...";

    tableAccessInput.disabled = true;

    select.disabled = true;

    closeDialog.disabled = true;

    let tableUnavailable = false;

    try {

        const session =
            await joinDiningSession(
                tableNumber,
                accessCode
            );

        tableAccessInput.value = "";

        window.location.href =
            `/menu.html?table=${session.tableNumber}`;

    } catch (error) {

        console.error(error);

        tableAccessError.textContent =
            error.message ||
            "Unable to verify your access code.";

        tableAccessError.hidden = false;

        tableAccessInput.setAttribute(
            "aria-invalid",
            "true"
        );

        tableAccessInput.value = "";


        // Refresh table availability

        if (error.status === 409) {

            try {

                await loadTableOptions(select);

                if (qrTableNumber !== null) {

                    const option = Array.from(
                        select.options
                    ).find(item =>
                        item.value === String(qrTableNumber)
                    );

                    if (!option || option.disabled) {

                        tableUnavailable = true;

                        tableAccessError.textContent =
                            "This table is no longer available. " +
                            "Please contact our staff.";

                    } else {

                        select.value =
                            String(qrTableNumber);

                    }

                }

            } catch (loadError) {

                console.error(loadError);

                tableUnavailable = true;

                tableAccessError.textContent =
                    "Unable to refresh table availability.";

            }

        }

    } finally {

        submitButton.disabled = tableUnavailable;

        submitButton.textContent =
            "Begin Ordering";

        tableAccessInput.disabled =
            tableUnavailable;

        select.disabled =
            qrTableNumber !== null;

        closeDialog.disabled = false;

    }

});

tableDialog.addEventListener("cancel", event => {

    if (closeDialog.disabled) {

        event.preventDefault();

    }

});

// Keep the embedded hotpot guide synchronized with the page scroll.
const howToEmbed =
    document.getElementById("how-to");

const howToFrame =
    howToEmbed?.querySelector(".how-to-frame");

const howToAnimation =
    howToFrame?.querySelector("iframe");

let howToScrollFrame = 0;

function syncHowToAnimation() {
    howToScrollFrame = 0;

    if (!howToEmbed || !howToAnimation) {
        return;
    }

    const rect = howToEmbed.getBoundingClientRect();
    const travel = Math.max(
        1,
        howToEmbed.offsetHeight -
            (document.documentElement.clientHeight || window.innerHeight)
    );
    const progress = Math.max(
        0,
        Math.min(1, -rect.top / travel)
    );

    howToAnimation.contentWindow?.postMessage({
        type: "xing-how-to-progress",
        progress
    }, window.location.origin);
}

howToAnimation?.addEventListener("load", syncHowToAnimation);

window.addEventListener("scroll", () => {
    if (howToScrollFrame) {
        return;
    }

    howToScrollFrame = window.requestAnimationFrame(() => {
        syncHowToAnimation();
    });
}, { passive: true });

window.addEventListener("resize", syncHowToAnimation);

window.addEventListener("message", event => {
    if (event.origin !== window.location.origin) {
        return;
    }

    if (event.data?.type === "xing-how-to-go") {
        const rect = howToEmbed.getBoundingClientRect();
        const travel = Math.max(
            1,
            howToEmbed.offsetHeight -
                (document.documentElement.clientHeight || window.innerHeight)
        );
        const progress = Math.max(
            0,
            Math.min(1, event.data.progress)
        );

        window.scrollTo({
            top: window.scrollY + rect.top + progress * travel,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth"
        });
    }
});

syncHowToAnimation();


// ========================================
// AUTOMATIC QR TABLE DETECTION
// ========================================

let qrTableNumber = null;

async function initializeQRTable() {

    // 1. Read the table number from the URL

    const params = new URLSearchParams(
        window.location.search
    );

    const rawTable = params.get("table");


    // Normal homepage visit without QR code

    if (rawTable === null) {
        return;
    }


    // 2. Validate the table number

    if (!/^[1-9]\d*$/.test(rawTable)) {

        alert("Invalid table QR code.");

        return;

    }

    const tableNumber = Number(rawTable);

    if (!Number.isSafeInteger(tableNumber)) {

        alert("Invalid table number.");

        return;

    }


    // 3. Retrieve existing HTML elements

    const select =
        document.getElementById("table-number");

    const submitButton =
        tableForm.querySelector(
            'button[type="submit"]'
        );

    const help =
        tableForm.querySelector(
            ".access-code-help"
        );

    submitButton.disabled = true;

    try {

        // 4. Check for an existing session

        const session =
            await refreshDiningSession();

        if (session) {

            if (
                session.tableNumber !== tableNumber
            ) {

                alert(
                    `You already have an active ` +
                    `session at Table ${session.tableNumber}.`
                );

            }

            window.location.replace(
                `/menu.html?table=${session.tableNumber}`
            );

            return;

        }


        // 5. Open the table access dialog

        if (!tableDialog.open) {

            tableDialog.showModal();

        }

        tableAccessError.hidden = true;


        // 6. Retrieve tables from MySQL

        await loadTableOptions(select);

        // Customer may have closed the dialog
        // while tables were loading.

        if (!tableDialog.open) {
            return;
        }


        // 7. Find the table from the QR URL

        const option = Array.from(
            select.options
        ).find(item =>

            item.value === String(tableNumber)

        );


        // Table does not exist

        if (!option) {

            throw new Error(
                "This restaurant table does not exist."
            );

        }


        // Table already occupied

        if (option.disabled) {

            throw new Error(
                "This table is currently occupied. " +
                "Please contact our staff."
            );

        }


        // 8. Automatically select the table

        qrTableNumber = tableNumber;

        select.value = String(tableNumber);

        select.disabled = true;


        // 9. Update customer instructions

        if (help) {

            help.textContent =

                `Welcome to Table ${
                    String(tableNumber).padStart(2, "0")
                }. Please enter the six-digit ` +

                `access code provided by our staff.`;

        }


        // 10. Enable access verification

        submitButton.disabled = false;

        tableAccessInput.focus();

    } catch (error) {

        console.error(error);

        if (!tableDialog.open) {

            tableDialog.showModal();

        }

        tableAccessError.textContent =

            error.message ||
            "Unable to identify your table.";

        tableAccessError.hidden = false;

        submitButton.disabled = true;

    }

}


// Initialize automatic QR table detection

initializeQRTable();
