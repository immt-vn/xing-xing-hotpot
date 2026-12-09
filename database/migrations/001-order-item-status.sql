ALTER TABLE order_items
    ADD COLUMN status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending';

UPDATE order_items oi
JOIN orders o ON o.id = oi.order_id
SET oi.status = 'completed'
WHERE o.status = 'served' AND oi.status = 'pending';
