const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");

const dbPath = require.resolve("../db");
const sessionManagerPath =
    require.resolve("../utils/session-manager");
const routePath = require.resolve("../routes/orders");
const originalDbModule = require.cache[dbPath];
const originalSessionManagerModule =
    require.cache[sessionManagerPath];
const originalRouteModule =
    require.cache[routePath];

let transactionCommits = 0;
let transactionRollbacks = 0;
let activityUpdates = 0;
let orderItemValues;

const connection = {
    beginTransaction: async () => {},
    execute: async (sql, params) => {
        const query = sql.replace(/\s+/g, " ");

        if (query.includes("UPDATE dining_sessions")) {
            activityUpdates += 1;
            return [{ affectedRows: 1 }, []];
        }

        if (query.includes("FROM dining_sessions")) {
            return [[{
                id: 7,
                table_id: 2,
                status: "active"
            }], []];
        }

        if (
            query.includes("FROM orders") &&
            query.includes("idempotency_key")
        ) {
            return [[], []];
        }

        if (query.includes("FROM menu_items")) {
            return [[{
                id: 4,
                name: "Premium Wagyu Beef",
                price: 199000,
                requires_soup_selection: 0
            }], []];
        }

        if (query.includes("INSERT INTO orders")) {
            return [{ insertId: 301 }, []];
        }

        if (query.includes("INSERT INTO order_items")) {
            orderItemValues = params;
            return [{ affectedRows: 1 }, []];
        }

        throw new Error("Unexpected SQL in order-submit test.");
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

delete require.cache[sessionManagerPath];
delete require.cache[routePath];

const orderRoutes = require("../routes/orders");
const app = express();
const originalConsoleError = console.error;

app.use(express.json());
app.use(cookieParser());
app.use("/api/orders", orderRoutes);

console.error = () => {};

let server;

async function postOrder() {
    if (!server) {
        server = app.listen(0);
        await new Promise(resolve =>
            server.once("listening", resolve)
        );
    }

    return fetch(
        `http://127.0.0.1:${server.address().port}/api/orders`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Cookie: `xing_session=${"a".repeat(64)}`
            },
            body: JSON.stringify({
                expectedSessionId: 7,
                idempotencyKey:
                    "00000000-0000-4000-8000-000000000001",
                items: [{ id: 4, quantity: 2 }]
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

    if (originalSessionManagerModule) {
        require.cache[sessionManagerPath] =
            originalSessionManagerModule;
    } else {
        delete require.cache[sessionManagerPath];
    }

    if (originalDbModule) {
        require.cache[dbPath] = originalDbModule;
    } else {
        delete require.cache[dbPath];
    }
});

test("order submission updates session activity and commits the order", async () => {
    const response = await postOrder();

    assert.equal(response.status, 201);
    const result = await response.json();

    assert.equal(result.success, true);
    assert.equal(result.data.orderId, 301);
    assert.equal(result.data.total, 398000);
    assert.equal(activityUpdates, 1);
    assert.deepEqual(orderItemValues, [301, 4, 2, 199000, null]);
    assert.equal(transactionCommits, 1);
    assert.equal(transactionRollbacks, 0);
});
