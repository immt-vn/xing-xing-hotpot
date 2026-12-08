const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");

const dbPath = require.resolve("../db");
const realtimePath = require.resolve("../utils/realtime");
const sessionManagerPath =
    require.resolve("../utils/session-manager");
const routePath = require.resolve("../routes/sessions");
const originalDbModule = require.cache[dbPath];
const originalRealtimeModule =
    require.cache[realtimePath];
const originalSessionManagerModule =
    require.cache[sessionManagerPath];
const originalRouteModule =
    require.cache[routePath];
const originalAccessSecret =
    process.env.TABLE_ACCESS_SECRET;

process.env.TABLE_ACCESS_SECRET = "a".repeat(64);

const { hashAccessCode } = require("../utils/table-access");
const codeHash = hashAccessCode(2, "123456");

let transactionCommits = 0;
let transactionRollbacks = 0;
const staffEvents = [];

const connection = {
    beginTransaction: async () => {},
    execute: async sql => {
        const query = sql.replace(/\s+/g, " ");

        if (query.includes("FROM restaurant_tables")) {
            return [[{
                id: 2,
                table_number: 7
            }], []];
        }

        if (
            query.includes("FROM dining_sessions") &&
            query.includes("WHERE table_id")
        ) {
            return [[], []];
        }

        if (query.includes("FROM table_access_codes")) {
            return [[{
                id: 9,
                code_hash: codeHash,
                used_at: null,
                failed_attempts: 0,
                is_valid: 1
            }], []];
        }

        if (query.includes("INSERT INTO dining_sessions")) {
            return [{ insertId: 15 }, []];
        }

        if (query.includes("UPDATE table_access_codes")) {
            return [{ affectedRows: 1 }, []];
        }

        if (
            query.includes("FROM dining_sessions ds") &&
            query.includes("WHERE ds.id")
        ) {
            return [[{
                id: 15,
                table_id: 2,
                table_number: 7,
                status: "active"
            }], []];
        }

        throw new Error("Unexpected SQL in session-join test.");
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

require.cache[realtimePath] = {
    id: realtimePath,
    filename: realtimePath,
    loaded: true,
    exports: {
        notifyStaff: async event => {
            staffEvents.push(event);
        }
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

const sessionRoutes = require("../routes/sessions");
const app = express();
const originalConsoleError = console.error;

app.use(express.json());
app.use(cookieParser());
app.use("/api/sessions", sessionRoutes);

console.error = () => {};

let server;

async function postJoin() {
    if (!server) {
        server = app.listen(0);
        await new Promise(resolve =>
            server.once("listening", resolve)
        );
    }

    return fetch(
        `http://127.0.0.1:${server.address().port}/api/sessions/join`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                tableNumber: 7,
                accessCode: "123456"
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

    if (originalRealtimeModule) {
        require.cache[realtimePath] =
            originalRealtimeModule;
    } else {
        delete require.cache[realtimePath];
    }

    if (originalDbModule) {
        require.cache[dbPath] = originalDbModule;
    } else {
        delete require.cache[dbPath];
    }

    if (originalAccessSecret === undefined) {
        delete process.env.TABLE_ACCESS_SECRET;
    } else {
        process.env.TABLE_ACCESS_SECRET = originalAccessSecret;
    }
});

test("valid table access code creates a dining session", async () => {
    const response = await postJoin();
    const result = await response.json();

    assert.equal(response.status, 201);
    assert.equal(result.success, true);
    assert.equal(result.data.id, 15);
    assert.equal(result.data.table_number, 7);
    assert.equal(transactionCommits, 1);
    assert.equal(transactionRollbacks, 0);
    assert.deepEqual(staffEvents, ["table:updated"]);
    assert.ok(response.headers.get("set-cookie").includes("xing_session="));
});
