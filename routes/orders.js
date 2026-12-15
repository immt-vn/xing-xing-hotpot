const { BILLABLE_ORDER_ITEM, ORDER_ITEM_STATUS, ORDER_ITEM_CUSTOMIZATION, resolveOrderItemStatus } = require("../utils/order-item-status");
const {
    notifyStaff
} = require("../utils/realtime");
const drinkOptions = require("../utils/drink-options");
const express = require("express");
const pool = require("../db");
const {
    updateSessionActivity
} = require("../utils/session-manager");

const router = express.Router();
const crypto = require("crypto");

// ============================================
// 1. HELPER: API ERROR
// ============================================

function apiError(status, message) {

    const error = new Error(message);

    error.status = status;

    return error;

}


// ============================================
// 2. HELPER: FIND ACTIVE SESSION
// ============================================

async function getActiveSession(
    connection,
    token,
    lock = false
) {

    if (
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/.test(token)
    ) {
        return null;
    }

    const [rows] = await connection.execute(`
        SELECT id, table_id, status
        FROM dining_sessions
        WHERE token = ?
            AND status = 'active'
            AND expires_at > NOW()
        ${lock ? "FOR UPDATE" : ""}
    `, [token]);

    return rows[0] || null;

}


// ============================================
// 3. HELPER: VALIDATE ORDER ITEMS
// ============================================

async function validateItems(connection, items) {

    if (
        !Array.isArray(items) ||
        items.length === 0 ||
        items.length > 100
    ) {

        throw apiError(
            400,
            "Invalid order selection."
        );

    }

    const validatedItems = [];

    let total = 0;

    for (const item of items) {

        if (
            !item ||
            !Number.isInteger(item.id) ||
            item.id < 1 ||
            !Number.isInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 99
        ) {

            throw apiError(
                400,
                "Invalid dish or quantity."
            );

        }


        // Retrieve actual dish information

        const [rows] = await connection.execute(`
            SELECT
                id,
                name,
                price,
                requires_soup_selection
            FROM menu_items
            WHERE id = ?
                AND available = TRUE
        `, [item.id]);

        if (rows.length === 0) {

            throw apiError(
                400,
                `Menu item ${item.id} is unavailable.`
            );

        }

        const food = rows[0];

        let customization = null;
        const drinks = drinkOptions(food);

        if (drinks) {
            if (!drinks.includes(item.drink)) {
                throw apiError(400, "Please select a valid soft drink.");
            }
            customization = { drink: item.drink };
        } else if (item.drink !== undefined) {
            throw apiError(400, "This item does not support drink selection.");
        }


        // Validate Duo Pot customization

        if (food.requires_soup_selection) {

            if (
                !Array.isArray(item.soups) ||
                item.soups.length !== 2 ||
                item.soups[0] === item.soups[1] ||
                !item.soups.every(id =>
                    Number.isInteger(id) && id > 0
                )
            ) {

                throw apiError(
                    400,
                    "Please select two different soup bases."
                );

            }

            const [soups] =
                await connection.execute(`
                    SELECT m.id, m.name
                    FROM menu_items m
                    JOIN categories c
                        ON m.category_id = c.id
                    WHERE m.id IN (?, ?)
                        AND c.slug = 'broths'
                        AND m.available = TRUE
                        AND m.requires_soup_selection = FALSE
                `, item.soups);

            if (soups.length !== 2) {

                throw apiError(
                    400,
                    "Invalid or unavailable soup selection."
                );

            }

            customization = {
                soups: item.soups
            };

        } else if (item.soups !== undefined) {

            throw apiError(
                400,
                "This dish does not support soup selection."
            );

        }


        // Calculate price using MySQL data

        const unitPrice = Number(food.price);

        const subtotal =
            unitPrice * item.quantity;

        total += subtotal;

        validatedItems.push({

            id: food.id,

            name: food.name,

            quantity: item.quantity,

            unitPrice,

            subtotal,

            customization

        });

    }

    return {
        items: validatedItems,
        total
    };

}


// ========================================
// ORDER IDEMPOTENCY HELPERS
// ========================================

function isValidIdempotencyKey(key) {

    return (
        typeof key === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
            .test(key)
    );

}


function createRequestHash(items) {

    return crypto
        .createHash("sha256")
        .update(JSON.stringify(items))
        .digest("hex");

}


