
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

const closeDialog =
    document.getElementById("close-dialog");

const orderButtons =
    document.querySelectorAll("[data-open-table]");


// Open the dialog
orderButtons.forEach(button => {

    button.addEventListener("click", () => {

        tableDialog.showModal();

    });

});


// Close the dialog
closeDialog.addEventListener("click", () => {

    tableDialog.close();

});


// ==========================
// 3. SAVE DINING INFORMATION
// ==========================

tableForm.addEventListener("submit", event => {

    event.preventDefault();

    const tableNumber = Number(
        document.getElementById("table-number").value
    );

    const guestCount = Number(
        document.getElementById("guest-count").value
    );

    const diningSession = {
        tableNumber: tableNumber,
        guestCount: guestCount,
        startedAt: new Date().toISOString()
    };

    localStorage.setItem(
        "xingDiningSession",
        JSON.stringify(diningSession)
    );

    window.location.href =
        `/menu.html?table=${tableNumber}`;

});
