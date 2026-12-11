const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const scriptPath = path.join(
    __dirname,
    "../public/staff/js/staff-realtime.js"
);

test("staff realtime client parses as a browser script", () => {
    const source = fs.readFileSync(scriptPath, "utf8");

    assert.doesNotThrow(() => new vm.Script(source));
});

test("new reservations notify staff and refresh the open reservations tab", () => {
    const events = new Map();
    const messages = [];
    let refreshes = 0;
    const context = vm.createContext({
        window: {},
        document: {
            querySelector: () => null,
            getElementById: () => null,
            addEventListener() {}
        },
        setInterval() {},
        io: () => ({ on: (event, listener) => events.set(event, listener) }),
        currentPage: "overview",
        showDashboardMessage: message => messages.push(message),
        loadReservations: () => { refreshes += 1; }
    });

    vm.runInContext(fs.readFileSync(scriptPath, "utf8"), context);
    context.window.connectStaffRealtime();

    const onReservation = events.get("reservation:new");
    onReservation();
    assert.deepEqual(messages, ["A new table reservation has arrived."]);
    assert.equal(refreshes, 0);

    context.currentPage = "reservations";
    onReservation();
    assert.equal(messages.length, 2);
    assert.equal(refreshes, 1);
});
