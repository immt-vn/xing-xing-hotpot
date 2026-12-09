const { executeOrderItemQuery, isMissingOrderItemStatus } = require("../utils/order-item-schema");

const {
    notifyStaff,
    notifyCustomer,
    notifyCustomersOfMenuUpdate
} = require("../utils/realtime");
const {
    generateAccessCode,

    hashAccessCode

} = require("../utils/table-access");

const express = require("express");

const pool = require("../db");

const {
    requireStaff,
    requireSameOrigin,
    requireRole
} = require("../middleware/require-staff");

const {

    cleanupExpiredSessions

} = require("../utils/session-manager");


const router = express.Router();
const ACCESS_CODE_TTL_MINUTES = Number(
    process.env.ACCESS_CODE_TTL_MINUTES || 15
);

if (
    !Number.isInteger(ACCESS_CODE_TTL_MINUTES) ||
    ACCESS_CODE_TTL_MINUTES < 1 ||
    ACCESS_CODE_TTL_MINUTES > 60
) {

    throw new Error(
        "Invalid access code expiration configuration."
    );

}

// Protect every staff endpoint

router.use(requireSameOrigin);

router.use(requireStaff);

router.use((req, res, next) => {

    res.set("Cache-Control", "no-store");

    next();

});


// ========================================
// 1. DASHBOARD OVERVIEW
// GET /api/staff/overview
// ========================================

router.get("/overview", async (req, res) => {

    try {

        await cleanupExpiredSessions();

        const [tables] = await pool.execute(`
            SELECT
                COUNT(*) AS total_tables,

                COUNT(ds.id) AS occupied_tables

            FROM restaurant_tables rt

            LEFT JOIN dining_sessions ds

                ON ds.table_id = rt.id

                AND ds.status = 'active'
        `);


        const [orders] = await pool.execute(`
            SELECT
                COUNT(
                    CASE
                        WHEN status = 'submitted'
                        THEN 1
                    END
                ) AS pending_orders,
                COUNT(*) AS open_orders

            FROM orders

            WHERE status IN (
                'submitted',
                'preparing'
            )
        `);


        // Calculate today's revenue using
        // Vietnam's UTC+7 calendar day

        const [payments] = await pool.execute(`
            SELECT

                COALESCE(SUM(amount), 0)
                    AS today_revenue

            FROM payments

            WHERE status = 'success'

                AND DATE(
                    CONVERT_TZ(
                        created_at,
                        @@session.time_zone,
                        '+07:00'
                    )
                ) = DATE(
                    UTC_TIMESTAMP()
                    + INTERVAL 7 HOUR
                )
        `);

        const [requests] = await pool.execute(`

            SELECT
                COUNT(
                    CASE
                        WHEN status = 'pending'
                        THEN 1
                    END
                ) AS pending_requests,
                COUNT(*) AS open_requests

            FROM staff_requests

            WHERE status IN (
                'pending',
                'acknowledged'
            )

        `);

        res.json({

            success: true,

            data: {

                totalTables:
                    Number(tables[0].total_tables),

                occupiedTables:
                    Number(tables[0].occupied_tables),

                pendingOrders:
                    Number(orders[0].pending_orders),

                openOrders:
                    Number(orders[0].open_orders),

                todayRevenue:
                    Number(payments[0].today_revenue),

                staffRequests:
                    Number(requests[0].pending_requests),

                openRequests:
                    Number(requests[0].open_requests)
            }

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message:
                "Unable to load restaurant overview."

        });

    }

});


// ========================================
// 2. RESTAURANT TABLE INFORMATION
// GET /api/staff/tables
// ========================================

router.get("/tables", async (req, res) => {

    try {

        await cleanupExpiredSessions();

        const [rows] = await executeOrderItemQuery(pool, `
            SELECT

                rt.id,

                rt.table_number,

                ds.id AS session_id,

                ds.started_at,

                ds.expires_at AS session_expires_at,

                ds.last_activity_at,

                CASE

                    WHEN ds.id IS NOT NULL

                    AND (
                        ds.expires_at IS NULL
                        OR ds.expires_at <= NOW()
                    )

                    THEN 1

                    ELSE 0

                END AS session_expired,

                tac.expires_at AS code_expires_at,

                CASE

                    WHEN tac.used_at IS NULL

                        AND tac.expires_at > NOW()

                        AND tac.failed_attempts < ?

                    THEN 1

                    ELSE 0

                END AS code_active,

                COALESCE(
                    totals.order_count, 0
                ) AS order_count,

                COALESCE(
                    totals.bill_total, 0
                ) AS bill_total

            FROM restaurant_tables rt

            LEFT JOIN dining_sessions ds

                ON ds.table_id = rt.id

                AND ds.status = 'active'

            LEFT JOIN table_access_codes tac

                ON tac.table_id = rt.id

            LEFT JOIN (

                SELECT

                    o.session_id,

                    COUNT(DISTINCT o.id)
                        AS order_count,

                    SUM(
                        oi.quantity * oi.unit_price
                    ) AS bill_total

                FROM orders o

                JOIN order_items oi

                    ON oi.order_id = o.id

                WHERE o.status != 'cancelled'
                    AND oi.status <> 'cancelled'

                GROUP BY o.session_id

            ) totals

                ON totals.session_id = ds.id

            ORDER BY rt.table_number

        `, [

            Number(
                process.env.ACCESS_CODE_MAX_ATTEMPTS || 5
            )

        ]);


        const tables = rows.map(row => {

            const occupied =
                row.session_id !== null;

            const hasActiveCode =
                Number(row.code_active) === 1;

            return {

                id: Number(row.id),

                tableNumber:
                    Number(row.table_number),

                status: occupied

                    ? "occupied"

                    : hasActiveCode

                        ? "reserved"

                        : "available",

                sessionId: occupied
                    ? Number(row.session_id)
                    : null,

                startedAt:
                    row.started_at,

                sessionExpiresAt:
                    row.session_expires_at,

                sessionExpired:
                    Number(row.session_expired) === 1,

                lastActivityAt:
                    row.last_activity_at,

                codeExpiresAt:
                    hasActiveCode
                        ? row.code_expires_at
                        : null,

                orderCount:
                    Number(row.order_count),

                billTotal:
                    Number(row.bill_total)

            };

        });


        res.json({

            success: true,

            data: tables

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message:
                "Unable to load restaurant tables."

        });

    }

});

