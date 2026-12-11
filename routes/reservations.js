const express = require("express");
const { rateLimit } = require("express-rate-limit");
const pool = require("../db");
const { requireSameOrigin, requireStaff } = require("../middleware/require-staff");
const { notifyStaff } = require("../utils/realtime");

const publicRouter = express.Router();
const staffRouter = express.Router();
const bookingLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Too many booking attempts. Please try again later." }
});

function validateVisit(date, time) {
    // Booking times are entered and displayed in restaurant time (UTC+07:00).
    const visit = typeof date === "string" && typeof time === "string"
        ? `${date}T${time}`
        : "";
    const arrival = Date.parse(`${visit}:00+07:00`);
    if (
        !/^[1-9]\d{3}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(visit) ||
        !Number.isFinite(arrival) ||
        new Date(arrival + 7 * 60 * 60 * 1000).toISOString().slice(0, 16) !== visit ||
        arrival <= Date.now()
    ) {
        return "Choose a valid date and time in the future (restaurant time).";
    }

    if (time < "10:00" || time >= "22:00") {
        return "Choose an arrival time from 10:00 AM until before 10:00 PM.";
    }
}

publicRouter.post("/", bookingLimiter, async (req, res) => {
    const { guestName, phone, partySize, date, time } = req.body || {};
    const name = typeof guestName === "string" ? guestName.trim() : "";
    const contact = typeof phone === "string" ? phone.trim() : "";

    if (
        !name || name.length > 100 ||
        !/^[+\d().\s-]{1,30}$/.test(contact) ||
        contact.replace(/\D/g, "").length < 7 ||
        !Number.isInteger(partySize) || partySize < 1 || partySize > 20
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter a name, a valid phone number, and a party size from 1 to 20."
        });
    }

    const visitError = validateVisit(date, time);
    if (visitError) {
        return res.status(400).json({ success: false, message: visitError });
    }

    try {
        const [result] = await pool.execute(
            `INSERT INTO reservations (guest_name, phone, party_size, reserved_for)
             VALUES (?, ?, ?, ?)`,
            [name, contact, partySize, `${date} ${time}:00`]
        );

        res.status(201).json({ success: true, data: { id: result.insertId } });
        void notifyStaff("reservation:new");
    } catch (error) {
        console.error("Unable to save reservation:", error.code);
        res.status(500).json({
            success: false,
            message: "Online booking is unavailable. Please call 0948551000 to reserve a table."
        });
    }
});

staffRouter.use(requireStaff, requireSameOrigin);

staffRouter.get("/", async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
        const [rows] = await pool.execute(
            `SELECT id, guest_name, phone, party_size,
                    completed_at IS NOT NULL AS completed,
                    DATE_FORMAT(reserved_for, '%Y-%m-%d %H:%i') AS reserved_for
               FROM reservations
              ORDER BY reserved_for, id`
        );
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error("Unable to load reservations:", error.code);
        res.status(500).json({ success: false, message: "Unable to load reservations." });
    }
});

staffRouter.param("id", (req, res, next, value) => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || id < 1 || id > 4294967295) {
        return res.status(400).json({ success: false, message: "Invalid reservation reference." });
    }

    req.reservationId = id;
    next();
});

async function updateReservation(req, res) {
    const deleting = req.method === "DELETE";
    try {
        const [result] = await pool.execute(
            deleting
                ? "DELETE FROM reservations WHERE id = ?"
                : "UPDATE reservations SET completed_at = COALESCE(completed_at, UTC_TIMESTAMP()) WHERE id = ?",
            [req.reservationId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: "Reservation no longer exists." });
        }

        res.json({ success: true });
        void notifyStaff("reservation:updated");
    } catch (error) {
        console.error("Unable to update reservation:", error.code);
        res.status(500).json({ success: false, message: "Unable to update the reservation." });
    }
}

staffRouter.patch("/:id/complete", updateReservation);
staffRouter.delete("/:id", updateReservation);

staffRouter.patch("/:id/reschedule", async (req, res) => {
    const { date, time } = req.body || {};
    const visitError = validateVisit(date, time);
    if (visitError) {
        return res.status(400).json({ success: false, message: visitError });
    }

    try {
        const [result] = await pool.execute(
            "UPDATE reservations SET reserved_for = ? WHERE id = ? AND completed_at IS NULL",
            [`${date} ${time}:00`, req.reservationId]
        );
        if (result.affectedRows === 0) {
            return res.status(409).json({
                success: false,
                message: "This reservation was completed or removed. Refresh the list to see its current status."
            });
        }

        res.json({ success: true });
        void notifyStaff("reservation:updated");
    } catch (error) {
        console.error("Unable to reschedule reservation:", error.code);
        res.status(500).json({ success: false, message: "Unable to reschedule the reservation." });
    }
});

module.exports = { publicRouter, staffRouter };
