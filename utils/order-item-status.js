// Store staff state alongside customization without changing the order_items schema.
const ORDER_ITEM_STATUS_PATH = "$._staffStatus";
const ORDER_ITEM_STATUS = `JSON_UNQUOTE(JSON_EXTRACT(oi.customization_json, '${ORDER_ITEM_STATUS_PATH}'))`;
const BILLABLE_ORDER_ITEM = `COALESCE(${ORDER_ITEM_STATUS}, 'pending') <> 'cancelled'`;
const ORDER_ITEM_CUSTOMIZATION = `NULLIF(JSON_REMOVE(oi.customization_json, '${ORDER_ITEM_STATUS_PATH}'), JSON_OBJECT())`;

function resolveOrderItemStatus(orderStatus, itemStatus) {
    if (orderStatus === "cancelled" || itemStatus === "cancelled") return "cancelled";
    if (orderStatus === "served" || itemStatus === "completed") return "completed";
    return "pending";
}

module.exports = {
    ORDER_ITEM_STATUS_PATH,
    ORDER_ITEM_STATUS,
    BILLABLE_ORDER_ITEM,
    ORDER_ITEM_CUSTOMIZATION,
    resolveOrderItemStatus
};
