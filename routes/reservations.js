const express = require("express");
const { rateLimit } = require("express-rate-limit");
const pool = require("../db");
const { requireStaff } = require("../middleware/require-staff");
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
        return res.status(400).json({
            success: false,
            message: "Choose a valid date and time in the future (restaurant time)."
        });
    }

    if (time < "10:00" || time >= "22:00") {
        return res.status(400).json({
            success: false,
            message: "Choose an arrival time from 10:00 AM until before 10:00 PM."
        });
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

staffRouter.get("/", requireStaff, async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
        const [rows] = await pool.execute(
            `SELECT id, guest_name, phone, party_size,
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

module.exports = { publicRouter, staffRouter };
