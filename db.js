require("dotenv").config();

const mysql = require("mysql2/promise");

const useSSL = process.env.DB_SSL === "true";

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,

    charset: "utf8mb4",

    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 2),
    queueLimit: 0,
    connectTimeout: 10000,

    ssl: useSSL
        ? {
            rejectUnauthorized: true,
            verifyIdentity: true,

            ...(process.env.DB_SSL_CA
                ? {
                    ca: process.env.DB_SSL_CA.replace(
                        /\\n/g,
                        "\n"
                    )
                }
                : {})
        }
        : undefined
});

module.exports = pool;