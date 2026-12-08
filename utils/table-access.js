const crypto = require("crypto");


// ========================================
// GENERATE RANDOM SIX-DIGIT ACCESS CODE
// ========================================

function generateAccessCode() {

    return crypto
        .randomInt(0, 1000000)
        .toString()
        .padStart(6, "0");

}


// ========================================
// PROTECT ACCESS CODE
// ========================================

function hashAccessCode(tableId, code) {

    const secret =
        process.env.TABLE_ACCESS_SECRET;

    if (
        !secret ||
        !/^[a-f0-9]{64}$/i.test(secret)
    ) {

        throw new Error(
            "TABLE_ACCESS_SECRET must be a " +
            "64-character hexadecimal secret."
        );

    }

    return crypto
        .createHmac(
            "sha256",
            Buffer.from(secret, "hex")
        )
        .update(`${tableId}:${code}`)
        .digest("hex");

}


// ========================================
// VERIFY ACCESS CODE
// ========================================

function verifyAccessCode(
    tableId,
    code,
    storedHash
) {

    if (
        typeof code !== "string" ||
        !/^\d{6}$/.test(code)
    ) {

        return false;

    }

    if (
        typeof storedHash !== "string" ||
        !/^[a-f0-9]{64}$/i.test(storedHash)
    ) {

        return false;

    }

    const actualHash = Buffer.from(
        hashAccessCode(tableId, code),
        "hex"
    );

    const expectedHash = Buffer.from(
        storedHash,
        "hex"
    );

    return crypto.timingSafeEqual(
        actualHash,
        expectedHash
    );

}


module.exports = {

    generateAccessCode,

    hashAccessCode,

    verifyAccessCode

};