// ========================================
// GENERATE OR RENEW TABLE ACCESS CODE
// POST /api/staff/tables/:id/access-code
// ========================================

router.post("/tables/:id/access-code", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const tableId = Number(req.params.id);

        if (
            !Number.isSafeInteger(tableId) ||
            tableId < 1
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid table ID."

            });

        }


        // Release expired empty dining sessions

        await cleanupExpiredSessions();


        // Start database transaction

        connection = await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;


        // Find and lock restaurant table

        const [tables] = await connection.execute(`
            SELECT id, table_number

            FROM restaurant_tables

            WHERE id = ?

            FOR UPDATE

        `, [tableId]);

        if (!tables.length) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(404).json({

                success: false,

                message: "Restaurant table not found."

            });

        }

        const table = tables[0];


        // Check whether the table is occupied

        const [sessions] = await connection.execute(`
            SELECT id

            FROM dining_sessions

            WHERE table_id = ?

                AND status = 'active'

            FOR UPDATE

        `, [tableId]);

        if (sessions.length > 0) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(409).json({

                success: false,

                message:
                    "Cannot generate an access code " +
                    "for an occupied table."

            });

        }

        // Generate secure six-digit code

        const code = generateAccessCode();

        const codeHash =
            hashAccessCode(tableId, code);


        // Insert or replace existing access code

        await connection.execute(`
            INSERT INTO table_access_codes (

                table_id,

                code_hash,

                expires_at,

                used_at,

                failed_attempts

            )

            VALUES (

                ?,

                ?,

                TIMESTAMPADD(MINUTE, ?, NOW()),

                NULL,

                0
            )

            ON DUPLICATE KEY UPDATE

                code_hash = ?,

                expires_at =
                    TIMESTAMPADD(MINUTE, ?, NOW()),

                used_at = NULL,

                failed_attempts = 0,

                created_at = CURRENT_TIMESTAMP

        `, [

            tableId,

            codeHash,

            ACCESS_CODE_TTL_MINUTES,

            codeHash,

            ACCESS_CODE_TTL_MINUTES

        ]);

        // Retrieve code expiration

        const [records] = await connection.execute(`
            SELECT expires_at

            FROM table_access_codes

            WHERE table_id = ?

        `, [tableId]);

        // Save transaction

        await connection.commit();
        transactionOpen = false;

        // STEP 111.6 — Notify staff dashboard

        void notifyStaff("table:updated");

        // Return plaintext code to authorized staff

        res.status(201).json({

            success: true,

            message:
                "Table access code generated successfully.",

            data: {

                tableId,

                tableNumber:
                    Number(table.table_number),

                code,

                expiresAt:
                    records[0].expires_at,

                validForMinutes:
                    ACCESS_CODE_TTL_MINUTES

            }

        });

    } catch (error) {

        if (connection && transactionOpen) {

            await connection.rollback();

        }

        console.error(error);

        res.status(500).json({

            success: false,

            message:
                "Unable to generate table access code."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});

// ========================================
// REVOKE UNUSED ACCESS CODE
// DELETE /api/staff/tables/:id/access-code
// ========================================

router.delete("/tables/:id/access-code", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const tableId = Number(req.params.id);

        if (
            !Number.isSafeInteger(tableId) ||
            tableId < 1
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid table ID."

            });

        }

        connection = await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;


        // Lock restaurant table

        const [tables] = await connection.execute(`
            SELECT id

            FROM restaurant_tables

            WHERE id = ?

            FOR UPDATE

        `, [tableId]);

        if (!tables.length) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(404).json({

                success: false,

                message: "Restaurant table not found."

            });

        }


        // Prevent changes to occupied tables

        const [sessions] = await connection.execute(`
            SELECT id

            FROM dining_sessions

            WHERE table_id = ?

                AND status = 'active'

            FOR UPDATE

        `, [tableId]);

        if (sessions.length > 0) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(409).json({

                success: false,

                message:
                    "This table already has an active session."

            });

        }

        // Delete unused access code

        await connection.execute(`
            DELETE FROM table_access_codes

            WHERE table_id = ?

                AND used_at IS NULL

        `, [tableId]);

        await connection.commit();
        transactionOpen = false;
        void notifyStaff("table:updated");

        res.json({

            success: true,

            message: "Access code revoked.",

            data: {

                tableId,

                revoked: true

            }

        });

    } catch (error) {

        if (connection && transactionOpen) {

            await connection.rollback();

        }

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to revoke access code."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});

// ========================================
// CANCEL ACTIVE TABLE SESSION
// DELETE /api/staff/tables/:id/session
// ========================================

router.delete("/tables/:id/session", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const tableId = Number(req.params.id);

        if (
            !Number.isSafeInteger(tableId) ||
            tableId < 1
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid table ID."

            });

        }

        connection = await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;

        const [tables] = await connection.execute(`
            SELECT id, table_number
            FROM restaurant_tables
            WHERE id = ?
            FOR UPDATE
        `, [tableId]);

        if (!tables.length) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(404).json({

                success: false,

                message: "Restaurant table not found."

            });

        }

        const [sessions] = await connection.execute(`
            SELECT id
            FROM dining_sessions
            WHERE table_id = ?
                AND status = 'active'
            FOR UPDATE
        `, [tableId]);

        if (!sessions.length) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(409).json({

                success: false,

                message: "This table has no active session."

            });

        }

        const [result] = await connection.execute(`
            UPDATE dining_sessions
            SET
                status = 'cancelled',
                closed_at = COALESCE(
                    closed_at,
                    CURRENT_TIMESTAMP
                )
            WHERE id = ?
                AND status = 'active'
        `, [sessions[0].id]);

        if (result.affectedRows !== 1) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(409).json({

                success: false,

                message: "This table session has already ended."

            });

        }

        await connection.commit();

        transactionOpen = false;

        res.json({

            success: true,

            message:
                "Table session cancelled. Existing orders were retained.",

            data: {

                tableId,

                tableNumber:
                    Number(tables[0].table_number),

                sessionId:
                    Number(sessions[0].id),

                cancelled: true

            }

        });

    } catch (error) {

        if (connection && transactionOpen) {

            await connection.rollback();

        }

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to cancel table session."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});

// ========================================
// GET CUSTOMER ORDERS
// GET /api/staff/orders
// ========================================

router.get("/orders", async (req, res) => {

    try {

        const status = req.query.status || "all";

        const tableId = req.query.tableId
            ? Number(req.query.tableId)
            : null;

        const validStatuses = [
            "all",
            "submitted",
            "preparing",
            "served",
            "cancelled"
        ];

        if (!validStatuses.includes(status)) {

            return res.status(400).json({
                success: false,
                message: "Invalid order status."
            });

        }

        if (
            tableId !== null &&
            (
                !Number.isSafeInteger(tableId) ||
                tableId < 1
            )
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid table ID."
            });

        }


        // Build optional filters

        const conditions = [];

        const parameters = [];

        if (status !== "all") {

            conditions.push("o.status = ?");

            parameters.push(status);

        }

        if (tableId !== null) {

            conditions.push("rt.id = ?");

            parameters.push(tableId);

        }

        const whereClause = conditions.length

            ? `WHERE ${conditions.join(" AND ")}`

            : "";


        // Retrieve the latest 100 matching orders

        const [rows] = await executeOrderItemQuery(pool, `

            SELECT

                selected_orders.*,

                oi.id AS order_item_id,

                oi.status AS item_status,

                oi.quantity,

                oi.unit_price,

                oi.customization_json,

                mi.name AS item_name,

                mi.image

            FROM (

                SELECT

                    o.id AS order_id,

                    o.status,

                    o.created_at,

                    ds.id AS session_id,

                    ds.status AS session_status,

                    rt.id AS table_id,

                    rt.table_number,

                    EXISTS (

                        SELECT 1

                        FROM payments p

                        WHERE p.session_id = ds.id

                            AND p.status = 'success'

                    ) AS is_paid

                FROM orders o

                JOIN dining_sessions ds

                    ON ds.id = o.session_id

                JOIN restaurant_tables rt

                    ON rt.id = ds.table_id

                ${whereClause}

                ORDER BY o.id DESC

                LIMIT 100

            ) selected_orders

            JOIN order_items oi

                ON oi.order_id =
                    selected_orders.order_id

            JOIN menu_items mi

                ON mi.id = oi.menu_item_id

            ORDER BY

                selected_orders.order_id DESC,

                oi.id ASC

        `, parameters);


        // Group items by order

        const ordersMap = new Map();

        for (const row of rows) {

            const orderId = Number(row.order_id);

            if (!ordersMap.has(orderId)) {

                ordersMap.set(orderId, {

                    id: orderId,

                    status: row.status,

                    createdAt: row.created_at,

                    sessionId:
                        Number(row.session_id),

                    sessionStatus:
                        row.session_status,

                    tableId:
                        Number(row.table_id),

                    tableNumber:
                        Number(row.table_number),

                    isPaid:
                        Number(row.is_paid) === 1,

                    items: [],

                    total: 0

                });

            }

            const order = ordersMap.get(orderId);

            let customization =
                row.customization_json;

            if (typeof customization === "string") {

                customization =
                    JSON.parse(customization);

            }

            const status = order.status === 'cancelled' ? 'cancelled'
                : row.item_status ?? (order.status === 'served' ? 'completed' : 'pending');
            order.canManageItems = row.item_status != null;
            const subtotal = status === 'cancelled' ? 0 : Number(row.quantity) * Number(row.unit_price);

            order.items.push({

                id: Number(row.order_item_id),

                status,

                name: row.item_name,

                image: row.image,

                quantity: Number(row.quantity),

                unitPrice: Number(row.unit_price),

                customization,

                subtotal

            });

            order.total += subtotal;

        }

        res.json({

            success: true,

            data: Array.from(ordersMap.values())

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to load customer orders."

        });

    }

});

