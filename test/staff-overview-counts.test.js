const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const express = require("express");

const dbPath = require.resolve("../db");
const authPath =
    require.resolve("../middleware/require-staff");
const sessionManagerPath =
    require.resolve("../utils/session-manager");
const routePath = require.resolve("../routes/staff");
const originalDbModule = require.cache[dbPath];
const originalAuthModule = require.cache[authPath];
const originalSessionManagerModule =
    require.cache[sessionManagerPath];
const originalRouteModule =
    require.cache[routePath];

const pool = {
    execute: async sql => {
        const query = sql.replace(/\s+/g, " ");

        if (query.includes("FROM restaurant_tables rt")) {
            return [[{
                total_tables: 8,
                occupied_tables: 3
            }], []];
        }

        if (query.includes("FROM orders")) {
            return [[{
                pending_orders: 1,
                open_orders: 4
            }], []];
        }

        if (query.includes("FROM payments")) {
            return [[{
                today_revenue: 125000
            }], []];
        }

        if (query.includes("FROM staff_requests")) {
            return [[{
                pending_requests: 2,
                open_requests: 5
            }], []];
        }

        throw new Error(
            "Unexpected SQL in staff-overview-counts test."
        );
    }
};

require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: pool
};

require.cache[authPath] = {
    id: authPath,
    filename: authPath,
    loaded: true,
    exports: {
        requireSameOrigin: (req, res, next) => next(),
        requireStaff: (req, res, next) => next(),
        requireRole: () => (req, res, next) => next()
    }
};

require.cache[sessionManagerPath] = {
    id: sessionManagerPath,
    filename: sessionManagerPath,
    loaded: true,
    exports: {
        cleanupExpiredSessions: async () => 0
    }
};

delete require.cache[routePath];

const staffRoutes = require("../routes/staff");
const app = express();
const originalConsoleError = console.error;

app.use("/api/staff", staffRoutes);
console.error = () => {};

let server;

async function getOverview() {
    if (!server) {
        server = app.listen(0);
        await new Promise(resolve =>
            server.once("listening", resolve)
        );
    }

    return fetch(
        `http://127.0.0.1:${server.address().port}/api/staff/overview`
    );
}

after(async () => {
    console.error = originalConsoleError;

    if (server) {
        await new Promise(resolve => server.close(resolve));
    }

    for (const [modulePath, originalModule] of [
        [routePath, originalRouteModule],
        [sessionManagerPath, originalSessionManagerModule],
        [authPath, originalAuthModule],
        [dbPath, originalDbModule]
    ]) {
        if (originalModule) {
            require.cache[modulePath] = originalModule;
        } else {
            delete require.cache[modulePath];
        }
    }
});

test("overview includes occupied and unfinished work counts", async () => {
    const response = await getOverview();
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.equal(result.data.occupiedTables, 3);
    assert.equal(result.data.pendingOrders, 1);
    assert.equal(result.data.openOrders, 4);
    assert.equal(result.data.staffRequests, 2);
    assert.equal(result.data.openRequests, 5);
});
