const {
    disconnectStaffSession
} = require("../utils/realtime");
const express = require("express");
const pool = require("../db");

const {

    hashPassword,

    verifyPassword,

    generateStaffToken,

    hashStaffToken

} = require("../utils/staff-security");

const {

    requireStaff,

    requireSameOrigin

} = require("../middleware/require-staff");


const router = express.Router();

const STAFF_SESSION_HOURS = Number(
    process.env.STAFF_SESSION_TTL_HOURS || 8
);

const MAX_LOGIN_ATTEMPTS = 5;

const LOCK_MINUTES = 15;

if (
    !Number.isInteger(STAFF_SESSION_HOURS) ||
    STAFF_SESSION_HOURS < 1 ||
    STAFF_SESSION_HOURS > 24
) {

    throw new Error(
        "Invalid staff session configuration."
    );

}


// Apply origin protection

router.use(requireSameOrigin);


// Dummy hash for nonexistent usernames

const dummyHashPromise = hashPassword(
    "XingXing-Dummy-Password"
);


// ========================================
// COOKIE CONFIGURATION
// ========================================

const cookieOptions = {

    httpOnly: true,

    sameSite: "strict",

    secure:
        process.env.NODE_ENV === "production",

    path: "/api/staff"

};


// ========================================
// 1. STAFF LOGIN
// POST /api/staff/auth/login
// ========================================

router.post("/login", async (req, res) => {

    let connection;

    let transactionOpen = false;

    try {

        const username =
            typeof req.body?.username === "string"

                ? req.body.username
                    .trim().toLowerCase()

                : "";

        const password =
            req.body?.password;


        // Validate input

        if (
            !/^[a-z0-9_.-]{3,50}$/.test(username) ||
            typeof password !== "string" ||
            password.length === 0 ||
            password.length > 128
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Invalid username or password."

            });

        }


        // Begin transaction

        connection =
            await pool.getConnection();

        await connection.beginTransaction();

        transactionOpen = true;


        // Retrieve and lock staff account

        const [rows] = await connection.execute(`
            SELECT

                id,

                username,

                password_hash,

                full_name,

                role,

                is_active,

                failed_attempts,

                locked_until,

                locked_until > NOW() AS is_locked

            FROM staff_accounts

            WHERE username = ?

            FOR UPDATE

        `, [username]);

        const staff = rows[0];


        // Reject nonexistent or inactive account

        if (!staff || !staff.is_active) {

            await connection.rollback();

            transactionOpen = false;

            await verifyPassword(
                password,
                await dummyHashPromise
            );

            return res.status(401).json({

                success: false,

                message:
                    "Invalid username or password."

            });

        }


        // Reject temporarily locked accounts

        if (Number(staff.is_locked) === 1) {

            await connection.rollback();

            transactionOpen = false;

            return res.status(429).json({

                success: false,

                message:
                    "Too many login attempts. " +
                    "Please try again later."

            });

        }


        // Verify password

        const validPassword =
            await verifyPassword(

                password,

                staff.password_hash

            );


        // Handle incorrect password

        if (!validPassword) {

            const previousAttempts =
                staff.locked_until

                    ? 0

                    : Number(staff.failed_attempts);

            const attempts =
                previousAttempts + 1;

            const shouldLock =
                attempts >= MAX_LOGIN_ATTEMPTS;

            await connection.execute(`
                UPDATE staff_accounts

                SET

                    failed_attempts = ?,

                    locked_until =

                        CASE

                            WHEN ? = 1

                            THEN TIMESTAMPADD(
                                MINUTE,
                                ?,
                                NOW()
                            )

                            ELSE NULL

                        END

                WHERE id = ?

            `, [

                attempts,

                shouldLock ? 1 : 0,

                LOCK_MINUTES,

                staff.id

            ]);

            await connection.commit();

            transactionOpen = false;

            return res.status(
                shouldLock ? 429 : 401
            ).json({

                success: false,

                message: shouldLock

                    ? "Too many login attempts. " +
                      "Please try again later."

                    : "Invalid username or password."

            });

        }


        // Generate staff authentication token

        const token = generateStaffToken();

        const tokenHash =
            hashStaffToken(token);


        // Remove previous session
        // associated with this browser

        const oldToken =
            req.cookies.xing_staff_session;

        if (
            typeof oldToken === "string" &&
            /^[a-f0-9]{64}$/.test(oldToken)
        ) {

            await connection.execute(`
                DELETE FROM staff_sessions
                WHERE token_hash = ?
            `, [hashStaffToken(oldToken)]);

        }


        // Create new staff session

        await connection.execute(`
            INSERT INTO staff_sessions (

                staff_id,

                token_hash,

                expires_at

            )

            VALUES (

                ?,

                ?,

                TIMESTAMPADD(
                    HOUR,
                    ?,
                    NOW()
                )

            )

        `, [

            staff.id,

            tokenHash,

            STAFF_SESSION_HOURS

        ]);


        // Reset failed attempts

        await connection.execute(`
            UPDATE staff_accounts

            SET

                failed_attempts = 0,

                locked_until = NULL,

                last_login_at = NOW()

            WHERE id = ?

        `, [staff.id]);


        // Save login changes

        await connection.commit();

        transactionOpen = false;


        // Set separate staff cookie

        res.cookie(

            "xing_staff_session",

            token,

            {

                ...cookieOptions,

                maxAge:
                    STAFF_SESSION_HOURS *
                    60 * 60 * 1000

            }

        );


        // Return safe staff information

        res.json({

            success: true,

            message: "Staff login successful.",

            data: {

                id: staff.id,

                username: staff.username,

                fullName: staff.full_name,

                role: staff.role

            }

        });

    } catch (error) {

        if (
            connection &&
            transactionOpen
        ) {

            await connection.rollback();

        }

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to log in."

        });

    } finally {

        if (connection) {

            connection.release();

        }

    }

});


// ========================================
// 2. GET CURRENT STAFF ACCOUNT
// GET /api/staff/auth/current
// ========================================

router.get("/current", requireStaff, (req, res) => {

    res.set("Cache-Control", "no-store");

    res.json({

        success: true,

        data: {

            id: req.staff.id,

            username: req.staff.username,

            fullName: req.staff.full_name,

            role: req.staff.role

        }

    });

});


// ========================================
// 3. STAFF LOGOUT
// POST /api/staff/auth/logout
// ========================================

router.post("/logout", async (req, res) => {

    try {

        const token =
            req.cookies.xing_staff_session;

        if (
            typeof token === "string" &&
            /^[a-f0-9]{64}$/.test(token)
        ) {

            const tokenHash = hashStaffToken(token);
            const [sessions] = await pool.execute(`

                SELECT id

                FROM staff_sessions

                WHERE token_hash = ?

            `, [tokenHash]);

            await pool.execute(`

                DELETE FROM staff_sessions

                WHERE token_hash = ?

            `, [tokenHash]);

            if (sessions.length > 0) {

                await disconnectStaffSession(
                    sessions[0].id
                ).catch(console.error);

            }

        }

        res.clearCookie(

            "xing_staff_session",

            cookieOptions

        );

        res.json({

            success: true,

            message:
                "Staff logout successful."

        });

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message: "Unable to log out."

        });

    }

});

module.exports = router;
