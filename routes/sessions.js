const {
    notifyStaff
} = require("../utils/realtime");
const express = require("express");
const crypto = require("crypto");
const pool = require("../db");
const {
    cleanupExpiredSessions
} = require("../utils/session-manager");

const {
    verifyAccessCode
} = require("../utils/table-access");

const router = express.Router();

const MAX_ATTEMPTS = Number(
    process.env.ACCESS_CODE_MAX_ATTEMPTS || 5
);

const SESSION_HOURS = Number(
    process.env.SESSION_TTL_HOURS || 4
);

if (
    !Number.isInteger(MAX_ATTEMPTS) ||
    MAX_ATTEMPTS < 1 ||
    MAX_ATTEMPTS > 10 ||
    !Number.isInteger(SESSION_HOURS) ||
    SESSION_HOURS < 1 ||
    SESSION_HOURS > 24
) {
    throw new Error(
        "Invalid dining session security configuration."
    );
}


// ========================================
// 1. HELPER: API ERROR
// ========================================

function apiError(status, message) {

    const error = new Error(message);

    error.status = status;

    return error;

}


// ========================================
// 2. FIND CURRENT DINING SESSION
// ========================================

async function getCurrentSession(token) {

    if (
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/.test(token)
    ) {
        return null;
    }

    const [rows] = await pool.execute(`
        SELECT
            ds.id,
            ds.table_id,
            rt.table_number,
            ds.status,
            ds.started_at,
            ds.expires_at,
            ds.last_activity_at
        FROM dining_sessions ds
        JOIN restaurant_tables rt
            ON ds.table_id = rt.id
        WHERE ds.token = ?
            AND ds.status = 'active'
            AND ds.expires_at > NOW()
    `, [token]);

    return rows[0] || null;

}


// ========================================
// 3. GET ALL RESTAURANT TABLES
// GET /api/sessions/tables
// ========================================

router.get("/tables", async (req, res) => {

    try {
        await cleanupExpiredSessions();
        const [rows] = await pool.execute(`
            SELECT
                rt.id,
                rt.table_number,

                CASE
                    WHEN ds.id IS NULL
                    THEN 'available'
                    ELSE 'occupied'
                END AS status

            FROM restaurant_tables rt

            LEFT JOIN dining_sessions ds
                ON rt.id = ds.table_id
                AND ds.status = 'active'
                AND ds.expires_at > NOW()

            ORDER BY rt.table_number
        `);

        res.json({

            success: true,

            count: rows.length,

            data: rows

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to load tables."

        });

    }

});

async function createSession(connection, tableId, codeId) {
    // Generate secure dining session token

    const token = crypto
        .randomBytes(32)
        .toString("hex");


    // Create the dining session

    const [result] =
        await connection.execute(`
            INSERT INTO dining_sessions (
                table_id,
                token,
                status,
                expires_at,
                last_activity_at
            )

            VALUES (
                ?,
                ?,
                'active',
                TIMESTAMPADD(
                    HOUR,
                    ?,
                    NOW()
                ),
                NOW()
            )

        `, [

            tableId,

            token,

            SESSION_HOURS

        ]);


    // Bind the code to this visit

    await connection.execute(`
        UPDATE table_access_codes
        SET used_at = NOW(), failed_attempts = 0
        WHERE id = ?
    `, [codeId]);


    return { id: result.insertId, token };
}

// ========================================
// 4. CREATE OR JOIN SECURE DINING SESSION
// POST /api/sessions/join
// ========================================

