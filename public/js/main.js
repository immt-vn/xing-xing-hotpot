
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

tableDialog.addEventListener("click", event => {

    if (event.target === tableDialog) {
        tableDialog.close();
    }

});


// ==========================
// 3. SAVE DINING INFORMATION
// ==========================

tableForm.addEventListener("submit", event => {

    event.preventDefault();

    const tableNumber = Number(
        document.getElementById("table-number").value
    );

    const diningSession = {
        tableNumber: tableNumber,
        startedAt: new Date().toISOString()
    };

    localStorage.setItem(
        "xingDiningSession",
        JSON.stringify(diningSession)
    );

    window.location.href =
        `/menu.html?table=${tableNumber}`;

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
        howToEmbed.offsetHeight - window.innerHeight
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
            howToEmbed.offsetHeight - window.innerHeight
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
