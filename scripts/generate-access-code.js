
require("dotenv").config();

const pool = require("../db");

const {
    generateAccessCode,
    hashAccessCode
} = require("../utils/table-access");

const {
    cleanupExpiredSessions
} = require("../utils/session-manager");
// ========================================
// GENERATE TABLE ACCESS CODE
// ========================================

async function main() {

    let connection;

    try {

        const tableNumber = Number(
            process.argv[2]
        );

        if (
            !Number.isInteger(tableNumber) ||
            tableNumber < 1
        ) {

            throw new Error(
                "Usage: node " +
                "scripts/generate-access-code.js 5"
            );

        }


        const ttlMinutes = Number(
            process.env.ACCESS_CODE_TTL_MINUTES
            || 15
        );

        if (
            !Number.isInteger(ttlMinutes) ||
            ttlMinutes < 1 ||
            ttlMinutes > 60
        ) {

            throw new Error(
                "Invalid access code expiration."
            );

        }

        await cleanupExpiredSessions();
        connection = await pool.getConnection();

        await connection.beginTransaction();


        // Find and lock restaurant table

        const [tables] =
            await connection.execute(`
                SELECT id, table_number
                FROM restaurant_tables
                WHERE table_number = ?
                FOR UPDATE
            `, [tableNumber]);

        if (tables.length === 0) {

            throw new Error(
                "Restaurant table not found."
            );

        }

        const table = tables[0];


        // Do not generate a code
        // for an occupied table

        const [sessions] =
            await connection.execute(`
                SELECT id
                FROM dining_sessions
                WHERE table_id = ?
                    AND status = 'active'
                    AND expires_at > NOW()
            `, [table.id]);

        if (sessions.length > 0) {

            throw new Error(
                "This table already has " +
                "an active dining session."
            );

        }


        // Generate and protect the new code

        const code = generateAccessCode();

        const codeHash = hashAccessCode(
            table.id,
            code
        );


        // Replace previous unused code

        await connection.execute(`
            INSERT INTO table_access_codes (
                table_id,
                code_hash,
                expires_at,
                used_at,
                failed_attempts
            )

            VALUES (
                ?,
                ?,
                TIMESTAMPADD(
                    MINUTE,
                    ?,
                    NOW()
                ),
                NULL,
                0
            )

            ON DUPLICATE KEY UPDATE

                code_hash = ?,

                expires_at = TIMESTAMPADD(
                    MINUTE,
                    ?,
                    NOW()
                ),

                used_at = NULL,

                failed_attempts = 0,

                created_at = CURRENT_TIMESTAMP

        `, [

            table.id,
            codeHash,
            ttlMinutes,
            codeHash,
            ttlMinutes

        ]);


        await connection.commit();


        // Display the code privately

        console.log("");

        console.log(
            "================================"
        );

        console.log(
            "     XING XING TABLE ACCESS"
        );

        console.log(
            "================================"
        );

        console.log(
            "Table       : " +
            String(tableNumber)
                .padStart(2, "0")
        );

        console.log(
            "Access code : " + code
        );

        console.log(
            "Valid for   : " +
            ttlMinutes +
            " minutes"
        );

        console.log(
            "Usage       : One dining session"
        );

        console.log(
            "================================"
        );

        console.log("");

    } catch (error) {

        if (connection) {

            await connection.rollback();

        }

        console.error(
            "Unable to generate access code:",
            error.message
        );

        process.exitCode = 1;

    } finally {

        if (connection) {

            connection.release();

        }

        await pool.end();

    }

}

main();
