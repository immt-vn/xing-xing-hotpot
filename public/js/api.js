
let diningSession = null;

// ==========================
// 1. API REQUEST HELPER
// ==========================

async function apiRequest(url, options = {}) {

    const response = await fetch(url, {
        ...options,
        credentials: "same-origin",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const result = await response.json();

    if (!response.ok || !result.success) {

        const error = new Error(
            result.message || "Request failed."
        );

        error.status = response.status;

        throw error;
    }

    return result.data;
}


// ==========================
// 2. DINING SESSION
// ==========================

function normalizeSession(data) {

    return {

        id: Number(data.id),

        tableNumber: Number(data.table_number),

        status: data.status,

        startedAt: data.started_at || null,

        expiresAt: data.expires_at || null,

        lastActivityAt:
            data.last_activity_at || null,

        isExpired:
            Number(data.is_expired) === 1

    };

}

function getDiningSession() {
    return diningSession;
}

async function refreshDiningSession() {

    try {

        const data = await apiRequest(
            "/api/sessions/current"
        );

        diningSession = normalizeSession(data);

        return diningSession;

    } catch (error) {

        diningSession = null;

        if (error.status === 401) {
            return null;
        }

        throw error;

    }

}


async function joinDiningSession(
    tableNumber,
    accessCode
) {

    const data = await apiRequest(

        "/api/sessions/join",

        {

            method: "POST",

            body: JSON.stringify({

                tableNumber,

                accessCode

            })

        }

    );

    diningSession = normalizeSession(data);
    document.dispatchEvent(
        new CustomEvent(
            "xing:session-changed"
        )
    );
    return diningSession;

}



// ==========================
// 3. LOAD AVAILABLE TABLES
// ==========================

async function loadTableOptions(selectElement) {

    selectElement.disabled = true;

    selectElement.replaceChildren(
        new Option("Loading tables...", "")
    );

    try {

        const tables = await apiRequest(
            "/api/sessions/tables"
        );

        const current = getDiningSession();

        selectElement.replaceChildren(
            new Option("Select a table", "")
        );

        tables.forEach(table => {

            const number = Number(table.table_number);

            const isCurrent =
                current?.tableNumber === number;

            const occupied =
                table.status === "occupied";

            let label = `Table ${
                String(number).padStart(2, "0")
            }`;

            if (isCurrent) {
                label += " — Your table";
            } else if (occupied) {
                label += " — Occupied";
            }

            const option = new Option(
                label,
                String(number)
            );

            option.disabled =
                (occupied && !isCurrent) ||
                (current && !isCurrent)
                    ? true
                    : false;

            option.selected = isCurrent;

            selectElement.appendChild(option);

        });

    } catch (error) {

        selectElement.replaceChildren(
            new Option("Unable to load tables", "")
        );

        throw error;

    } finally {

        selectElement.disabled = false;

    }

}
