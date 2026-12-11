const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");
const { ensureReservationSchema } = require("../utils/reservation-schema");

test("startup creates a missing reservations table without rerunning the migration", async () => {
    let tableExists = false;
    let migrations = 0;
    const pool = {
        async execute(sql) {
            assert.equal(sql, "SELECT completed_at FROM reservations LIMIT 0");
            if (!tableExists) {
                throw Object.assign(new Error("Missing table"), { code: "ER_NO_SUCH_TABLE" });
            }
        },
        async query(sql) {
            assert.match(sql, /CREATE TABLE IF NOT EXISTS reservations/);
            tableExists = true;
            migrations += 1;
        }
    };

    await ensureReservationSchema(pool);
    await ensureReservationSchema(pool);
    assert.equal(migrations, 1);
});

test("startup adds the completion column to an existing reservations table", async () => {
    let migrated = false;
    await ensureReservationSchema({
        async execute() {
            throw Object.assign(new Error("Missing column"), { code: "ER_BAD_FIELD_ERROR" });
        },
        async query(sql) {
            assert.match(sql, /ALTER TABLE reservations ADD COLUMN completed_at/);
            migrated = true;
        }
    });
    assert.equal(migrated, true);
});

test("staff can list, complete, and delete reservations", async t => {
    const reservations = [];
    const dbPath = require.resolve("../db");
    require.cache[dbPath] = {
        id: dbPath,
        filename: dbPath,
        loaded: true,
        exports: {
            async execute(sql, params) {
                if (sql.includes("INSERT INTO reservations")) {
                    const [guest_name, phone, party_size, visit] = params;
                    const id = reservations.length + 1;
                    reservations.push({
                        id, guest_name, phone, party_size, completed: 0,
                        reserved_for: visit.slice(0, 16)
                    });
                    return [{ insertId: id }];
                }
                if (sql.includes("FROM staff_sessions")) {
                    return [[{ id: 1, role: "staff" }]];
                }
                if (sql.startsWith("UPDATE reservations SET reserved_for")) {
                    assert.match(sql, /AND completed_at IS NULL/);
                    const [visit, id] = params;
                    const reservation = reservations.find(row => row.id === id && !row.completed);
                    if (!reservation) {
                        return [{ affectedRows: 0 }];
                    }
                    reservation.reserved_for = visit.slice(0, 16);
                    return [{ affectedRows: 1 }];
                }
                if (sql.startsWith("UPDATE reservations") || sql.startsWith("DELETE FROM reservations")) {
                    const index = reservations.findIndex(row => row.id === params[0]);
                    if (index < 0) {
                        return [{ affectedRows: 0 }];
                    }
                    if (sql.startsWith("UPDATE")) {
                        reservations[index].completed = 1;
                    } else {
                        reservations.splice(index, 1);
                    }
                    return [{ affectedRows: 1 }];
                }
                assert.match(sql, /FROM reservations/);
                return [reservations];
            }
        }
    };

    const app = express();
    app.use(express.json(), cookieParser());
    const { publicRouter, staffRouter } = require("../routes/reservations");
    app.use("/api/reservations", publicRouter);
    app.use("/api/staff/reservations", staffRouter);
    const server = app.listen(0, "127.0.0.1");
    t.after(() => new Promise(resolve => server.close(resolve)));
    await new Promise(resolve => server.once("listening", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const previousOrigin = process.env.RESTAURANT_BASE_URL;
    process.env.RESTAURANT_BASE_URL = origin;
    t.after(() => {
        if (previousOrigin === undefined) {
            delete process.env.RESTAURANT_BASE_URL;
        } else {
            process.env.RESTAURANT_BASE_URL = previousOrigin;
        }
    });
    const url = `${origin}/api/reservations`;
    const staffUrl = `${origin}/api/staff/reservations`;
    const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const booking = {
        guestName: "Lin Chen",
        phone: "+84 123 456 789",
        partySize: 4,
        date,
        time: "18:30"
    };
    const submit = details => fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(details)
    });

    assert.equal((await submit({ ...booking, date: "2020-01-01" })).status, 400);
    assert.equal((await submit({ ...booking, date: "2099-02-30" })).status, 400);
    assert.equal((await submit({ ...booking, partySize: 0 })).status, 400);
    assert.equal((await submit({ ...booking, time: "09:59" })).status, 400);
    assert.equal((await submit({ ...booking, time: "22:00" })).status, 400);
    assert.equal(reservations.length, 0);

    const created = await submit(booking);
    assert.equal(created.status, 201);
    assert.deepEqual((await created.json()).data, { id: 1 });
    assert.equal((await fetch(url)).status, 404);
    assert.equal((await fetch(staffUrl)).status, 401);

    const headers = { Cookie: `xing_staff_session=${"a".repeat(64)}`, Origin: origin };
    const staffList = await fetch(staffUrl, { headers });
    assert.equal(staffList.status, 200);
    assert.deepEqual((await staffList.json()).data, [{
        id: 1,
        guest_name: booking.guestName,
        phone: booking.phone,
        party_size: booking.partySize,
        completed: 0,
        reserved_for: `${date} 18:30`
    }]);

    const reschedule = (time, requestHeaders = headers) => fetch(`${staffUrl}/1/reschedule`, {
        method: "PATCH",
        headers: { ...requestHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ date, time })
    });
    assert.equal((await reschedule("19:15", {})).status, 401);
    assert.equal((await reschedule("22:00")).status, 400);
    assert.equal((await reschedule("19:15")).status, 200);
    const rescheduled = await fetch(staffUrl, { headers });
    assert.equal((await rescheduled.json()).data[0].reserved_for, `${date} 19:15`);

    const completeUrl = `${staffUrl}/1/complete`;
    assert.equal((await fetch(completeUrl, { method: "PATCH" })).status, 401);
    assert.equal((await fetch(completeUrl, {
        method: "PATCH",
        headers: { ...headers, Origin: "https://other.example" }
    })).status, 403);
    assert.equal((await fetch(completeUrl, { method: "PATCH", headers })).status, 200);
    const completed = await fetch(staffUrl, { headers });
    assert.equal((await completed.json()).data[0].completed, 1);
    assert.equal((await reschedule("19:30")).status, 409);

    const deleteUrl = `${staffUrl}/1`;
    assert.equal((await fetch(deleteUrl, { method: "DELETE", headers })).status, 200);
    assert.equal((await fetch(deleteUrl, { method: "DELETE", headers })).status, 404);
    const remaining = await fetch(staffUrl, { headers });
    assert.deepEqual((await remaining.json()).data, []);
});
