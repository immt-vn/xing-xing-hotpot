const { readFile } = require("node:fs/promises");
const path = require("node:path");

async function ensureReservationSchema(pool) {
    try {
        await pool.execute("SELECT id FROM reservations LIMIT 0");
    } catch (error) {
        if (error.code !== "ER_NO_SUCH_TABLE") {
            throw error;
        }

        const migration = await readFile(
            path.join(__dirname, "../database/add-reservations.sql"),
            "utf8"
        );
        await pool.query(migration);
    }
}

module.exports = { ensureReservationSchema };