async function findExistingOrder(
    connection,
    sessionId,
    idempotencyKey
) {

    const [rows] = await connection.execute(`
        SELECT
            id,
            session_id,
            status,
            request_hash,
            created_at

        FROM orders

        WHERE session_id = ?
            AND idempotency_key = ?

        LIMIT 1

    `, [

        sessionId,

        idempotencyKey

    ]);

    return rows[0] || null;

}

// ============================================
// 4. SUBMIT NEW ORDER
// POST /api/orders
// ============================================


// ========================================
// SUBMIT ORDER WITH IDEMPOTENCY PROTECTION
// POST /api/orders
// ========================================

router.post("/", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        // 1. Retrieve request information

        const items = req.body?.items;

        const expectedSessionId =
            req.body?.expectedSessionId;

        const idempotencyKey =
            req.body?.idempotencyKey;


        // 2. Validate idempotency key

        if (!isValidIdempotencyKey(idempotencyKey)) {

            throw apiError(
                400,
                "Invalid order request identifier."
            );

        }


        // 3. Validate request format

        if (
            !Array.isArray(items) ||
            items.length === 0 ||
            items.length > 100
        ) {

            throw apiError(
                400,
                "Invalid order items."
            );

        }

        if (
            !Number.isSafeInteger(expectedSessionId) ||
            expectedSessionId < 1
        ) {

            throw apiError(
                400,
                "Invalid dining session ID."
            );

        }

        const requestHash =
            createRequestHash(items);


        // 4. Start transaction

        connection = await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;


        // 5. Find and lock authenticated session

        const session = await getActiveSession(

            connection,

            req.cookies.xing_session,

            true

        );

        if (!session) {

            throw apiError(
                401,
                "No active dining session."
            );

        }

        if (Number(session.id) !== expectedSessionId) {

            throw apiError(
                409,
                "Your dining session has changed."
            );

        }


        // 6. Check for an existing order

        const existingOrder =
            await findExistingOrder(

                connection,

                session.id,

                idempotencyKey

            );

        if (existingOrder) {

            // Prevent reusing the same key
            // with different order contents

            if (
                existingOrder.request_hash
                !== requestHash
            ) {

                throw apiError(
                    409,
                    "This order request has already " +
                    "been used with different items."
                );

            }


            // Retrieve original order total

            const [totals] =
                await connection.execute(`
                    SELECT COALESCE(
                        SUM(quantity * unit_price),
                        0
                    ) AS total

                    FROM order_items oi

                    WHERE order_id = ?
                        AND ${BILLABLE_ORDER_ITEM}

                `, [existingOrder.id]);


            await connection.commit();

            transactionOpen = false;

            // Return original order
            // instead of inserting another one

            return res.status(200).json({

                success: true,

                message:
                    "This order has already been submitted.",

                data: {

                    orderId: existingOrder.id,

                    sessionId: existingOrder.session_id,

                    status: existingOrder.status,

                    total: Number(totals[0].total),

                    duplicate: true

                }

            });

        }

        // 7. Prevent new orders after expiration

        if (Number(session.is_expired) === 1) {

            throw apiError(
                403,
                "Your dining session has expired. " +
                "Please complete your payment " +
                "or contact our staff."
            );

        }

        // 8. Validate menu items and prices

        const validated = await validateItems(

            connection,

            items

        );

        // 9. Create new order

        const [orderResult] =
            await connection.execute(`
                INSERT INTO orders (

                    session_id,

                    status,

                    idempotency_key,

                    request_hash

                )

                VALUES (?, 'submitted', ?, ?)

            `, [

                session.id,

                idempotencyKey,

                requestHash

            ]);

        const orderId = orderResult.insertId;


        // 10. Save order items

        for (const item of validated.items) {

            await connection.execute(`
                INSERT INTO order_items (

                    order_id,

                    menu_item_id,

                    quantity,

                    unit_price,

                    customization_json

                )

                VALUES (?, ?, ?, ?, ?)

            `, [

                orderId,

                item.id,

                item.quantity,

                item.unitPrice,

                item.customization
                    ? JSON.stringify(item.customization)
                    : null

            ]);

        }

        // 11. Update session activity

        await updateSessionActivity(

            connection,

            session.id

        );

        // 12. Commit transaction

        await connection.commit();
        transactionOpen = false;
        void notifyStaff("order:new");

        // 13. Return successful order

        res.status(201).json({

            success: true,

            message: "Order submitted successfully.",

            data: {

                orderId,
                sessionId: session.id,
                status: "submitted",
                items: validated.items,
                total: validated.total,
                duplicate: false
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
                : "Unable to submit order."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// ============================================
// 5. HELPER: FORMAT ORDER HISTORY
// ============================================

function formatOrderHistory(rows) {
    const orders = new Map();
    for (const row of rows) {
        if (!orders.has(row.order_id)) {
            orders.set(row.order_id, {
                id: row.order_id,
                status: row.status,
                createdAt: row.created_at,
                items: [],
                total: 0
            });
        }

        const order = orders.get(row.order_id);

        let customization =
            row.customization_json;

        if (typeof customization === "string") {
            customization = JSON.parse(
                customization
            );

        }

        const status = resolveOrderItemStatus(row.status, row.item_status);
        const subtotal = status === 'cancelled' ? 0 : Number(row.unit_price) * row.quantity;

        order.items.push({

            id: row.menu_item_id,
            status,
            name: row.name,
            image: row.image,
            quantity: row.quantity,
            unitPrice: Number(row.unit_price),
            subtotal,
            customization

        });

        order.total += subtotal;
    }
    return Array.from(orders.values());

}

// ============================================
// 6. GET ALL ORDERS
// GET /api/orders
// ============================================

router.get("/", async (req, res) => {

    try {

        const session = await getActiveSession(
            pool,
            req.cookies.xing_session
        );

        if (!session) {

            throw apiError(
                401,
                "No active dining session."
            );

        }

        const [rows] = await pool.execute(`
            SELECT
                o.id AS order_id,
                o.status,
                o.created_at,
                oi.menu_item_id,
                oi.quantity,
                ${ORDER_ITEM_STATUS} AS item_status,
                oi.unit_price,
                ${ORDER_ITEM_CUSTOMIZATION} AS customization_json,
                m.name,
                m.image
            FROM orders o
            JOIN order_items oi
                ON o.id = oi.order_id
            JOIN menu_items m
                ON oi.menu_item_id = m.id
            WHERE o.session_id = ?
            ORDER BY o.id DESC, oi.id ASC
        `, [session.id]);

        const orders = formatOrderHistory(rows);

        const total = orders
            .filter(order =>
                order.status !== "cancelled"
            )
            .reduce(
                (sum, order) => sum + order.total,
                0
            );

        res.json({

            success: true,

            data: {

                orders,
                totalOrders: orders.length,
                total

            }

        });

    } catch (error) {

        console.error(error);

        res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Unable to load order history."
        });
    }
});

// ============================================
// 7. GET SPECIFIC ORDER
// GET /api/orders/:id
// ============================================

router.get("/:id", async (req, res) => {

    try {

        const orderId = Number(req.params.id);

        if (
            !Number.isInteger(orderId) ||
            orderId < 1
        ) {

            throw apiError(
                400,
                "Invalid order ID."
            );

        }

        const session = await getActiveSession(
            pool,
            req.cookies.xing_session
        );

        if (!session) {

            throw apiError(
                401,
                "No active dining session."
            );

        }

        const [rows] = await pool.execute(`
            SELECT
                o.id AS order_id,
                o.status,
                o.created_at,
                oi.menu_item_id,
                oi.quantity,
                ${ORDER_ITEM_STATUS} AS item_status,
                oi.unit_price,
                ${ORDER_ITEM_CUSTOMIZATION} AS customization_json,
                m.name,
                m.image
            FROM orders o
            JOIN order_items oi
                ON o.id = oi.order_id
            JOIN menu_items m
                ON oi.menu_item_id = m.id
            WHERE o.id = ?
                AND o.session_id = ?
            ORDER BY oi.id
        `, [

            orderId,
            session.id

        ]);

        if (rows.length === 0) {

            throw apiError(
                404,
                "Order not found."
            );

        }

        const orders = formatOrderHistory(rows);

        res.json({

            success: true,
            data: orders[0]

        });

    } catch (error) {

        console.error(error);

        res.status(error.status || 500).json({

            success: false,
            message: error.status
                ? error.message
                : "Unable to load order."

        });

    }

});

module.exports = router;
