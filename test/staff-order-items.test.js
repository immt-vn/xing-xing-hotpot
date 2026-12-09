const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");
const { BILLABLE_ORDER_ITEM, ORDER_ITEM_STATUS, ORDER_ITEM_STATUS_PATH } = require("../utils/order-item-status");

test("staff can complete dishes and remove only unpaid dishes from the bill", async t => {
    const session = { id: 42, status: "active", is_active: 1, table_number: 5 };
    const order = { id: 12, session_id: session.id, status: "preparing" };
    const items = [
        { id: 20, status: null, quantity: 2, price: 50000 },
        { id: 21, status: null, quantity: 1, price: 30000 }
    ];
    let paid = false;

    const connection = {
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values) => {
            const query = sql.trim().replace(/\s+/g, " ");
            if (query.includes("FROM dining_sessions")) return [[session]];
            if (query.includes("FROM payments")) return [paid ? [{ id: 1 }] : []];
            if (query.startsWith("SELECT session_id FROM orders")) return [[order]];
            if (query.startsWith("SELECT id, status FROM orders")) return [[order]];
            if (query.startsWith("SELECT oi.id, " + ORDER_ITEM_STATUS + " AS item_status FROM order_items")) {
                assert.deepEqual(values, [order.id]);
                return [items.map(item => ({ id: item.id, item_status: item.status }))];
            }
            if (query.startsWith("UPDATE order_items")) {
                const [path, status, id] = values;
                assert.equal(path, ORDER_ITEM_STATUS_PATH);
                assert.match(query, /JSON_SET\(COALESCE\(customization_json, JSON_OBJECT\(\)\)/);
                items.find(item => item.id === id).status = status;
                return [{ affectedRows: 1 }];
            }
            if (query.startsWith("UPDATE orders")) {
                order.status = values[0];
                return [{ affectedRows: 1 }];
            }
            if (query.includes("AS total_amount")) {
                assert.ok(query.includes(BILLABLE_ORDER_ITEM));
                const billable = items.filter(item => item.status !== "cancelled");
                return [[{
                    total_orders: Number(billable.length > 0),
                    total_items: billable.reduce((sum, item) => sum + item.quantity, 0),
                    total_amount: billable.reduce((sum, item) => sum + item.quantity * item.price, 0)
                }]];
            }
            throw new Error(`Unexpected SQL: ${query}`);
        }
    };

    const pool = {
        getConnection: async () => connection,
        execute: async sql => {
            assert.match(sql, /FROM staff_sessions ss/);
            return [[{ id: 3, role: "staff", staff_session_id: 9 }]];
        }
    };
    const dbPath = require.resolve("../db");
    require.cache[dbPath] = { id: dbPath, loaded: true, exports: pool };
    process.env.RESTAURANT_BASE_URL = "http://127.0.0.1";

    const app = express();
    app.use(express.json(), cookieParser());
    app.use("/staff", require("../routes/staff"));
    app.use("/payments", require("../routes/payments"));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
    t.after(() => new Promise(resolve => server.close(resolve)));

    const base = `http://127.0.0.1:${server.address().port}`;
    const token = "a".repeat(64);
    const update = (id, status, authenticated = true) => fetch(`${base}/staff/orders/12/items/${id}/status`, {
        method: "PATCH",
        headers: {
            Origin: "http://127.0.0.1",
            "Content-Type": "application/json",
            Cookie: authenticated ? `xing_staff_session=${token}` : ""
        },
        body: JSON.stringify({ status })
    });
    const bill = async () => {
        const response = await fetch(`${base}/payments/bill`, { headers: { Cookie: `xing_session=${token}` } });
        assert.equal(response.status, 200);
        return (await response.json()).data;
    };

    assert.equal((await update(20, "completed", false)).status, 401);
    assert.equal((await update(99, "cancelled")).status, 404);
    assert.equal((await update(20, "completed")).status, 200);
    assert.equal(order.status, "preparing");
    assert.equal((await bill()).totalAmount, 130000);

    paid = true;
    assert.equal((await update(21, "cancelled")).status, 409);
    assert.equal((await bill()).totalAmount, 130000);
    paid = false;

    assert.equal((await update(21, "cancelled")).status, 200);
    assert.equal((await update(21, "cancelled")).status, 200);
    assert.equal(order.status, "served");
    assert.equal((await bill()).totalAmount, 100000);
    assert.equal((await update(20, "cancelled")).status, 200);
    assert.equal(order.status, "cancelled");
    assert.equal((await bill()).totalAmount, 0);
});