router.post("/join", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const tableNumber = Number(
            req.body?.tableNumber
        );

        const accessCode =
            req.body?.accessCode;


        // Validate table number

        if (
            !Number.isInteger(tableNumber) ||
            tableNumber < 1
        ) {

            throw apiError(
                400,
                "Invalid table number."
            );

        }


        // Restore an already authenticated session
        await cleanupExpiredSessions();
        const existingSession =
            await getCurrentSession(
                req.cookies.xing_session
            );

        if (existingSession) {

            if (
                Number(existingSession.table_number)
                === tableNumber
            ) {

                return res.json({

                    success: true,

                    message: "Session restored.",

                    data: existingSession

                });

            }

            throw apiError(
                409,
                "You already have an active dining session."
            );

        }


        // Require a six-digit access code

        if (
            typeof accessCode !== "string" ||
            !/^\d{6}$/.test(accessCode)
        ) {

            throw apiError(
                400,
                "Please enter a valid six-digit access code."
            );

        }
        // Start database transaction

        connection = await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;


        // Find and lock restaurant table

        const [tables] = await connection.execute(`
            SELECT
                id,
                table_number
            FROM restaurant_tables
            WHERE table_number = ?
            FOR UPDATE
        `, [tableNumber]);

        if (tables.length === 0) {

            throw apiError(
                404,
                "Restaurant table not found."
            );

        }

        const table = tables[0];

        // Serialize joins with checkout and concurrent first arrivals.
        const [activeSessions] = await connection.execute(`
            SELECT id, token, expires_at > NOW() AS is_valid
            FROM dining_sessions
            WHERE table_id = ? AND status = 'active'
            FOR UPDATE
        `, [table.id]);
        const activeSession = activeSessions[0];

        if (activeSession && Number(activeSession.is_valid) !== 1) {
            throw apiError(409, "This dining session has expired. Please contact staff.");
        }

        // Retrieve temporary access code

        const [codes] =
            await connection.execute(`
                SELECT
                    id,
                    code_hash,
                    used_at,
                    failed_attempts,
                    expires_at > NOW() AS is_valid
                FROM table_access_codes
                WHERE table_id = ?
                FOR UPDATE
            `, [table.id]);

        if (codes.length === 0) {

            throw apiError(
                403,
                "Please ask our staff for a table access code."
            );

        }

        const codeRecord = codes[0];


        // A used code can only join the ongoing visit, never start another.

        if ((codeRecord.used_at !== null) !== Boolean(activeSession)) {

            throw apiError(
                403,
                "Please ask staff for a valid table access code."
            );

        }


        // The initial code deadline applies only to opening the table.

        if (!activeSession && Number(codeRecord.is_valid) !== 1) {

            throw apiError(
                403,
                "This access code has expired. " +
                "Please request a new code."
            );

        }


        // Check failed-attempt limit

        if (
            Number(codeRecord.failed_attempts)
            >= MAX_ATTEMPTS
        ) {

            throw apiError(
                429,
                "Too many incorrect attempts. " +
                "Please request a new access code."
            );

        }


        // Verify code using HMAC

        const validCode = verifyAccessCode(

            table.id,

            accessCode,

            codeRecord.code_hash

        );


        // Handle incorrect code

        if (!validCode) {

            const failedAttempts =
                Number(codeRecord.failed_attempts) + 1;

            await connection.execute(`
                UPDATE table_access_codes
                SET failed_attempts =
                    failed_attempts + 1
                WHERE id = ?
            `, [codeRecord.id]);


            // IMPORTANT:
            // Save the failed attempt permanently

            await connection.commit();

            transactionOpen = false;
            void notifyStaff("table:updated");
            const locked =
                failedAttempts >= MAX_ATTEMPTS;

            return res.status(
                locked ? 429 : 403
            ).json({

                success: false,

                message: locked
                    ? "Too many incorrect attempts. " +
                      "Please request a new access code."
                    : "Incorrect access code."

            });

        }


        const { id: sessionId, token } = activeSession ||
            await createSession(connection, table.id, codeRecord.id);

        // Retrieve public session details without the token

        const [sessions] =
            await connection.execute(`
                SELECT
                    ds.id,
                    ds.table_id,
                    rt.table_number,
                    ds.status,
                    ds.started_at,
                    ds.expires_at,
                    ds.last_activity_at
                FROM dining_sessions ds
                JOIN restaurant_tables rt
                    ON ds.table_id = rt.id
                WHERE ds.id = ?
            `, [sessionId]);


        // Save session and code consumption together

        await connection.commit();

        transactionOpen = false;

        void notifyStaff("table:updated");

        // Issue customer authentication cookie

        res.cookie("xing_session", token, {

            httpOnly: true,

            sameSite: "lax",

            secure:
                process.env.NODE_ENV === "production",

            maxAge: 12 * 60 * 60 * 1000,

            path: "/"

        });


        // Return session information

        res.status(activeSession ? 200 : 201).json({

            success: true,

            message:
                "Access verified. Welcome to Xing Xing.",

            data: sessions[0]

        });

    } catch (error) {

        if (
            connection &&
            transactionOpen
        ) {

            await connection.rollback();

        }

        console.error(error);

        if (error.code === "ER_DUP_ENTRY") {

            return res.status(409).json({

                success: false,

                message:
                    "This table is already occupied."

            });

        }

        res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Unable to create dining session."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});


// ========================================
// 5. GET CURRENT DINING SESSION
// GET /api/sessions/current
// ========================================

router.get("/current", async (req, res) => {

    try {
        await cleanupExpiredSessions();
        const session =
            await getCurrentSession(
                req.cookies.xing_session
            );

        if (!session) {

            return res.status(401).json({

                success: false,

                message:
                    "No active dining session."

            });

        }

        res.json({

            success: true,

            data: session

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message:
                "Unable to load dining session."

        });

    }

});


module.exports = router;
