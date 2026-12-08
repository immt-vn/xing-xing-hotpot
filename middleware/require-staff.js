
const pool = require("../db");

const {
    hashStaffToken
} = require("../utils/staff-security");


// ========================================
// REQUIRE AUTHENTICATED STAFF
// ========================================

async function requireStaff(req, res, next) {

    try {

        const token =
            req.cookies.xing_staff_session;

        if (
            typeof token !== "string" ||
            !/^[a-f0-9]{64}$/.test(token)
        ) {

            return res.status(401).json({

                success: false,

                message: "Staff login required."

            });

        }

        const tokenHash =
            hashStaffToken(token);

        const [rows] = await pool.execute(`
            SELECT

                sa.id,

                sa.username,

                sa.full_name,

                sa.role,

                ss.id AS staff_session_id

            FROM staff_sessions ss

            JOIN staff_accounts sa
                ON ss.staff_id = sa.id

            WHERE ss.token_hash = ?

                AND ss.expires_at > NOW()

                AND sa.is_active = TRUE

        `, [tokenHash]);

        if (rows.length === 0) {

            return res.status(401).json({

                success: false,

                message:
                    "Staff session expired or invalid."

            });

        }


        // Attach authenticated staff information

        req.staff = rows[0];

        next();

    } catch (error) {

        console.error(error);

        res.status(500).json({

            success: false,

            message:
                "Unable to verify staff session."

        });

    }

}


// ========================================
// REQUIRE SPECIFIC STAFF ROLE
// ========================================

function requireRole(...allowedRoles) {

    return (req, res, next) => {

        if (
            !req.staff ||
            !allowedRoles.includes(req.staff.role)
        ) {

            return res.status(403).json({

                success: false,

                message:
                    "You do not have permission " +
                    "to perform this action."

            });

        }

        next();

    };

}


// ========================================
// PROTECT STAFF MUTATION REQUESTS
// ========================================

function requireSameOrigin(req, res, next) {

    if (
        ["GET", "HEAD", "OPTIONS"]
            .includes(req.method)
    ) {
        return next();
    }

    const origin = req.get("Origin");

    const configuredURL =
        process.env.RESTAURANT_BASE_URL;

    if (
        !configuredURL ||
        !origin ||
        origin !== new URL(configuredURL).origin
    ) {

        return res.status(403).json({

            success: false,

            message: "Invalid request origin."

        });

    }

    next();

}


module.exports = {

    requireStaff,

    requireRole,

    requireSameOrigin

};
