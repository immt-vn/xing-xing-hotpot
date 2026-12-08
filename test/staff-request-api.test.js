const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");

const dbPath = require.resolve("../db");
const routePath = require.resolve("../routes/staff-requests");
const originalDbModule = require.cache[dbPath];
const originalRouteModule = require.cache[routePath];
const originalRestaurantBaseUrl =
    process.env.RESTAURANT_BASE_URL;

process.env.RESTAURANT_BASE_URL =
    "https://restaurant.test";

let transactionCommits = 0;
let transactionRollbacks = 0;

const connection = {
    beginTransaction: async () => {},
    execute: async sql => {
        const query = sql.replace(/\s+/g, " ");

        if (query.includes("FROM dining_sessions")) {
            return [[{
                id: 15,
                table_id: 2,
                status: "active"
            }], []];
        }

        if (query.includes("FROM staff_requests")) {
            return [[], []];
        }

        if (query.includes("INSERT INTO staff_requests")) {
            return [{ insertId: 39 }, []];
        }

        throw new Error(
            "Unexpected SQL in staff-request API test."
        );
    },
    commit: async () => {
        transactionCommits += 1;
    },
    rollback: async () => {
        transactionRollbacks += 1;
    },
    release: () => {}
};

const pool = {
    getConnection: async () => connection
};

require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: pool
};

delete require.cache[routePath];

const staffRequestRoutes =
    require("../routes/staff-requests");
const app = express();
const originalConsoleError = console.error;

app.use(express.json());
app.use(cookieParser());
app.use("/api/requests", staffRequestRoutes);

console.error = () => {};

let server;

async function postAssistanceRequest() {
    if (!server) {
        server = app.listen(0);
        await new Promise(resolve =>
            server.once("listening", resolve)
        );
    }

    return fetch(
        `http://127.0.0.1:${server.address().port}/api/requests`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://restaurant.test",
                Cookie: `xing_session=${"a".repeat(64)}`
            },
            body: JSON.stringify({
                expectedSessionId: 15,
                requestType: "broth",
                note: ""
            })
        }
    );
}

after(async () => {
    console.error = originalConsoleError;

    if (server) {
        await new Promise(resolve => server.close(resolve));
    }

    if (originalRouteModule) {
        require.cache[routePath] = originalRouteModule;
    } else {
        delete require.cache[routePath];
    }

    if (originalDbModule) {
        require.cache[dbPath] = originalDbModule;
    } else {
        delete require.cache[dbPath];
    }

    if (originalRestaurantBaseUrl === undefined) {
        delete process.env.RESTAURANT_BASE_URL;
    } else {
        process.env.RESTAURANT_BASE_URL =
            originalRestaurantBaseUrl;
    }
});

test("customer assistance requests are served at /api/requests", async () => {
    const response = await postAssistanceRequest();
    const result = await response.json();

    assert.equal(response.status, 201);
    assert.equal(result.success, true);
    assert.equal(result.data.id, 39);
    assert.equal(result.data.sessionId, 15);
    assert.equal(result.data.requestType, "broth");
    assert.equal(transactionCommits, 1);
    assert.equal(transactionRollbacks, 0);
});
