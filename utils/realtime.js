
const { Server } = require("socket.io");
const cookieParser = require("cookie-parser");

const pool = require("../db");

const {
    hashStaffToken
} = require("./staff-security");

let io = null;

const STAFF_ROOM = "staff";

const VALID_EVENTS = new Set([
    "order:new",
    "order:updated",
    "reservation:new",
    "reservation:updated",
    "staff_request:new",
    "staff_request:updated",
    "table:updated",
    "payment:completed",
    "menu:updated",
    "session:closed"
]);


// ========================================
// VALIDATE SESSION TOKEN
// ========================================

function isValidToken(token) {

    return (
        typeof token === "string" &&
        /^[a-f0-9]{64}$/.test(token)
    );

}


// ========================================
// VERIFY STAFF SESSION
// ========================================

async function findStaff(token) {

    if (!isValidToken(token)) {
        return null;
    }

    const [rows] = await pool.execute(`
        SELECT

            sa.id,

            sa.role,

            ss.id AS staff_session_id

        FROM staff_sessions ss

        JOIN staff_accounts sa

            ON sa.id = ss.staff_id

        WHERE ss.token_hash = ?

            AND ss.expires_at > NOW()

            AND sa.is_active = TRUE

        LIMIT 1

    `, [hashStaffToken(token)]);

    return rows[0] || null;

}


// ========================================
// VERIFY CUSTOMER SESSION
// ========================================

async function findCustomer(token) {

    if (!isValidToken(token)) {
        return null;
    }

    const [rows] = await pool.execute(`
        SELECT id, table_id

        FROM dining_sessions

        WHERE token = ?

            AND status = 'active'

        LIMIT 1

    `, [token]);

    return rows[0] || null;

}


// ========================================
// AUTHENTICATE SOCKET CONNECTION
// ========================================

async function authenticateSocket(socket) {

    const cookies =
        socket.request.cookies || {};

    const mode =
        socket.handshake.auth?.mode;

    if (mode === "staff") {

        const staff = await findStaff(
            cookies.xing_staff_session
        );

        if (!staff) {
            return null;
        }

        return {

            type: "staff",

            staffId: Number(staff.id),

            staffSessionId:
                Number(staff.staff_session_id)

        };

    }

    if (mode === "customer") {

        const session = await findCustomer(
            cookies.xing_session
        );

        if (!session) {
            return null;
        }

        return {

            type: "customer",

            sessionId: Number(session.id)

        };

    }

    return null;

}


// ========================================
// CHECK EXISTING SOCKET AUTHORIZATION
// ========================================

async function validateSocket(socket) {

    const current =
        await authenticateSocket(socket);

    const original =
        socket.data.identity;

    if (
        !current ||
        !original ||
        current.type !== original.type
    ) {
        return false;
    }

    if (current.type === "staff") {

        return (
            current.staffId === original.staffId &&
            current.staffSessionId ===
                original.staffSessionId
        );

    }

    return (
        current.sessionId === original.sessionId
    );

}


// ========================================
// INITIALIZE SOCKET.IO
// ========================================

function initializeRealtime(httpServer) {

    const allowedOrigin = new URL(
        process.env.RESTAURANT_BASE_URL
    ).origin;

    io = new Server(httpServer, {

        path: "/api/staff/socket.io",

        allowRequest: (req, callback) => {

            const origin = req.headers.origin;

            // Same-origin browser requests can
            // omit the Origin header.

            const valid =
                !origin || origin === allowedOrigin;

            callback(null, valid);

        }

    });


    // Parse cookies during the HTTP handshake

    io.engine.use(cookieParser());


    // Authenticate every new connection

    io.use(async (socket, next) => {

        try {

            const identity =
                await authenticateSocket(socket);

            if (!identity) {

                const error = new Error(
                    "Authentication required."
                );

                error.data = {
                    code: "UNAUTHORIZED"
                };

                return next(error);

            }

            socket.data.identity = identity;

            next();

        } catch (error) {

            console.error(
                "Socket authentication failed:",
                error.message
            );

            next(new Error(
                "Unable to authenticate connection."
            ));

        }

    });


    // Assign authenticated rooms

    io.on("connection", socket => {

        const identity = socket.data.identity;

        if (identity.type === "staff") {

            socket.join(STAFF_ROOM);

        } else {

            socket.join(
                `session:${identity.sessionId}`
            );
            socket.join("customers");
        }

        console.log(
            `Realtime connected: ${identity.type}`
        );


        // No client-controlled room joining
        // or database-changing socket events.


        socket.on("disconnect", () => {

            console.log(
                `Realtime disconnected: ${identity.type}`
            );

        });

    });


    // Periodically disconnect invalid sessions

    let checking = false;

    const validationTimer = setInterval(async () => {

        if (checking) {
            return;
        }

        checking = true;

        try {

            for (const socket of io.sockets.sockets.values()) {

                if (!await validateSocket(socket)) {

                    socket.disconnect(true);

                }

            }

        } catch (error) {

            console.error(
                "Socket validation error:",
                error.message
            );

        } finally {

            checking = false;

        }

    }, 30000);

    validationTimer.unref();

    return io;

}


// ========================================
// SEND AUTHORIZED NOTIFICATIONS
// ========================================

async function notifyRoom(room, event) {

    if (!io || !VALID_EVENTS.has(event)) {
        return;
    }

    try {

        const sockets =
            await io.in(room).fetchSockets();

        for (const socket of sockets) {

            if (await validateSocket(socket)) {

                // Send only an invalidation event.
                // Browser retrieves actual data via REST.

                socket.emit(event);

            } else {

                socket.disconnect(true);

            }

        }

    } catch (error) {

        console.error(
            "Realtime notification failed:",
            error.message
        );

    }

}


function notifyStaff(event) {

    return notifyRoom(STAFF_ROOM, event);

}


function notifyCustomer(sessionId, event) {

    const id = Number(sessionId);

    if (!Number.isSafeInteger(id) || id < 1) {
        return;
    }

    return notifyRoom(
        `session:${id}`,
        event
    );

}


function disconnectCustomer(sessionId) {

    if (!io) {
        return;
    }

    io.in(
        `session:${Number(sessionId)}`
    ).disconnectSockets(true);

}


async function disconnectStaffSession(staffSessionId) {

    if (!io) {
        return;
    }

    const sockets =
        await io.in(STAFF_ROOM).fetchSockets();

    for (const socket of sockets) {

        if (
            socket.data.identity?.staffSessionId
            === Number(staffSessionId)
        ) {

            socket.disconnect(true);

        }

    }

}
function notifyCustomersOfMenuUpdate() {

    return notifyRoom(
        "customers",
        "menu:updated"
    );

}
module.exports = {

    initializeRealtime,
    notifyStaff,
    notifyCustomer,
    disconnectCustomer,
    disconnectStaffSession,
    notifyCustomersOfMenuUpdate
};
