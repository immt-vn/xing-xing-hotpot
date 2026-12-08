
const pool = require("./db");

async function testDatabase() {

    try {

        await pool.execute("SELECT 1");

        console.log("MySQL connected successfully!");

        const [rows] = await pool.execute(
            "SELECT COUNT(*) AS total FROM menu_items"
        );

        console.log("Total menu items:", rows[0].total);

        const [recipes] = await pool.execute(
            "SELECT COUNT(*) AS total FROM sauce_recipes"
        );

        console.log("Total sauce recipes:", recipes[0].total);

    } catch (error) {

        console.error("Database connection failed:");
        console.error(error.message);
        process.exitCode = 1;

    } finally {

        await pool.end();

    }

}

testDatabase();
