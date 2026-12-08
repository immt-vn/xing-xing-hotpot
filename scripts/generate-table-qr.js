
require("dotenv").config();

const QRCode = require("qrcode");
const path = require("path");
const fs = require("fs/promises");
const pool = require("../db");

async function main() {

    try {

        const baseURL =
            process.env.RESTAURANT_BASE_URL;

        if (!baseURL) {
            throw new Error(
                "RESTAURANT_BASE_URL is missing in .env"
            );
        }

        const base = new URL(baseURL);

        if (!["http:", "https:"].includes(base.protocol)) {
            throw new Error("Invalid restaurant URL.");
        }

        const outputFolder = path.join(
            __dirname,
            "../public/assets/qr-codes"
        );

        await fs.mkdir(outputFolder, {
            recursive: true
        });

        const [tables] = await pool.execute(`
            SELECT id, table_number
            FROM restaurant_tables
            ORDER BY table_number
        `);

        for (const table of tables) {

            const tableLabel = String(
                table.table_number
            ).padStart(2, "0");

            const url = new URL("/", base);

            url.searchParams.set(
                "table",
                String(table.table_number)
            );

            const filePath = path.join(
                outputFolder,
                `table-${tableLabel}.png`
            );

            await QRCode.toFile(
                filePath,
                url.toString(),
                {
                    width: 600,
                    margin: 4,
                    errorCorrectionLevel: "H",

                    color: {
                        dark: "#501318",
                        light: "#FFFFFF"
                    }
                }
            );

            console.log(
                `Table ${tableLabel}: ${url}`
            );

        }

        console.log(
            `Successfully generated ${tables.length} QR codes.`
        );

    } catch (error) {

        console.error(
            "QR generation failed:",
            error.message
        );

        process.exitCode = 1;

    } finally {

        await pool.end();

    }

}

main();