// ========================================
// UPDATE ORDER STATUS
// PATCH /api/staff/orders/:id/status
// ========================================

async function updateOrderItem(connection, session, order, itemId, status, reject) {
    const [items] = await executeOrderItemQuery(connection,
        "SELECT oi.id, oi.status AS item_status FROM order_items oi WHERE oi.order_id = ? FOR UPDATE",
        [order.id]
    );
    const item = items.find(row => Number(row.id) === itemId);
    if (!item) reject(404, "Dish not found in this order.");
    if (item.item_status === null) reject(503, "Dish controls require the order-item database migration.");
    if (item.item_status === status) return;
    if (order.status === "cancelled" || item.item_status === "cancelled") {
        reject(409, "This dish has already been cancelled.");
    }
    if (status === "cancelled") {
        await requireUnpaidActiveOrder(connection, session, reject);
    }

    await connection.execute("UPDATE order_items SET status = ? WHERE id = ?", [status, itemId]);
    item.item_status = status;
    const remaining = items.filter(row => row.item_status !== "cancelled");
    const orderStatus = remaining.length === 0 ? "cancelled"
        : remaining.every(row => row.item_status === "completed") ? "served"
        : order.status;
    if (orderStatus !== order.status) {
        await connection.execute("UPDATE orders SET status = ? WHERE id = ?", [orderStatus, order.id]);
    }
}

