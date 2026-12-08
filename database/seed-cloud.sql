USE `xingxinghotpot_swingpetbe`;

START TRANSACTION;

INSERT INTO categories
(id, name, slug, display_order)
VALUES
(1, 'Soup Bases', 'broths', 1),
(2, 'Premium Meats', 'meat', 2),
(3, 'Seafood', 'seafood', 3),
(4, 'Vegetables', 'vegetables', 4),
(5, 'Noodles & Tofu', 'noodles', 5),
(6, 'Beverages', 'drinks', 6);

INSERT INTO restaurant_tables
(id, table_number, capacity)
VALUES
(1, 1, 8),
(2, 2, 8),
(3, 3, 8),
(4, 4, 8),
(5, 5, 8),
(6, 6, 8),
(7, 7, 8),
(8, 8, 8);


INSERT INTO menu_items (
    id,
    category_id,
    name,
    chinese_name,
    description,
    price,
    image,
    portion,
    cook_time,
    spicy,
    vegetarian,
    signature,
    requires_soup_selection,
    available
)
VALUES

(
    1, 1,
    'Duo Pot',
    '鸳鸯锅',
    'A divided hot pot with two soup bases of your choice.',
    159000,
    'duo.webp',
    '2 soup bases',
    NULL,
    FALSE, FALSE, TRUE, TRUE, TRUE
),

(
    2, 1,
    'Sichuan Mala Broth',
    '四川麻辣锅',
    'A bold broth infused with Sichuan peppercorns, dried chili and aromatic spices.',
    99000,
    'mala.webp',
    '1 pot',
    NULL,
    TRUE, FALSE, FALSE, FALSE, TRUE
),

(
    3, 1,
    'Mushroom Broth',
    '菌菇锅底',
    'A delicate vegetable-based broth with fragrant wild mushrooms.',
    89000,
    'mushroom-broth.webp',
    '1 pot',
    NULL,
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    4, 1,
    'Tomato Broth',
    '番茄锅底',
    'Naturally sweet and tangy tomato broth.',
    89000,
    'tomato.webp',
    '1 pot',
    NULL,
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    5, 1,
    'Chicken Broth',
    '金汤鸡锅',
    'A comforting chicken broth with a rich golden finish.',
    99000,
    'chicken-broth.webp',
    '1 pot',
    NULL,
    FALSE, FALSE, FALSE, FALSE, TRUE
),


(
    6, 2,
    'Premium Wagyu Beef',
    '精选和牛',
    'Delicately sliced beef with exceptional marbling.',
    199000,
    'wagyu.webp',
    '200g',
    '10–20 sec per slice',
    FALSE, FALSE, TRUE, FALSE, TRUE
),

(
    7, 2,
    'Sliced Beef Belly',
    '肥牛卷',
    'Tender beef slices with a balanced richness.',
    109000,
    'beef.webp',
    '200g',
    '15–30 sec per slice',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    8, 2,
    'Pork Belly',
    '五花肉',
    'Thinly sliced pork belly, ideal for hotpot.',
    89000,
    'pork.webp',
    '200g',
    '2–3 mins; cook through',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    9, 2,
    'Lamb Slices',
    '羊肉片',
    'Thinly sliced lamb.',
    129000,
    'lamb.webp',
    '200g',
    '30–60 sec; cook through',
    FALSE, FALSE, TRUE, FALSE, TRUE
),

(
    10, 2,
    'Beef Tripe',
    '毛肚',
    'Honeycomb beef tripe.',
    99000,
    'tripe.webp',
    '250g',
    '3–5 mins; cook through',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    11, 2,
    'Beef Tendon',
    '牛蹄筋',
    'Beef tendon is pre-braised until gelatinous, then sliced for the pot.',
    99000,
    'tendon.webp',
    '250g',
    '1–2 mins to heat through',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    12, 2,
    'Beef Meatballs',
    '牛肉丸',
    'Hand-beaten beef meatballs .',
    99000,
    'meatballs.webp',
    '250g',
    '4–6 mins; cook through',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    13, 2,
    'Chicken Slices',
    '鸡片',
    'Thinly sliced chicken breast.',
    89000,
    'chicken.webp',
    '250g',
    '3–5 mins',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    14, 3,
    'Fresh Shrimps',
    '鲜虾',
    'Succulent shrimps with a naturally sweet flavor.',
    109000,
    'shrimp.webp',
    '200g',
    '2 mins',
    FALSE, FALSE, TRUE, FALSE, TRUE
),

