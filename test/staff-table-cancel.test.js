const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");

const dbPath = require.resolve("../db");
const originalDbModule = require.cache[dbPath];
const originalBaseUrl = process.env.RESTAURANT_BASE_URL;

let activeSession = true;
let connectionRequests = 0;
let transactionCommits = 0;
let transactionRollbacks = 0;
let updatedSessionId = null;

const connection = {
    beginTransaction: async () => {},
    execute: async sql => {
        const query = sql.replace(/\s+/g, " ");

        if (query.includes("FROM restaurant_tables")) {
            return [[{ id: 8, table_number: 5 }], []];
        }

        if (query.includes("FROM dining_sessions")) {
            return [
                activeSession
                    ? [{ id: 42 }]
                    : [],
                []
            ];
        }

        if (query.includes("UPDATE dining_sessions")) {
            updatedSessionId = 42;
            activeSession = false;
            return [{ affectedRows: 1 }, []];
        }

        throw new Error("Unexpected SQL in table-cancel test.");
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
    execute: async sql => {
        if (sql.includes("FROM staff_sessions ss")) {
            return [[{
                id: 3,
                username: "test-staff",
                full_name: "Test Staff",
                role: "staff",
                staff_session_id: 9
            }], []];
        }

        throw new Error("Unexpected pool query in table-cancel test.");
    },
    getConnection: async () => {
        connectionRequests += 1;
        return connection;
    }
};

process.env.RESTAURANT_BASE_URL = "http://127.0.0.1";

require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: pool
};

const staffRoutes = require("../routes/staff");
const { hashStaffToken } = require("../utils/staff-security");
const app = express();

app.use(express.json());
app.use(cookieParser());
app.use("/api/staff", staffRoutes);

let server;

async function deleteTableSession(tableId, authenticated = true) {
    if (!server) {
        server = app.listen(0);
        await new Promise(resolve =>
            server.once("listening", resolve)
        );
    }

    const headers = {
        Origin: "http://127.0.0.1"
    };

    if (authenticated) {
        const token = "a".repeat(64);
        headers.Cookie =
            `xing_staff_session=${token}`;
    }

    return fetch(
        `http://127.0.0.1:${server.address().port}` +
            `/api/staff/tables/${tableId}/session`,
        {
            method: "DELETE",
            headers
        }
    );
}

after(async () => {
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }

    const routePath = require.resolve("../routes/staff");
    const middlewarePath =
        require.resolve("../middleware/require-staff");

    delete require.cache[routePath];
    delete require.cache[middlewarePath];

    if (originalDbModule) {
        require.cache[dbPath] = originalDbModule;
    } else {
        delete require.cache[dbPath];
    }

    if (originalBaseUrl === undefined) {
        delete process.env.RESTAURANT_BASE_URL;
    } else {
        process.env.RESTAURANT_BASE_URL = originalBaseUrl;
    }
});

test("table cancellation requires an authenticated staff session", async () => {
    const response = await deleteTableSession(8, false);

    assert.equal(response.status, 401);
    assert.equal(connectionRequests, 0);
});

test("table cancellation rejects a table without an active session", async () => {
    activeSession = false;

    const response = await deleteTableSession(8);

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
        success: false,
        message: "This table has no active session."
    });
    assert.equal(transactionRollbacks, 1);
    assert.equal(transactionCommits, 0);

    activeSession = true;
});

test("table cancellation ends the session and retains orders", async () => {
    const response = await deleteTableSession(8);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        success: true,
        message:
            "Table session cancelled. Existing orders were retained.",
        data: {
            tableId: 8,
            tableNumber: 5,
            sessionId: 42,
            cancelled: true
        }
    });
    assert.equal(updatedSessionId, 42);
    assert.equal(transactionCommits, 1);
});
