const {
    notifyStaff,
    notifyCustomer
} = require("../utils/realtime");
const express = require("express");

const pool = require("../db");

const {
    requireSameOrigin
} = require("../middleware/require-staff");

const router = express.Router();

router.use(requireSameOrigin);

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

const REQUEST_TYPES = [

    "general",

    "broth",

    "water",

    "utensils",

    "cleaning",

    "other"

];


// ========================================
// HELPER: API ERROR
// ========================================

function apiError(status, message) {

    const error = new Error(message);

    error.status = status;

    return error;

}


// ========================================
// HELPER: FIND CUSTOMER SESSION
// ========================================

async function getCustomerSession(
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

            id,

            table_id,

            status

        FROM dining_sessions

        WHERE token = ?

            AND status = 'active'

        ${lock ? "FOR UPDATE" : ""}

    `, [token]);

    return rows[0] || null;

}


// ========================================
// 1. CREATE ASSISTANCE REQUEST
// POST /api/requests
// ========================================

router.post("/", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const requestType =
            req.body?.requestType;

        const expectedSessionId =
            req.body?.expectedSessionId;

        const rawNote =
            req.body?.note ?? "";

        if (
            !Number.isSafeInteger(expectedSessionId) ||
            expectedSessionId < 1
        ) {

            throw apiError(
                400,
                "Invalid dining session."
            );

        }

        if (!REQUEST_TYPES.includes(requestType)) {

            throw apiError(
                400,
                "Invalid assistance request type."
            );

        }

        if (
            typeof rawNote !== "string" ||
            rawNote.length > 200
        ) {

            throw apiError(
                400,
                "Notes cannot exceed 200 characters."
            );

        }

        const note = rawNote.trim() || null;

        connection = await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;


        // Verify and lock dining session

        const session =
            await getCustomerSession(

                connection,

                req.cookies.xing_session,

                true

            );

        if (!session) {

            throw apiError(
                401,
                "An active dining session is required."
            );

        }

        if (Number(session.id) !== expectedSessionId) {

            throw apiError(
                409,
                "Your dining session has changed."
            );

        }


        // Prevent multiple unresolved requests

        const [existing] =
            await connection.execute(`

                SELECT id, status

                FROM staff_requests

                WHERE session_id = ?

                    AND status IN (
                        'pending',
                        'acknowledged'
                    )

                LIMIT 1

        `, [session.id]);

        if (existing.length > 0) {

            throw apiError(

                409,

                "You already have an active " +
                "assistance request."

            );

        }


        // Prevent request spam

        const [recent] =
            await connection.execute(`

                SELECT id

                FROM staff_requests

                WHERE session_id = ?

                    AND created_at >=
                        DATE_SUB(
                            NOW(),
                            INTERVAL 30 SECOND
                        )

                LIMIT 1

        `, [session.id]);

        if (recent.length > 0) {

            throw apiError(

                429,

                "Please wait 30 seconds " +
                "between assistance requests."

            );

        }


        // Create new request

        const [result] =
            await connection.execute(`

                INSERT INTO staff_requests (

                    session_id,

                    request_type,

                    note,

                    status

                )

                VALUES (?, ?, ?, 'pending')

        `, [

            session.id,
            requestType,
            note

        ]);

        await connection.commit();
        transactionOpen = false;
        void notifyStaff("staff_request:new");
        void notifyCustomer(
            session.id,
            "staff_request:updated"
        );

        res.status(201).json({
            success: true,
            message: "Assistance request submitted.",
            data: {

                id: result.insertId,
                sessionId: Number(session.id),
                requestType,
                note,
                status: "pending"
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

                : "Unable to request assistance."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});

// ========================================
// 2. GET CUSTOMER'S OWN REQUESTS
// GET /api/requests
// ========================================

router.get("/", async (req, res) => {

    try {

        const session =
            await getCustomerSession(
                pool,
                req.cookies.xing_session
            );

        if (!session) {

            throw apiError(
                401,
                "An active dining session is required."
            );

        }

        const [rows] = await pool.execute(`

            SELECT
                id,
                request_type AS requestType,
                note,
                status,
                created_at AS createdAt,
                acknowledged_at AS acknowledgedAt,
                completed_at AS completedAt
            FROM staff_requests
            WHERE session_id = ?
            ORDER BY id DESC
            LIMIT 20

        `, [session.id]);

        res.json({

            success: true,

            data: {

                sessionId: Number(session.id),
                requests: rows

            }

        });

    } catch (error) {

        console.error(error);

        res.status(error.status || 500).json({

            success: false,

            message: error.status

                ? error.message

                : "Unable to load assistance requests."

        });

    }

});

// ========================================
// 3. CANCEL PENDING CUSTOMER REQUEST
// PATCH /api/requests/:id/cancel
// ========================================

router.patch("/:id/cancel", async (req, res) => {

    let connection;
    let transactionOpen = false;

    try {

        const requestId = Number(req.params.id);
        const expectedSessionId =
            req.body?.expectedSessionId;

        if (
            !Number.isSafeInteger(requestId) ||
            requestId < 1
        ) {
            throw apiError(
                400,
                "Invalid request ID."
            );

        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        transactionOpen = true;

        const session =
            await getCustomerSession(
                connection,
                req.cookies.xing_session,
                true

            );

        if (!session) {

            throw apiError(
                401,
                "An active dining session is required."
            );

        }

        if (Number(session.id) !== expectedSessionId) {

            throw apiError(
                409,
                "Your dining session has changed."
            );

        }

        const [result] =
            await connection.execute(`

                UPDATE staff_requests
                SET status = 'cancelled'
                WHERE id = ?
                    AND session_id = ?
                    AND status = 'pending'
        `, [
            requestId,
            session.id
        ]);

        if (result.affectedRows === 0) {
            throw apiError(
                409,
                "This request is no longer " +
                "available for cancellation."
            );

        }

        await connection.commit();
        transactionOpen = false;

        void notifyStaff("staff_request:updated");

        void notifyCustomer(
            session.id,
            "staff_request:updated"
        );

        res.json({

            success: true,

            data: {

                id: requestId,

                status: "cancelled"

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

                : "Unable to cancel assistance request."

        });

    } finally {

        if (connection) {

            connection.release();
        }
    }
});

module.exports = router;
