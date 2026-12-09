const { executeOrderItemQuery } = require("../utils/order-item-schema");

const express = require("express");
const crypto = require("crypto");
const pool = require("../db");
const router = express.Router();
const {
    notifyStaff,
    disconnectCustomer
} = require("../utils/realtime");

// ============================================
// 1. ALLOWED PAYMENT METHODS
// ============================================

const PAYMENT_METHODS = [
    "mock_qr",
    "mock_card",
    "mock_cash"
];


// ============================================
// 2. HELPER: API ERROR
// ============================================

function apiError(status, message) {

    const error = new Error(message);

    error.status = status;

    return error;

}


// ============================================
// 3. HELPER: FIND DINING SESSION
// ============================================

async function findSession(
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
        SELECT
            ds.id,
            ds.table_id,
            ds.status,
            ds.started_at,
            ds.closed_at,
            ds.expires_at,
            (ds.status = 'active'
                AND ds.expires_at > NOW()) AS is_active,
            rt.table_number
        FROM dining_sessions ds
        JOIN restaurant_tables rt
            ON ds.table_id = rt.id
        WHERE ds.token = ?
        ${lock ? "FOR UPDATE" : ""}
    `, [token]);

    return rows[0] || null;

}


// ============================================
// 4. HELPER: CALCULATE BILL
// ============================================

async function calculateBill(
    connection,
    sessionId
) {

    const [rows] = await executeOrderItemQuery(connection, `
        SELECT
            COUNT(DISTINCT o.id)
                AS total_orders,

            COALESCE(
                SUM(oi.quantity),
                0
            ) AS total_items,

            COALESCE(
                SUM(
                    oi.quantity * oi.unit_price
                ),
                0
            ) AS total_amount

        FROM orders o

        JOIN order_items oi
            ON o.id = oi.order_id

        WHERE o.session_id = ?
            AND o.status <> 'cancelled'
            AND oi.status <> 'cancelled'

    `, [sessionId]);

    const bill = rows[0];

    return {

        totalOrders:
            Number(bill.total_orders),

        totalItems:
            Number(bill.total_items),

        totalAmount:
            Number(bill.total_amount)

    };

}


// ============================================
// 5. HELPER: FIND SUCCESSFUL PAYMENT
// ============================================

async function findPayment(
    connection,
    sessionId
) {

    const [rows] = await connection.execute(`
        SELECT
            p.id,
            p.session_id,
            p.amount,
            p.method,
            p.status,
            p.transaction_reference,
            p.created_at,
            rt.table_number

        FROM payments p

        JOIN dining_sessions ds
            ON p.session_id = ds.id

        JOIN restaurant_tables rt
            ON ds.table_id = rt.id

        WHERE p.session_id = ?
            AND p.status = 'success'

        ORDER BY p.id DESC

        LIMIT 1

    `, [sessionId]);

    return rows[0] || null;

}


// ============================================
// 6. HELPER: FORMAT RECEIPT
// ============================================

function formatReceipt(payment) {

    return {

        paymentId: payment.id,

        sessionId: payment.session_id,

        tableNumber: payment.table_number,

        amount: Number(payment.amount),

        method: payment.method,

        status: payment.status,

        transactionReference:
            payment.transaction_reference,

        paidAt: payment.created_at,

        simulated: true

    };

}


// ============================================
// 7. GET CURRENT BILL
// GET /api/payments/bill
// ============================================

router.get("/bill", async (req, res) => {

    let connection;

    try {

        connection = await pool.getConnection();

        await connection.beginTransaction();

        const session = await findSession(
            connection,
            req.cookies.xing_session,
            true
        );

        if (
            !session ||
            Number(session.is_active) !== 1
        ) {

            throw apiError(
                401,
                "No active dining session."
            );

        }

        const bill = await calculateBill(
            connection,
            session.id
        );

        await connection.commit();

        res.json({

            success: true,

            data: {

                sessionId: session.id,

                tableNumber: session.table_number,

                ...bill,

                currency: "VND",

                paymentMethods: PAYMENT_METHODS

            }

        });

    } catch (error) {

        if (connection) {

            await connection.rollback();

        }

        console.error(error);

        res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Unable to calculate your bill."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});


// ============================================
// 8. PROCESS SIMULATED PAYMENT
// POST /api/payments/checkout
// ============================================

router.post("/checkout", async (req, res) => {

    let connection;

    try {

        const method = req.body?.method;

        const expectedSessionId =
            req.body?.expectedSessionId;

        const expectedAmount =
            req.body?.expectedAmount;

        if (
            !Number.isSafeInteger(expectedSessionId) ||
            expectedSessionId < 1
        ) {

            throw apiError(
                400,
                "Invalid dining session ID."
            );
        }
        // Validate payment method

        if (!PAYMENT_METHODS.includes(method)) {

            throw apiError(
                400,
                "Invalid payment method."
            );

        }

        // Validate the amount shown to the customer

        if (
            !Number.isSafeInteger(expectedAmount) ||
            expectedAmount <= 0
        ) {

            throw apiError(
                400,
                "Invalid expected bill amount."
            );

        }


        // Start database transaction

        connection = await pool.getConnection();

        await connection.beginTransaction();


        // Lock the dining session

        const session = await findSession(
            connection,
            req.cookies.xing_session,
            true
        );

        if (!session) {

            throw apiError(
                401,
                "Dining session not found."
            );

        }

        if (
            Number(session.id) !== expectedSessionId
        ) {

            throw apiError(
                409,
                "Your dining session has changed. " +
                "Please reload your bill."
            );

        }
        // Prevent duplicate successful payments

        const existingPayment =
            await findPayment(
                connection,
                session.id
            );

        if (existingPayment) {

            await connection.commit();

            return res.json({

                success: true,

                message:
                    "This session has already been paid.",

                data: formatReceipt(
                    existingPayment
                )

            });

        }


        // Require active dining session

        if (
            session.status !== "active" ||
            Number(session.is_active) !== 1
        ) {

            throw apiError(
                409,
                "This dining session is closed."
            );

        }


        // Recalculate actual bill from MySQL

        const bill = await calculateBill(
            connection,
            session.id
        );

        if (
            bill.totalOrders === 0 ||
            bill.totalAmount <= 0
        ) {

            throw apiError(
                400,
                "There are no orders to pay for."
            );

        }


        // Reject payment if the bill has changed

        if (
            expectedAmount !== bill.totalAmount
        ) {

            throw apiError(
                409,
                "Your bill has changed. " +
                "Please refresh it before paying."
            );

        }


        // Protect the database amount field

        if (
            !Number.isSafeInteger(bill.totalAmount) ||
            bill.totalAmount > 4294967295
        ) {

            throw apiError(
                400,
                "The bill amount exceeds the allowed limit."
            );

        }


        // Generate unique transaction reference

        const transactionReference =
            "XING-" +
            crypto.randomBytes(12)
                .toString("hex")
                .toUpperCase();


        // Simulate successful payment

        await connection.execute(`
            INSERT INTO payments (
                session_id,
                amount,
                method,
                status,
                transaction_reference
            )
            VALUES (?, ?, ?, 'success', ?)
        `, [

            session.id,

            bill.totalAmount,

            method,

            transactionReference

        ]);


        // Complete dining session

        const [updated] =
            await connection.execute(`
                UPDATE dining_sessions

                SET
                    status = 'completed',
                    closed_at = CURRENT_TIMESTAMP

                WHERE id = ?
                    AND status = 'active'

            `, [session.id]);

        if (updated.affectedRows !== 1) {

            throw apiError(
                409,
                "Unable to close dining session."
            );

        }

        // Cancel unfinished assistance requests
        await connection.execute(`
            UPDATE staff_requests
            SET status = 'cancelled'
            WHERE session_id = ?
                AND status IN (
                    'pending',
                    'acknowledged'
                )
        `, [session.id]);

        // Retrieve completed payment

        const payment = await findPayment(
            connection,
            session.id
        );

        if (!payment) {

            throw new Error(
                "Payment record not found."
            );

        }

        // Save all changes together

        await connection.commit();

        // Realtime payment completion
        void notifyStaff("payment:completed");
        disconnectCustomer(session.id);

        // Return receipt
        res.status(201).json({

            success: true,

            message:
                "Simulated payment successful.",

            data: formatReceipt(payment)

        });

    } catch (error) {

        if (connection) {

            await connection.rollback();

        }

        console.error(error);

        res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Unable to complete payment."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});


// ============================================
// 9. RETRIEVE PAYMENT RECEIPT
// GET /api/payments/receipt
// ============================================

router.get("/receipt", async (req, res) => {

    try {

        const session = await findSession(
            pool,
            req.cookies.xing_session
        );

        if (!session) {

            throw apiError(
                401,
                "Dining session not found."
            );

        }

        const payment = await findPayment(
            pool,
            session.id
        );

        if (!payment) {

            throw apiError(
                404,
                "No successful payment found."
            );

        }

        res.json({

            success: true,

            data: formatReceipt(payment)

        });

    } catch (error) {

        console.error(error);

        res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Unable to retrieve receipt."

        });

    }

});


module.exports = router;
