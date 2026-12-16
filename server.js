const helmet = require("helmet");
const http = require("http");
const { rateLimit } = require("express-rate-limit");
const {
    initializeRealtime
} = require("./utils/realtime");
require("dotenv").config();
const staffRequestRoutes =
    require("./routes/staff-requests");
const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const staffAuthRoutes = require("./routes/staff-auth");
const pool = require("./db");
const menuRoutes = require("./routes/menu");
const sessionRoutes = require("./routes/sessions");
const orderRoutes = require("./routes/orders");
const paymentRoutes = require("./routes/payments");
const reservationRoutes = require("./routes/reservations");
const { ensureReservationSchema } = require("./utils/reservation-schema");
const app = express();
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}
const httpServer = http.createServer(app);
initializeRealtime(httpServer);
const PORT = Number(process.env.PORT || 3002);
const {
    cleanupExpiredSessions
} = require("./utils/session-manager");
const staffRoutes = require("./routes/staff");
// Middleware
app.use(express.json());
app.use(cookieParser());

// Debug: display incoming requests
app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    strictTransportSecurity:
        process.env.NODE_ENV === "production"
            ? undefined
            : false
}));
// ========================================
// API RATE LIMITING
// ========================================

function createRateLimiter(windowMs, limit, message) {

    return rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        handler: (req, res) => {
            res.status(429).json({
                success: false,
                message
            });
        }
    });
}
// General API protection
const generalApiLimiter = createRateLimiter(
    60 * 1000,
    300,
    "Too many requests. Please try again shortly."
);
// Staff login protection

const staffLoginLimiter = createRateLimiter(
    15 * 60 * 1000,
    30,
    "Too many login attempts. Please try again later."
);
// Customer table activation protection
const tableJoinLimiter = createRateLimiter(
    15 * 60 * 1000,
    40,
    "Too many table access attempts. Please try again later."
);
// Assistance request protection
const assistanceLimiter = createRateLimiter(
    60 * 1000,
    20,
    "Too many assistance requests. Please try again shortly."
);
// Apply rate limiters
app.use("/api", generalApiLimiter);

const vietnamese = require("./locales/vi.json");
const english = Object.fromEntries(Object.keys(vietnamese).map(key => [key, key]));
app.get("/api/translations/:language", (req, res) => {
    const { language } = req.params;
    if (language !== "vi" && language !== "en") {
        return res.status(404).json({ message: "Unsupported language" });
    }
    res.set("Content-Language", language).json(language === "vi" ? vietnamese : english);
});
app.use("/api/staff/auth/login", staffLoginLimiter);
app.use("/api/sessions/join", tableJoinLimiter);
app.post("/api/requests", assistanceLimiter);

// Register APIs after parsing request bodies and cookies
app.use("/api/menu", menuRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reservations", reservationRoutes.publicRouter);
app.use("/api/staff/auth", staffAuthRoutes);
app.use("/api/staff/reservations", reservationRoutes.staffRouter);
app.use("/api/staff", staffRoutes);
app.use("/api/requests", staffRequestRoutes);
console.log("API routes registered successfully!");

// Test endpoint
app.get("/api/test", (req, res) => {
    res.json({
        success: true,
        message: "New Express server is working"
    });
});

// Database health check
app.get("/api/health", async (req, res) => {
    try {
        await pool.execute("SELECT 1");

        res.status(200).json({
            success: true,
            restaurant: "XING XING 星星",
            database: "Connected",
            status: "healthy"
        });

    } catch (error) {
        console.error("Health check failed.");

        res.status(503).json({
            success: false,
            database: "Disconnected",
            status: "unavailable"
        });
    }
});

// Serve frontend files
app.use(express.static(
    path.join(__dirname, "public")
));

// ========================================
// AUTOMATIC SESSION CLEANUP
// ========================================

let isCleaningSessions = false;

async function runSessionCleanup() {

    if (isCleaningSessions) {
        return;
    }

    isCleaningSessions = true;

    try {

        const released =
            await cleanupExpiredSessions();

        if (released > 0) {

            console.log(
                `[Session Cleanup] ` +
                `${released} table(s) released.`
            );

        }

    } catch (error) {

        console.error(
            "[Session Cleanup Error]",
            error.message
        );

    } finally {

        isCleaningSessions = false;

    }

}

// Start server

async function startServer() {

    try {

        await pool.execute("SELECT 1");

        console.log(
            "MySQL connected successfully!"
        );

        try {
            await ensureReservationSchema(pool);
        } catch (error) {
            console.error(
                "Reservations could not be initialized. Check the reservations migrations in database/:",
                error.code || error.message
            );
        }

        await runSessionCleanup();

        httpServer.listen(PORT,"0.0.0.0", () => {

            console.log(
                `Server running at http://localhost:${PORT}`
            );

            console.log(
                "Socket.IO real-time server is ready."
            );

        });


        // Check expired sessions every minute

        const cleanupTimer = setInterval(

            runSessionCleanup,

            60 * 1000

        );

        cleanupTimer.unref();

    } catch (error) {

        console.error(

            "Database connection failed:",

            error.message

        );

        process.exit(1);

    }

}

startServer();

