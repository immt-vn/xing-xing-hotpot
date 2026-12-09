function isMissingOrderItemStatus(error, column = "oi.status") {
    return error.code === "ER_BAD_FIELD_ERROR" &&
        error.sqlMessage?.includes(`Unknown column '${column}'`);
}

async function executeOrderItemQuery(connection, sql, parameters) {
    try {
        return await connection.execute(sql, parameters);
    } catch (error) {
        if (!isMissingOrderItemStatus(error)) throw error;

        // Before the migration, no individual dishes can have been cancelled.
        const legacySql = sql
            .replaceAll("oi.status AS item_status", "NULL AS item_status")
            .replaceAll("oi.status <> 'cancelled'", "1 = 1");
        if (legacySql === sql) throw error;
        return connection.execute(legacySql, parameters);
    }
}

module.exports = { executeOrderItemQuery, isMissingOrderItemStatus };
