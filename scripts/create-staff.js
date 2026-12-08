
require("dotenv").config();

const readline = require("readline");
const { Writable } = require("stream");

const pool = require("../db");

const {
    hashPassword
} = require("../utils/staff-security");


// ========================================
// PRIVATE TERMINAL INPUT
// ========================================

let hideOutput = false;

const output = new Writable({

    write(chunk, encoding, callback) {

        if (!hideOutput) {

            process.stdout.write(chunk);

        }

        callback();

    }

});

const rl = readline.createInterface({

    input: process.stdin,

    output,

    terminal: true

});


function ask(question, hidden = false) {

    return new Promise(resolve => {

        if (hidden) {

            process.stdout.write(question);

            hideOutput = true;

            rl.question("", answer => {

                hideOutput = false;

                process.stdout.write("\n");

                resolve(answer);

            });

        } else {

            rl.question(question, resolve);

        }

    });

}


// ========================================
// CREATE STAFF ACCOUNT
// ========================================

async function main() {

    try {

        console.log(
            "\n=== XING XING STAFF ACCOUNT ===\n"
        );

        const username = (
            await ask("Username: ")
        ).trim().toLowerCase();

        const fullName = (
            await ask("Full name: ")
        ).trim();

        const role = (
            await ask("Role (staff/manager): ")
        ).trim().toLowerCase();

        const password = await ask(
            "Password (hidden): ",
            true
        );

        const confirmation = await ask(
            "Confirm password (hidden): ",
            true
        );


        // Validate account information

        if (!/^[a-z0-9_.-]{3,50}$/.test(username)) {

            throw new Error(
                "Invalid username."
            );

        }

        if (
            !fullName ||
            fullName.length > 100
        ) {

            throw new Error(
                "Invalid full name."
            );

        }

        if (!["staff", "manager"].includes(role)) {

            throw new Error(
                "Invalid staff role."
            );

        }

        if (password !== confirmation) {

            throw new Error(
                "Passwords do not match."
            );

        }


        // Protect password

        const passwordHash =
            await hashPassword(password);


        // Insert staff account

        const [result] = await pool.execute(`
            INSERT INTO staff_accounts (

                username,

                password_hash,

                full_name,

                role

            )

            VALUES (?, ?, ?, ?)

        `, [

            username,

            passwordHash,

            fullName,

            role

        ]);


        console.log(
            "\nStaff account created successfully!"
        );

        console.log(
            `Staff ID : ${result.insertId}`
        );

        console.log(
            `Username : ${username}`
        );

        console.log(
            `Full name: ${fullName}`
        );

        console.log(
            `Role     : ${role}`
        );

    } catch (error) {

        if (error.code === "ER_DUP_ENTRY") {

            console.error(
                "This username already exists."
            );

        } else {

            console.error(error.message);

        }

        process.exitCode = 1;

    } finally {

        rl.close();

        await pool.end();

    }

}

main();
