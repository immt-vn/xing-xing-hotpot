
const loginForm =
    document.getElementById("staff-login-form");

const usernameInput =
    document.getElementById("username");

const passwordInput =
    document.getElementById("password");

const loginButton =
    document.getElementById("login-button");

const loginError =
    document.getElementById("login-error");

const togglePassword =
    document.getElementById("toggle-password");

let isLoggingIn = false;


// ========================================
// SHOW / HIDE PASSWORD
// ========================================

togglePassword.addEventListener("click", () => {

    const isHidden =
        passwordInput.type === "password";

    passwordInput.type =
        isHidden ? "text" : "password";

    togglePassword.textContent =
        isHidden ? "Hide" : "Show";

    togglePassword.setAttribute(
        "aria-pressed",
        String(isHidden)
    );

});


// ========================================
// ERROR MESSAGE
// ========================================

function showLoginError(message) {

    loginError.textContent = message;

    loginError.hidden = !message;

}


// ========================================
// STAFF LOGIN
// ========================================

loginForm.addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        if (isLoggingIn || loginButton.disabled) {
            return;
        }

        const username =
            usernameInput.value
                .trim()
                .toLowerCase();

        const password =
            passwordInput.value;

        if (!username || !password) {

            showLoginError(
                "Please enter your username and password."
            );

            return;

        }

        isLoggingIn = true;

        loginButton.disabled = true;

        loginButton.textContent =
            "Signing In...";

        showLoginError("");

        try {

            await staffLogin(

                username,

                password

            );

            passwordInput.value = "";

            window.location.replace(
                "/staff/dashboard.html"
            );

        } catch (error) {

            console.error(error);

            showLoginError(

                error.message ||
                "Unable to sign in."

            );

            passwordInput.value = "";

            passwordInput.focus();

        } finally {

            isLoggingIn = false;

            loginButton.disabled = false;

            loginButton.textContent =
                "Sign In →";

        }

    }
);


// ========================================
// CHECK EXISTING STAFF SESSION
// ========================================

async function initializeLogin() {

    try {

        const staff = await getCurrentStaff();

        if (staff) {

            window.location.replace(
                "/staff/dashboard.html"
            );

            return;

        }

    } catch (error) {

        console.error(error);

        showLoginError(
            "Unable to connect to the restaurant server."
        );

    }

    loginButton.disabled = false;

}

initializeLogin();
