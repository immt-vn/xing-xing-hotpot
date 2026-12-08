const pool = require("../db");

const {
    notifyStaff,
    disconnectCustomer
} = require("./realtime");

// ========================================
// 1. CLEAN UP EXPIRED EMPTY SESSIONS
// ========================================

async function cleanupExpiredSessions() {

    const [sessions] = await pool.execute(`
        SELECT id
        FROM dining_sessions
        WHERE status = 'active'
            AND expires_at IS NOT NULL
            AND expires_at <= NOW()
    `);

    let releasedTables = 0;

    for (const candidate of sessions) {

        const connection =
            await pool.getConnection();

        let transactionOpen = false;

        let sessionCancelled = false;

        try {

            await connection.beginTransaction();

            transactionOpen = true;

            // Lock the dining session

            const [rows] =
                await connection.execute(`
                    SELECT id
                    FROM dining_sessions
                    WHERE id = ?
                        AND status = 'active'
                        AND expires_at <= NOW()
                    FOR UPDATE
                `, [candidate.id]);

            if (rows.length === 0) {

                await connection.commit();

                transactionOpen = false;

                continue;

            }

            // Check for outstanding orders

            const [orders] =
                await connection.execute(`
                    SELECT id
                    FROM orders
                    WHERE session_id = ?
                        AND status <> 'cancelled'
                    LIMIT 1
                `, [candidate.id]);

            // Only cancel sessions without orders

            if (orders.length === 0) {

                const [result] =
                    await connection.execute(`
                        UPDATE dining_sessions
                        SET
                            status = 'cancelled',
                            closed_at = NOW()
                        WHERE id = ?
                            AND status = 'active'
                    `, [candidate.id]);

                if (result.affectedRows === 1) {

                    // Cancel unfinished assistance requests

                    await connection.execute(`
                        UPDATE staff_requests
                        SET status = 'cancelled'
                        WHERE session_id = ?
                            AND status IN (
                                'pending',
                                'acknowledged'
                            )
                    `, [candidate.id]);

                    sessionCancelled = true;

                }

            }

            await connection.commit();

            transactionOpen = false;

        } catch (error) {

            if (transactionOpen) {

                await connection.rollback();

            }

            throw error;

        } finally {

            connection.release();

        }

        // STEP 111.8 — Realtime session cleanup
        // Execute only after a successful commit

        if (sessionCancelled) {

            releasedTables++;

            try {

                await disconnectCustomer(candidate.id);

            } catch (error) {

                console.error(
                    "Unable to disconnect expired session:",
                    error
                );

            }

            try {

                await notifyStaff("table:updated");

            } catch (error) {

                console.error(
                    "Unable to notify staff:",
                    error
                );

            }

        }

    }

    return releasedTables;

}

// ========================================
// 2. UPDATE SESSION ACTIVITY
// ========================================

async function updateSessionActivity(
    connection,
    sessionId
) {

    await connection.execute(`
        UPDATE dining_sessions
        SET last_activity_at = NOW()
        WHERE id = ?
            AND status = 'active'
    `, [sessionId]);

}

// ========================================
// 3. EXPORT FUNCTIONS
// ========================================

module.exports = {

    cleanupExpiredSessions,
    updateSessionActivity

};