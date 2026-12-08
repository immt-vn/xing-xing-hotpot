const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");

const dbPath = require.resolve("../db");
const originalDbModule = require.cache[dbPath];

let connectionRequests = 0;
let paymentCreated = false;
let paymentInsertValues;
let transactionCommits = 0;
let transactionRollbacks = 0;

const connection = {
    beginTransaction: async () => {},
    execute: async (sql, params) => {
        const query = sql.replace(/\s+/g, " ");

        if (query.includes("FROM dining_sessions ds")) {
            return [[{
                id: 7,
                table_id: 8,
                status: "active",
                expires_at: new Date(Date.now() + 60 * 60 * 1000),
                is_active: 1,
                table_number: 8
            }], []];
        }

        if (query.includes("FROM payments p")) {
            if (!paymentCreated) {
                return [[], []];
            }

            return [[{
                id: 51,
                session_id: 7,
                amount: 159000,
                method: "mock_cash",
                status: "success",
                transaction_reference: "XING-MOCK",
                created_at: new Date(),
                table_number: 8
            }], []];
        }

        if (query.includes("FROM orders o")) {
            return [[{
                total_orders: 1,
                total_items: 1,
                total_amount: 159000
            }], []];
        }

        if (query.includes("INSERT INTO payments")) {
            paymentCreated = true;
            paymentInsertValues = params;
            return [{ affectedRows: 1 }, []];
        }

        if (query.includes("UPDATE dining_sessions")) {
            return [{ affectedRows: 1 }, []];
        }

        if (query.includes("UPDATE staff_requests")) {
            return [{ affectedRows: 1 }, []];
        }

        throw new Error("Unexpected SQL in checkout test.");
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
    getConnection: async () => {
        connectionRequests += 1;
        return connection;
    }
};

require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: pool
};

const paymentRoutes = require("../routes/payments");
const app = express();
const originalConsoleError = console.error;

app.use(express.json());
app.use(cookieParser());
app.use("/api/payments", paymentRoutes);

console.error = () => {};

let server;

async function postCheckout(body, headers = {}) {
    if (!server) {
        server = app.listen(0);
        await new Promise(resolve =>
            server.once("listening", resolve)
        );
    }

    return fetch(
        `http://127.0.0.1:${server.address().port}/api/payments/checkout`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...headers
            },
            body: JSON.stringify(body)
        }
    );
}

after(async () => {
    console.error = originalConsoleError;

    if (server) {
        await new Promise(resolve => server.close(resolve));
    }

    const routePath = require.resolve("../routes/payments");
    delete require.cache[routePath];

    if (originalDbModule) {
        require.cache[dbPath] = originalDbModule;
    } else {
        delete require.cache[dbPath];
    }
});

test("checkout validates the expected amount and session ID", async () => {
    const response = await postCheckout({
        method: "mock_cash",
        expectedAmount: 159000,
        expectedSessionId: 1
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), {
        success: false,
        message: "Dining session not found."
    });
});

test("checkout rejects a missing expected amount", async () => {
    const requestsBefore = connectionRequests;
    const response = await postCheckout({
        method: "mock_cash",
        expectedSessionId: 1
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        success: false,
        message: "Invalid expected bill amount."
    });
    assert.equal(connectionRequests, requestsBefore);
});

test("checkout charges the submitted expected amount for the active session", async () => {
    const response = await postCheckout(
        {
            method: "mock_cash",
            expectedAmount: 159000,
            expectedSessionId: 7
        },
        {
            Cookie: `xing_session=${"a".repeat(64)}`
        }
    );

    assert.equal(response.status, 201);
    const result = await response.json();

    assert.equal(result.success, true);
    assert.equal(result.message, "Simulated payment successful.");
    assert.equal(result.data.paymentId, 51);
    assert.equal(result.data.sessionId, 7);
    assert.equal(result.data.tableNumber, 8);
    assert.equal(result.data.amount, 159000);
    assert.equal(result.data.method, "mock_cash");
    assert.equal(result.data.status, "success");
    assert.equal(
        result.data.transactionReference,
        "XING-MOCK"
    );
    assert.equal(result.data.simulated, true);
    assert.equal(Number.isNaN(Date.parse(result.data.paidAt)), false);
    assert.equal(paymentInsertValues[0], 7);
    assert.equal(paymentInsertValues[1], 159000);
    assert.equal(paymentInsertValues[2], "mock_cash");
    assert.equal(transactionCommits, 1);
    assert.equal(transactionRollbacks, 1);
});
