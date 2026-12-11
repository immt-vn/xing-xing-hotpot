const { readFile } = require("node:fs/promises");
const path = require("node:path");

async function ensureReservationSchema(pool) {
    try {
        await pool.execute("SELECT completed_at FROM reservations LIMIT 0");
    } catch (error) {
        if (!["ER_NO_SUCH_TABLE", "ER_BAD_FIELD_ERROR"].includes(error.code)) {
            throw error;
        }

        const filename = error.code === "ER_NO_SUCH_TABLE"
            ? "add-reservations.sql"
            : "add-reservation-completion.sql";
        const migration = await readFile(
            path.join(__dirname, "../database", filename),
            "utf8"
        );
        try {
            await pool.query(migration);
        } catch (migrationError) {
            if (error.code !== "ER_BAD_FIELD_ERROR" || migrationError.code !== "ER_DUP_FIELDNAME") {
                throw migrationError;
            }
        }
    }
}

module.exports = { ensureReservationSchema };
