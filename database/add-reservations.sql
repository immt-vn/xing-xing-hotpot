CREATE TABLE IF NOT EXISTS reservations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    guest_name VARCHAR(100) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    party_size TINYINT UNSIGNED NOT NULL,
    reserved_for DATETIME NOT NULL,
    completed_at DATETIME DEFAULT NULL,
    INDEX reservations_by_visit (reserved_for, id)
) DEFAULT CHARSET=utf8mb4;
