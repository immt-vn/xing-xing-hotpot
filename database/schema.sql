
CREATE DATABASE IF NOT EXISTS xing_xing_hotpot
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE xing_xing_hotpot;

-- 1. Food categories
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) NOT NULL UNIQUE,
    display_order INT DEFAULT 0
);

-- 2. Menu items
CREATE TABLE IF NOT EXISTS menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT NOT NULL,
    name VARCHAR(150) NOT NULL,
    chinese_name VARCHAR(100),
    description TEXT,
    price INT UNSIGNED NOT NULL,
    image VARCHAR(255),
    portion VARCHAR(50),
    spicy BOOLEAN DEFAULT FALSE,
    vegetarian BOOLEAN DEFAULT FALSE,
    signature BOOLEAN DEFAULT FALSE,
    cook_time VARCHAR(100) DEFAULT NULL,
    requires_soup_selection BOOLEAN DEFAULT FALSE,
    available BOOLEAN DEFAULT TRUE,

    FOREIGN KEY (category_id)
        REFERENCES categories(id)
);

-- 3. Restaurant tables
CREATE TABLE IF NOT EXISTS restaurant_tables (
    id INT AUTO_INCREMENT PRIMARY KEY,
    table_number INT NOT NULL UNIQUE,
    capacity INT UNSIGNED NOT NULL
);

-- 4. Temporary table access codes
CREATE TABLE IF NOT EXISTS table_access_codes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    table_id INT NOT NULL UNIQUE,
    code_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    failed_attempts INT UNSIGNED DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (table_id)
        REFERENCES restaurant_tables(id)
);

-- 5. Dining sessions
CREATE TABLE IF NOT EXISTS dining_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,

    table_id INT NOT NULL,

    token VARCHAR(64) NOT NULL UNIQUE,

    status ENUM(
        'active',
        'completed',
        'cancelled'
    ) DEFAULT 'active',

    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    closed_at TIMESTAMP NULL,
    expires_at DATETIME DEFAULT NULL,

    last_activity_at DATETIME
        DEFAULT CURRENT_TIMESTAMP,
    
    active_table_id INT GENERATED ALWAYS AS (
        CASE
            WHEN status = 'active' THEN table_id
            ELSE NULL
        END
    ) STORED,

    UNIQUE KEY uq_active_table (active_table_id),

    FOREIGN KEY (table_id)
        REFERENCES restaurant_tables(id)
    
    
);

-- 6. Orders
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    status ENUM(
        'submitted',
        'preparing',
        'served',
        'cancelled'
    ) DEFAULT 'submitted',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    idempotency_key VARCHAR(36) DEFAULT NULL,

    request_hash CHAR(64) DEFAULT NULL,

    UNIQUE KEY uq_session_order_request (
        session_id,
        idempotency_key
    ),
    FOREIGN KEY (session_id)
        REFERENCES dining_sessions(id)
);

-- 7. Order items
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    menu_item_id INT NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    unit_price INT UNSIGNED NOT NULL,
    customization_json JSON,

    CHECK (quantity > 0),

    FOREIGN KEY (order_id)
        REFERENCES orders(id),

    FOREIGN KEY (menu_item_id)
        REFERENCES menu_items(id)
);

-- 8. Simulated payments
CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    amount INT UNSIGNED NOT NULL,

    method ENUM(
        'mock_qr',
        'mock_card',
        'mock_cash'
    ) NOT NULL,

    status ENUM(
        'pending',
        'success',
        'failed'
    ) DEFAULT 'pending',

    transaction_reference VARCHAR(100) UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (session_id)
        REFERENCES dining_sessions(id)
);

-- 9. Sauce bar ingredients
CREATE TABLE IF NOT EXISTS sauce_ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    category VARCHAR(50),
    image VARCHAR(255),
    allergens VARCHAR(255),
    available BOOLEAN DEFAULT TRUE
);

-- 10. Recommended sauce recipes
CREATE TABLE IF NOT EXISTS sauce_recipes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    chinese_name VARCHAR(100),
    description TEXT,
    flavor_profile VARCHAR(100),
    recommended_pairing VARCHAR(255),
    image VARCHAR(255)
);

-- 11. Ingredients in each recipe
CREATE TABLE IF NOT EXISTS sauce_recipe_items (
    recipe_id INT NOT NULL,
    ingredient_id INT NOT NULL,
    quantity DECIMAL(5,2) NOT NULL,
    unit VARCHAR(20) DEFAULT 'tsp',

    PRIMARY KEY (recipe_id, ingredient_id),

    CHECK (quantity > 0),

    FOREIGN KEY (recipe_id)
        REFERENCES sauce_recipes(id),

    FOREIGN KEY (ingredient_id)
        REFERENCES sauce_ingredients(id)
);

-- 12. Staff accounts
CREATE TABLE IF NOT EXISTS staff_accounts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role ENUM('staff', 'manager') NOT NULL DEFAULT 'staff',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    last_login_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 13. Staff login sessions
CREATE TABLE IF NOT EXISTS staff_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_staff_sessions_expiry (expires_at),
    FOREIGN KEY (staff_id)
        REFERENCES staff_accounts(id)
        ON DELETE CASCADE
);

USE xing_xing_hotpot;

CREATE TABLE IF NOT EXISTS staff_requests (

    id INT AUTO_INCREMENT PRIMARY KEY,

    session_id INT NOT NULL,

    request_type ENUM(
        'general',
        'broth',
        'water',
        'utensils',
        'cleaning',
        'other'
    ) NOT NULL,

    note VARCHAR(200) DEFAULT NULL,

    status ENUM(
        'pending',
        'acknowledged',
        'completed',
        'cancelled'
    ) NOT NULL DEFAULT 'pending',

    assigned_staff_id INT DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    acknowledged_at DATETIME DEFAULT NULL,

    completed_at DATETIME DEFAULT NULL,

    INDEX idx_request_status (status, created_at),

    INDEX idx_request_session (session_id, status),

    FOREIGN KEY (session_id)
        REFERENCES dining_sessions(id),

    FOREIGN KEY (assigned_staff_id)
        REFERENCES staff_accounts(id)
        ON DELETE SET NULL

);