(
    15, 3,
    'Shrimp Paste Balls',
    '虾滑',
    'A smooth, spreadable paste made from fresh minced shrimp.',
    99000,
    'shrimpballs.webp',
    '200g',
    '3–5 mins; cook through',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    16, 3,
    'Fish Paste Balls',
    '鱼丸',
    'hand-beaten fish balls with herbs mixed in.',
    99000,
    'fishballs.webp',
    '200g',
    '3–5 mins; cook through',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    17, 3,
    'Fresh Squid',
    '鱿鱼',
    'Fresh squid with a delicate, tender texture.',
    109000,
    'squid.webp',
    '200g',
    '2 mins',
    FALSE, FALSE, FALSE, FALSE, TRUE
),

(
    18, 4,
    'Mushroom Platter',
    '菌菇拼盘',
    'An assortment of enoki, shiitake, shimeji and oyster mushrooms.',
    99000,
    'mushrooms.webp',
    '450g',
    '2–4 mins',
    FALSE, TRUE, TRUE, FALSE, TRUE
),

(
    19, 4,
    'Napa Cabbage',
    '白菜',
    'Mild, slightly sweet, and perfect for absorbing rich, spicy, or savory broths.',
    39000,
    'napa.webp',
    '200g',
    '1–2 mins',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    20, 4,
    'Lotus Root',
    '莲藕',
    ' Thin slices cook faster and stay crunchy.',
    39000,
    'lotus.webp',
    '200g',
    '3–5 mins, until tender',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    21, 4,
    'Corn on the Cob',
    '玉米 ',
    'Corn simmers slowly, sweetening the broth as it cooks while becoming tender and infused with surrounding flavors.',
    39000,
    'corn.webp',
    '200g',
    '6–8 mins, until tender',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    22, 5,
    'Silken Tofu',
    '嫩豆腐',
    'Soft tofu that absorbs the richness of your broth.',
    39000,
    'tofu.webp',
    '200g',
    '2 mins to heat through',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    23, 5,
    'Tofu Skin Rolls',
    '豆腐皮',
    'Dried and rolled, it has a delicate, slightly chewy texture and a mild, sweet soy flavor.',
    39000,
    'skin.webp',
    '200g',
    '2–3 mins, until tender',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    24, 5,
    'Hand-pulled Noodles',
    '手工拉面',
    'Traditional wheat noodles with a satisfying texture.',
    49000,
    'noodles.webp',
    '150g',
    '2 mins, until tender',
    FALSE, TRUE, TRUE, FALSE, TRUE
),

(
    25, 5,
    'Sweet Potato Noodles',
    '红薯粉',
    'Thick, dark brown noodles made from sweet potato starch — chewy, translucent when cooked.',
    39000,
    'potato_noodles.webp',
    '150g',
    '4 mins, until tender',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    26, 5,
    'Glass Noodles',
    '粉丝',
    'Made from mung bean starch, glass noodles are transparent when dry and turn a beautiful translucent when cooked.',
    39000,
    'glass.webp',
    '150g',
    '4 mins, until tender',
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    27, 6,
    'Soft Drinks',
    '软饮料',
    'Pepsi, Coke, Sprite and Fanta.',
    19000,
    'soft-drink.webp',
    '1 can',
    NULL,
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    28, 6,
    'Sour Plum Juice',
    '酸梅汤',
    'A refreshing traditional Chinese sweet and sour drink.',
    49000,
    'plum-juice.webp',
    '350ml',
    NULL,
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    29, 6,
    'Lemon Tea',
    '檸檬茶',
    'A refreshing tea beverage flavored with lemon.',
    49000,
    'lemon.webp',
    '350ml',
    NULL,
    FALSE, TRUE, FALSE, FALSE, TRUE
),

(
    30, 6,
    'Milk Tea',
    '奶茶',
    'A cold drink made with tea and sweetened milk with tapioca balls',
    59000,
    'milk.webp',
    '350ml',
    NULL,
    FALSE, FALSE, FALSE, FALSE, TRUE
);
COMMIT;


SELECT
    (SELECT COUNT(*) FROM categories)
        AS total_categories,

    (SELECT COUNT(*) FROM menu_items)
        AS total_menu_items,

    (SELECT COUNT(*) FROM restaurant_tables)
        AS total_restaurant_tables;
