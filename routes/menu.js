
const drinkOptions = require("../utils/drink-options");
const express = require("express");
const pool = require("../db");

const router = express.Router();


// ============================================
// CONVERT DATABASE DATA TO FRONTEND FORMAT
// ============================================

function formatFood(row) {
    return {
        id: row.id,
        name: row.name,
        chineseName: row.chinese_name,
        category: row.category,
        price: Number(row.price),
        image: row.image,
        description: row.description,
        portion: row.portion,
        drinkOptions: drinkOptions(row),
        cookTime: row.cook_time,
        spicy: Boolean(row.spicy),
        vegetarian: Boolean(row.vegetarian),
        signature: Boolean(row.signature),
        requiresSoupSelection:
            Boolean(row.requires_soup_selection),
        available: Boolean(row.available)
    };
}


// ============================================
// GET ALL MENU ITEMS
// GET /api/menu
// ============================================

router.get("/", async (req, res) => {

    try {

        const [rows] = await pool.execute(`
            SELECT
                m.*,
                c.slug AS category
            FROM menu_items m
            JOIN categories c
                ON m.category_id = c.id
            WHERE m.available = TRUE
            ORDER BY c.display_order, m.id
        `);

        res.json({
            success: true,
            count: rows.length,
            data: rows.map(formatFood)
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load menu."
        });

    }

});


// ============================================
// GET ALL CATEGORIES
// GET /api/menu/categories
// ============================================

router.get("/categories", async (req, res) => {

    try {

        const [rows] = await pool.execute(`
            SELECT * FROM categories
            ORDER BY display_order
        `);

        res.json({
            success: true,
            data: rows
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load categories."
        });

    }

});


// ============================================
// GET SOUP BASE OPTIONS FOR DUO POT
// GET /api/menu/broths
// ============================================

router.get("/broths", async (req, res) => {

    try {

        const [rows] = await pool.execute(`
            SELECT
                m.*,
                c.slug AS category
            FROM menu_items m
            JOIN categories c
                ON m.category_id = c.id
            WHERE c.slug = 'broths'
                AND m.available = TRUE
                AND m.requires_soup_selection = FALSE
            ORDER BY m.id
        `);

        res.json({
            success: true,
            data: rows.map(formatFood)
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load soup bases."
        });

    }

});


// ============================================
// GET ONE MENU ITEM
// GET /api/menu/:id
// ============================================

router.get("/:id", async (req, res) => {

    try {

        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid menu item ID."
            });
        }

        const [rows] = await pool.execute(`
            SELECT
                m.*,
                c.slug AS category
            FROM menu_items m
            JOIN categories c
                ON m.category_id = c.id
            WHERE m.id = ?
                AND m.available = TRUE
        `, [id]);

        if (rows.length === 0) {

            return res.status(404).json({
                success: false,
                message: "Menu item not found."
            });

        }

        res.json({
            success: true,
            data: formatFood(rows[0])
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load menu item."
        });

    }

});


module.exports = router;