async function requireUnpaidActiveOrder(connection, session, reject) {
    if (session.status !== "active") {
        reject(409, "Cannot cancel items from a closed dining session.");
    }
    const [payments] = await connection.execute(
        "SELECT id FROM payments WHERE session_id = ? AND status = 'success' LIMIT 1 FOR UPDATE",
        [session.id]
    );
    if (payments.length) reject(409, "Cannot modify a paid bill.");
}

router.patch(["/orders/:id/status", "/orders/:id/items/:itemId/status"], async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const orderId = Number(req.params.id);

        const newStatus = req.body?.status;
        const isItemUpdate = req.params.itemId !== undefined;
        const itemId = Number(req.params.itemId);

        const allowedTransitions = {

            submitted: ["preparing", "cancelled"],

            preparing: ["served", "cancelled"],

            served: [],

            cancelled: []

        };

        function reject(status, message) {

            const error = new Error(message);

            error.status = status;

            throw error;

        }


        // Validate input

        if (
            !Number.isSafeInteger(orderId) ||
            orderId < 1
        ) {

            reject(400, "Invalid order ID.");

        }

        if (isItemUpdate && (!Number.isSafeInteger(itemId) || itemId < 1)) {
            reject(400, "Invalid dish ID.");
        }
        const statuses = isItemUpdate ? ["completed", "cancelled"] : ["preparing", "served", "cancelled"];
        if (!statuses.includes(newStatus)) {

            reject(400, "Invalid order status.");

        }

        connection = await pool.getConnection();


        // Identify the order's dining session

        const [references] =
            await connection.execute(`

                SELECT session_id

                FROM orders

                WHERE id = ?

            `, [orderId]);

        if (!references.length) {

            reject(404, "Order not found.");

        }

        const sessionId =
            references[0].session_id;


        // Start transaction

        await connection.beginTransaction();

        transactionOpen = true;


        // Lock dining session first
        // Coordinate with customer checkout

        const [sessions] =
            await connection.execute(`

                SELECT id, status

                FROM dining_sessions

                WHERE id = ?

                FOR UPDATE

            `, [sessionId]);

        if (!sessions.length) {

            reject(404, "Dining session not found.");

        }

        const session = sessions[0];


        // Lock the order

        const [orders] =
            await connection.execute(`

                SELECT id, status

                FROM orders

                WHERE id = ?

                    AND session_id = ?

                FOR UPDATE

            `, [orderId, sessionId]);

        if (!orders.length) {

            reject(404, "Order not found.");

        }

        const order = orders[0];


        if (isItemUpdate) {
            await updateOrderItem(connection, session, order, itemId, newStatus, reject);
            await connection.commit();
            transactionOpen = false;
            void notifyStaff("order:updated");
            void notifyCustomer(sessionId, "order:updated");
            return res.json({ success: true, data: { orderId, itemId, status: newStatus } });
        }

        // Repeated status request: no change needed

        if (order.status === newStatus) {

            await connection.commit();

            transactionOpen = false;

            return res.json({

                success: true,

                data: {

                    orderId,

                    status: order.status

                }

            });

        }


        // Validate status transition

        if (
            !allowedTransitions[order.status]
                ?.includes(newStatus)
        ) {

            reject(

                409,

                `Cannot change ${order.status} ` +
                `order to ${newStatus}.`

            );

        }


        if (newStatus === "cancelled") {
            await requireUnpaidActiveOrder(connection, session, reject);
        } else if (newStatus === "served") {
            try {
                await connection.execute(
                    "UPDATE order_items SET status = 'completed' WHERE order_id = ? AND status = 'pending'",
                    [orderId]
                );
            } catch (error) {
                if (!isMissingOrderItemStatus(error, "status")) throw error;
            }
        }

        // Update order status

        await connection.execute(`

            UPDATE orders

            SET status = ?

            WHERE id = ?

        `, [newStatus, orderId]);


        await connection.commit();

        transactionOpen = false;

        void notifyStaff("order:updated");
        void notifyCustomer(
            sessionId,
            "order:updated"
        );

        res.json({

            success: true,

            message: "Order status updated.",

            data: {

                orderId,

                status: newStatus

            }

        });


    } catch (error) {

        if (connection && transactionOpen) {

            await connection.rollback();

        }

        console.error(error);

        res.status(error.status || 500).json({

            success: false,

            message: error.status

                ? error.message

                : "Unable to update order status."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});

// ========================================
// GET ALL CUSTOMER ASSISTANCE REQUESTS
// GET /api/staff/requests
// ========================================

router.get("/requests", async (req, res) => {

    try {

        const [rows] = await pool.execute(`

            SELECT

                sr.id,

                sr.request_type AS requestType,

                sr.note,

                sr.status,

                sr.session_id AS sessionId,

                rt.table_number AS tableNumber,

                ds.status AS sessionStatus,

                sa.full_name AS assignedStaff,

                sr.created_at AS createdAt,

                sr.acknowledged_at AS acknowledgedAt,

                sr.completed_at AS completedAt

            FROM staff_requests sr

            JOIN dining_sessions ds

                ON ds.id = sr.session_id

            JOIN restaurant_tables rt

                ON rt.id = ds.table_id

            LEFT JOIN staff_accounts sa

                ON sa.id = sr.assigned_staff_id

            ORDER BY

                CASE sr.status

                    WHEN 'pending' THEN 1

                    WHEN 'acknowledged' THEN 2

                    WHEN 'completed' THEN 3

                    ELSE 4

                END,

                sr.created_at DESC

            LIMIT 100

        `);

        res.json({

            success: true,

            data: rows

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message:
                "Unable to load staff requests."

        });

    }

});

// ========================================
// UPDATE ASSISTANCE REQUEST STATUS
// PATCH /api/staff/requests/:id/status
// ========================================

router.patch(
    "/requests/:id/status",
    async (req, res) => {

        try {

            const requestId =
                Number(req.params.id);

            const status =
                req.body?.status;

            if (
                !Number.isSafeInteger(requestId) ||
                requestId < 1
            ) {

                return res.status(400).json({

                    success: false,

                    message: "Invalid request ID."

                });

            }

            let result;

            if (status === "acknowledged") {

                [result] = await pool.execute(`

                    UPDATE staff_requests

                    SET

                        status = 'acknowledged',

                        assigned_staff_id = ?,

                        acknowledged_at = NOW()

                    WHERE id = ?

                        AND status = 'pending'

                `, [

                    req.staff.id,

                    requestId

                ]);

            } else if (status === "completed") {

                [result] = await pool.execute(`

                    UPDATE staff_requests

                    SET

                        status = 'completed',

                        completed_at = NOW()

                    WHERE id = ?

                        AND status = 'acknowledged'

                        AND (
                            assigned_staff_id = ?
                            OR ? = 'manager'
                        )

                `, [

                    requestId,

                    req.staff.id,

                    req.staff.role

                ]);

            } else if (status === "cancelled") {

                [result] = await pool.execute(`

                    UPDATE staff_requests

                    SET status = 'cancelled'

                    WHERE id = ?

                        AND (

                            status = 'pending'

                            OR (

                                status = 'acknowledged'

                                AND (
                                    assigned_staff_id = ?
                                    OR ? = 'manager'
                                )

                            )

                        )

                `, [

                    requestId,

                    req.staff.id,

                    req.staff.role

                ]);

            } else {

                return res.status(400).json({

                    success: false,

                    message: "Invalid request status."

                });

            }

            if (result.affectedRows === 0) {

                return res.status(409).json({

                    success: false,

                    message:

                        "This request has changed " +
                        "or is assigned to another staff member."

                });

            }

            // Identify the customer's dining session

            const [requestRows] = await pool.execute(`
                SELECT session_id
                FROM staff_requests
                WHERE id = ?
            `, [requestId]);

            // Notify staff dashboard

            void notifyStaff("staff_request:updated");

            // Notify customer's dining session

            if (requestRows.length > 0) {

                void notifyCustomer(
                    requestRows[0].session_id,
                    "staff_request:updated"
                );
            }

            res.json({

                success: true,

                data: {

                    id: requestId,

                    status

                }

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({

                success: false,

                message:
                    "Unable to update assistance request."

            });

        }

    }
);


// ========================================
// PAYMENT SUMMARY
// GET /api/staff/payments/summary
// ========================================

router.get("/payments/summary", async (req, res) => {

    try {

        // Calculate today's boundaries in Vietnam

        const offset = 7 * 60 * 60 * 1000;

        const dayLength = 24 * 60 * 60 * 1000;

        const startOfDay = Math.floor(
            (Date.now() + offset) / dayLength
        ) * dayLength - offset;

        const startSeconds = startOfDay / 1000;

        const endSeconds =
            (startOfDay + dayLength) / 1000;


        // Successful payments today

        const [payments] = await pool.execute(`

            SELECT

                COUNT(*) AS successful_payments,

                COALESCE(SUM(amount), 0)
                    AS today_revenue

            FROM payments

            WHERE status = 'success'

                AND UNIX_TIMESTAMP(created_at) >= ?

                AND UNIX_TIMESTAMP(created_at) < ?

        `, [

            startSeconds,

            endSeconds

        ]);


        // Outstanding bills

        const [outstanding] = await executeOrderItemQuery(pool, `

            SELECT

                COUNT(DISTINCT ds.id)
                    AS unpaid_tables,

                COALESCE(
                    SUM(oi.quantity * oi.unit_price),
                    0
                ) AS outstanding_amount

            FROM dining_sessions ds

            JOIN orders o

                ON o.session_id = ds.id

            JOIN order_items oi

                ON oi.order_id = o.id

            WHERE ds.status = 'active'

                AND o.status != 'cancelled'
                AND oi.status <> 'cancelled'

        `);


        res.json({

            success: true,

            data: {

                todayRevenue:
                    Number(payments[0].today_revenue),

                successfulPayments:
                    Number(payments[0].successful_payments),

                outstandingAmount:
                    Number(outstanding[0].outstanding_amount),

                unpaidTables:
                    Number(outstanding[0].unpaid_tables)

            }

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to load payment statistics."

        });

    }

});

// ========================================
// PAYMENT TRANSACTION HISTORY
// GET /api/staff/payments
// ========================================

router.get("/payments", async (req, res) => {

    try {

        const method = req.query.method || "all";

        const allowedMethods = [

            "all",

            "mock_qr",

            "mock_card",

            "mock_cash"

        ];

        if (!allowedMethods.includes(method)) {

            return res.status(400).json({

                success: false,

                message: "Invalid payment method."

            });

        }

        const conditions = [];

        const parameters = [];

        if (method !== "all") {

            conditions.push("p.method = ?");

            parameters.push(method);

        }

        const whereClause = conditions.length

            ? `WHERE ${conditions.join(" AND ")}`

            : "";


        const [rows] = await pool.execute(`

            SELECT

                p.id AS paymentId,

                p.session_id AS sessionId,

                rt.table_number AS tableNumber,

                p.amount,

                p.method,

                p.status,

                p.transaction_reference
                    AS transactionReference,

                p.created_at AS createdAt

            FROM payments p

            JOIN dining_sessions ds

                ON ds.id = p.session_id

            JOIN restaurant_tables rt

                ON rt.id = ds.table_id

            ${whereClause}

            ORDER BY p.id DESC

            LIMIT 100

        `, parameters);


        res.json({

            success: true,

            data: rows.map(row => ({

                ...row,

                amount: Number(row.amount),

                simulated: true

            }))

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to load payment transactions."

        });

    }

});

// ========================================
// OUTSTANDING CUSTOMER BILLS
// GET /api/staff/payments/outstanding
// ========================================

router.get("/payments/outstanding", async (req, res) => {

    try {

        const [rows] = await executeOrderItemQuery(pool, `

            SELECT

                rt.id AS tableId,
                rt.table_number AS tableNumber,
                ds.id AS sessionId,
                ds.started_at AS startedAt,

                COUNT(DISTINCT o.id)
                    AS orderCount,
                SUM(oi.quantity)
                    AS itemCount,
                SUM(oi.quantity * oi.unit_price)
                    AS totalAmount

            FROM dining_sessions ds

            JOIN restaurant_tables rt
                ON rt.id = ds.table_id
            JOIN orders o
                ON o.session_id = ds.id
            JOIN order_items oi
                ON oi.order_id = o.id
            WHERE ds.status = 'active'
                AND o.status != 'cancelled'
                AND oi.status <> 'cancelled'

            GROUP BY
                rt.id,
                rt.table_number,
                ds.id,
                ds.started_at
            HAVING totalAmount > 0
            ORDER BY rt.table_number

        `);


        res.json({

            success: true,

            data: rows.map(row => ({

                ...row,
                tableId: Number(row.tableId),
                sessionId: Number(row.sessionId),
                orderCount: Number(row.orderCount),
                itemCount: Number(row.itemCount),
                totalAmount: Number(row.totalAmount)

            }))
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to load outstanding bills."
        });
    }
});

// ========================================
// MANAGER — GET ALL MENU ITEMS
// GET /api/staff/menu
// ========================================

router.get(
    "/menu",
    requireRole("manager"),
    async (req, res) => {

        try {

            const [rows] = await pool.execute(`

                SELECT
                    mi.id,
                    mi.name,
                    mi.chinese_name AS chineseName,
                    mi.description,
                    mi.price,
                    mi.image,
                    mi.portion,
                    mi.available,
                    mi.spicy,
                    mi.vegetarian,
                    mi.signature,
                    c.id AS categoryId,
                    c.name AS categoryName,
                    c.slug AS categorySlug
                FROM menu_items mi
                JOIN categories c
                    ON c.id = mi.category_id
                ORDER BY
                    c.display_order,
                    mi.id

            `);

            res.json({

                success: true,

                data: rows.map(item => ({
                    ...item,
                    id: Number(item.id),
                    price: Number(item.price),
                    available: Boolean(item.available),
                    spicy: Boolean(item.spicy),
                    vegetarian: Boolean(item.vegetarian),
                    signature: Boolean(item.signature)

                }))

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({

                success: false,
                message: "Unable to load menu items."

            });
        }
    }
);

// ========================================
// MANAGER — UPDATE DISH AVAILABILITY
// PATCH /api/staff/menu/:id/availability
// ========================================

router.patch(
    "/menu/:id/availability",
    requireRole("manager"),
    async (req, res) => {

        try {

            const itemId = Number(req.params.id);

            const available = req.body?.available;

            if (
                !Number.isSafeInteger(itemId) ||
                itemId < 1
            ) {

                return res.status(400).json({
                    success: false,
                    message: "Invalid menu item ID."
                });

            }

            if (typeof available !== "boolean") {

                return res.status(400).json({
                    success: false,
                    message: "Availability must be a boolean."
                });

            }
            // Check whether the menu item exists

            const [items] = await pool.execute(`

                SELECT id, name
                FROM menu_items
                WHERE id = ?

            `, [itemId]);

            if (!items.length) {

                return res.status(404).json({
                    success: false,
                    message: "Menu item not found."
                });

            }


            // Update availability

            await pool.execute(`

                UPDATE menu_items
                SET available = ?
                WHERE id = ?

            `, [

                available ? 1 : 0,

                itemId

            ]);

            // Notify connected staff

            void notifyStaff("menu:updated");
            void notifyCustomersOfMenuUpdate();

            res.json({

                success: true,
                message: available

                    ? "Dish is now available."
                    : "Dish has been marked as sold out.",

                data: {

                    id: itemId,
                    name: items[0].name,
                    available

                }

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                success: false,
                message: "Unable to update dish availability."
            });
        }
    }
);

// ========================================
// MANAGER — RESTAURANT ANALYTICS
// GET /api/staff/analytics?days=7
// ========================================

router.get(
    "/analytics",
    requireRole("manager"),
    async (req, res) => {

        let connection;

        let transactionOpen = false;

        try {

            const days = Number(req.query.days ?? 7);

            if (![7, 14, 30].includes(days)) {

                return res.status(400).json({
                    success: false,
                    message: "Invalid analytics date range."
                });

            }

            // Vietnam calendar-day boundaries

            const offset = 7 * 60 * 60;
            const daySeconds = 86400;

            const todayIndex = Math.floor(
                (Date.now() / 1000 + offset) / daySeconds
            );

            const firstIndex = todayIndex - days + 1;

            const start = firstIndex * daySeconds - offset;

            const end =
                (todayIndex + 1) * daySeconds - offset;

            const parameters = [start, end];

            connection = await pool.getConnection();

            await connection.query(
                "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"
            );

            await connection.beginTransaction();

            transactionOpen = true;


            // Reusable paid-session query

            const paidSessionsSQL = `
                SELECT
                    session_id,
                    SUM(amount) AS revenue,
                    COUNT(*) AS payment_count,
                    MIN(UNIX_TIMESTAMP(created_at))
                        AS paid_at

                FROM payments

                WHERE status = 'success'

                    AND UNIX_TIMESTAMP(created_at) >= ?

                    AND UNIX_TIMESTAMP(created_at) < ?

                GROUP BY session_id
            `;


            // ====================================
            // 1. REVENUE SUMMARY
            // ====================================

            const [summary] = await connection.execute(`

                SELECT

                    COALESCE(SUM(revenue), 0)
                        AS totalRevenue,

                    COALESCE(SUM(payment_count), 0)
                        AS successfulPayments,

                    COUNT(*) AS completedSessions

                FROM (${paidSessionsSQL}) paid

            `, parameters);


            // ====================================
            // 2. PAID ORDER COUNT
            // ====================================

            const [orderSummary] =
                await connection.execute(`

                    SELECT COUNT(*) AS totalOrders

                    FROM orders o

                    JOIN (${paidSessionsSQL}) paid

                        ON paid.session_id = o.session_id

                    WHERE o.status != 'cancelled'

                `, parameters);


            // ====================================
            // 3. DAILY REVENUE
            // ====================================

            const [dailyRevenue] =
                await connection.execute(`

                    SELECT

                        FLOOR(
                            (UNIX_TIMESTAMP(created_at)
                                + 25200) / 86400
                        ) AS dayIndex,

                        SUM(amount) AS revenue,

                        COUNT(*) AS payments

                    FROM payments

                    WHERE status = 'success'

                        AND UNIX_TIMESTAMP(created_at) >= ?

                        AND UNIX_TIMESTAMP(created_at) < ?

                    GROUP BY dayIndex

                    ORDER BY dayIndex

                `, parameters);


            // ====================================
            // 4. DAILY ORDER VOLUME
            // ====================================

            const [dailyOrders] =
                await connection.execute(`

                    SELECT

                        FLOOR(
                            (paid.paid_at + 25200) / 86400
                        ) AS dayIndex,

                        COUNT(*) AS orderCount

                    FROM orders o

                    JOIN (${paidSessionsSQL}) paid

                        ON paid.session_id = o.session_id

                    WHERE o.status != 'cancelled'

                    GROUP BY dayIndex

                    ORDER BY dayIndex

                `, parameters);


            // ====================================
            // 5. BEST-SELLING DISHES
            // ====================================

            const [bestSelling] =
                await executeOrderItemQuery(connection, `

                    SELECT

                        mi.id,

                        mi.name,

                        mi.image,

                        SUM(oi.quantity) AS quantitySold,

                        SUM(oi.quantity * oi.unit_price)
                            AS salesRevenue

                    FROM order_items oi

                    JOIN orders o

                        ON o.id = oi.order_id

                    JOIN menu_items mi

                        ON mi.id = oi.menu_item_id

                    JOIN (${paidSessionsSQL}) paid

                        ON paid.session_id = o.session_id

                    WHERE o.status != 'cancelled'
                        AND oi.status <> 'cancelled'

                    GROUP BY mi.id, mi.name, mi.image

                    ORDER BY quantitySold DESC, mi.id

                    LIMIT 10

                `, parameters);


            // ====================================
            // 6. PAYMENT METHOD DISTRIBUTION
            // ====================================

            const [paymentMethods] =
                await connection.execute(`

                    SELECT

                        method,

                        COUNT(*) AS paymentCount,

                        SUM(amount) AS revenue

                    FROM payments

                    WHERE status = 'success'

                        AND UNIX_TIMESTAMP(created_at) >= ?

                        AND UNIX_TIMESTAMP(created_at) < ?

                    GROUP BY method

                `, parameters);


            // ====================================
            // 7. TABLE PERFORMANCE
            // ====================================

            const [tablePerformance] =
                await connection.execute(`

                    SELECT

                        rt.id AS tableId,

                        rt.table_number AS tableNumber,

                        COUNT(paid.session_id)
                            AS completedSessions,

                        COALESCE(SUM(paid.revenue), 0)
                            AS revenue

                    FROM restaurant_tables rt

                    LEFT JOIN dining_sessions ds

                        ON ds.table_id = rt.id

                    LEFT JOIN (${paidSessionsSQL}) paid

                        ON paid.session_id = ds.id

                    GROUP BY rt.id, rt.table_number

                    ORDER BY revenue DESC, rt.table_number

                `, parameters);


            // ====================================
            // FILL MISSING DATES WITH ZERO
            // ====================================

            const revenueMap = new Map(
                dailyRevenue.map(row => [
                    Number(row.dayIndex),
                    row
                ])
            );

            const orderMap = new Map(
                dailyOrders.map(row => [
                    Number(row.dayIndex),
                    Number(row.orderCount)
                ])
            );

            const daily = [];

            for (
                let index = firstIndex;
                index <= todayIndex;
                index++
            ) {

                const revenue = revenueMap.get(index);

                const date = new Date(
                    index * daySeconds * 1000
                ).toISOString().slice(0, 10);

                daily.push({

                    date,

                    revenue:
                        Number(revenue?.revenue || 0),

                    payments:
                        Number(revenue?.payments || 0),

                    orders:
                        orderMap.get(index) || 0

                });

            }


            // ====================================
            // FORMAT FINAL RESPONSE
            // ====================================

            const totalRevenue =
                Number(summary[0].totalRevenue);

            const successfulPayments =
                Number(summary[0].successfulPayments);

            const completedSessions =
                Number(summary[0].completedSessions);

            await connection.commit();

            transactionOpen = false;

            res.json({

                success: true,

                data: {

                    days,

                    startDate: daily[0].date,

                    endDate: daily[daily.length - 1].date,

                    simulated: true,

                    summary: {

                        totalRevenue,

                        successfulPayments,

                        completedSessions,

                        totalOrders:
                            Number(orderSummary[0].totalOrders),

                        averageBill:
                            successfulPayments > 0
                                ? Math.round(
                                    totalRevenue /
                                    successfulPayments
                                )
                                : 0

                    },

                    daily,

                    bestSelling: bestSelling.map(item => ({

                        ...item,

                        quantitySold:
                            Number(item.quantitySold),

                        salesRevenue:
                            Number(item.salesRevenue)

                    })),

                    paymentMethods: paymentMethods.map(item => ({

                        ...item,

                        paymentCount:
                            Number(item.paymentCount),

                        revenue:
                            Number(item.revenue)

                    })),

                    tablePerformance: tablePerformance.map(table => ({

                        ...table,

                        completedSessions:
                            Number(table.completedSessions),

                        revenue:
                            Number(table.revenue)

                    }))

                }

            });

        } catch (error) {

            if (connection && transactionOpen) {

                await connection.rollback();
            }

            console.error(error);

            res.status(500).json({

                success: false,

                message: "Unable to load restaurant analytics."

            });

        } finally {

            if (connection) {

                connection.release();
            }
        }
    }
);

module.exports = router;
