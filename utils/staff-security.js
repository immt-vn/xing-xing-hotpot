
const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);

const SCRYPT_OPTIONS = {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024
};


// ========================================
// 1. HASH STAFF PASSWORD
// ========================================

async function hashPassword(password) {

    if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128
    ) {

        throw new Error(
            "Password must contain 12–128 characters."
        );

    }

    const salt = crypto
        .randomBytes(16)
        .toString("hex");

    const hash = await scrypt(

        password,

        salt,

        64,

        SCRYPT_OPTIONS

    );

    return [
        "scrypt",
        salt,
        hash.toString("hex")
    ].join("$");

}


// ========================================
// 2. VERIFY STAFF PASSWORD
// ========================================

async function verifyPassword(
    password,
    storedPassword
) {

    if (
        typeof password !== "string" ||
        password.length > 128 ||
        typeof storedPassword !== "string"
    ) {
        return false;
    }

    const [algorithm, salt, storedHash] =
        storedPassword.split("$");

    if (
        algorithm !== "scrypt" ||
        !/^[a-f0-9]{32}$/.test(salt || "") ||
        !/^[a-f0-9]{128}$/.test(storedHash || "")
    ) {
        return false;
    }

    const calculatedHash = await scrypt(

        password,

        salt,

        64,

        SCRYPT_OPTIONS

    );

    const expectedHash = Buffer.from(
        storedHash,
        "hex"
    );

    return crypto.timingSafeEqual(

        calculatedHash,

        expectedHash

    );

}


// ========================================
// 3. GENERATE STAFF SESSION TOKEN
// ========================================

function generateStaffToken() {

    return crypto
        .randomBytes(32)
        .toString("hex");

}


// ========================================
// 4. HASH STAFF SESSION TOKEN
// ========================================

function hashStaffToken(token) {

    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

}


module.exports = {

    hashPassword,

    verifyPassword,

    generateStaffToken,

    hashStaffToken

};
