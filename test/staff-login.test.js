const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const loginScript = fs.readFileSync(
    path.join(__dirname, "..", "public", "staff", "js", "login.js"),
    "utf8"
);

function createElement() {

    const listeners = {};

    return {
        value: "",
        type: "password",
        disabled: true,
        hidden: true,
        textContent: "",
        attributes: {},
        listeners,
        addEventListener(eventName, listener) {
            listeners[eventName] = listener;
        },
        setAttribute(name, value) {
            this.attributes[name] = value;
        },
        focus() {}
    };

}

async function loadLoginPage(currentStaff) {

    const ids = [
        "staff-login-form",
        "username",
        "password",
        "login-button",
        "login-error",
        "active-session-notice",
        "active-session-name",
        "switch-account-button",
        "toggle-password"
    ];
    const elements = Object.fromEntries(
        ids.map(id => [id, createElement()])
    );
    const redirects = [];
    let logoutCalls = 0;

    vm.runInNewContext(loginScript, {
        document: {
            getElementById(id) {
                return elements[id];
            }
        },
        window: {
            location: {
                replace(url) {
                    redirects.push(url);
                }
            }
        },
        getCurrentStaff: async () => currentStaff,
        staffLogin: async () => {},
        staffLogout: async () => {
            logoutCalls += 1;
        },
        console
    });

    await new Promise(resolve => setImmediate(resolve));

    return {
        elements,
        redirects,
        getLogoutCalls: () => logoutCalls
    };

}

test("existing staff session stays on login page and can be signed out", async () => {

    const page = await loadLoginPage({
        username: "manager",
        fullName: "Restaurant Manager"
    });

    assert.deepEqual(page.redirects, []);
    assert.equal(
        page.elements["active-session-notice"].hidden,
        false
    );
    assert.equal(
        page.elements["active-session-name"].textContent,
        "Restaurant Manager"
    );
    assert.equal(page.elements["login-button"].disabled, true);

    await page.elements["switch-account-button"]
        .listeners.click();

    assert.equal(page.getLogoutCalls(), 1);
});

test("login form is enabled when there is no staff session", async () => {

    const page = await loadLoginPage(null);

    assert.equal(page.elements["login-button"].disabled, false);
    assert.equal(
        page.elements["active-session-notice"].hidden,
        true
    );
    assert.deepEqual(page.redirects, []);
});
