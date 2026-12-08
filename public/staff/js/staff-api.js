
async function staffApiRequest(url, options = {}) {

    const response = await fetch(url, {

        ...options,

        credentials: "same-origin",

        cache: "no-store",

        headers: {

            "Content-Type": "application/json",

            ...options.headers

        }

    });

    let result;

    try {

        result = await response.json();

    } catch {

        const error = new Error(
            "Invalid response from server."
        );

        error.status = response.status;

        throw error;

    }

    if (!response.ok || !result.success) {

        const error = new Error(

            result.message ||
            "Staff request failed."

        );

        error.status = response.status;

        throw error;

    }

    return result.data;

}


// ========================================
// STAFF AUTHENTICATION
// ========================================

async function staffLogin(username, password) {

    return staffApiRequest(

        "/api/staff/auth/login",

        {

            method: "POST",

            body: JSON.stringify({

                username,

                password

            })

        }

    );

}


async function getCurrentStaff() {

    try {

        return await staffApiRequest(
            "/api/staff/auth/current"
        );

    } catch (error) {

        if (error.status === 401) {

            return null;

        }

        throw error;

    }

}


async function staffLogout() {

    await staffApiRequest(

        "/api/staff/auth/logout",

        {
            method: "POST"
        }

    );

    window.location.replace(
        "/staff/login.html"
    );

}
