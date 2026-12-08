<?php

function getDbConfig(): array
{
    return [
        'host' => getenv('SAKPORE_DB_HOST') ?: '127.0.0.1',
        'port' => getenv('SAKPORE_DB_PORT') ?: '3306',
        'name' => getenv('SAKPORE_DB_NAME') ?: 'sakpore_db',
        'user' => getenv('SAKPORE_DB_USER') ?: 'root',
        'pass' => getenv('SAKPORE_DB_PASS') !== false ? getenv('SAKPORE_DB_PASS') : '',
    ];
}

function getPdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    date_default_timezone_set('Asia/Jakarta');
    $cfg = getDbConfig();
    $rootDsn = "mysql:host={$cfg['host']};port={$cfg['port']};charset=utf8mb4";
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    $pdo = new PDO($rootDsn, $cfg['user'], $cfg['pass'], $options);
    $pdo->exec("SET time_zone = '+07:00'");
    $pdo->exec("CREATE DATABASE IF NOT EXISTS `{$cfg['name']}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo->exec("USE `{$cfg['name']}`");

    ensureSchemaAndSeed($pdo);
    return $pdo;
}

function ensureSchemaAndSeed(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    $schemaFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'schema.sql';
    $hasProductsTable = (bool) $pdo->query("SHOW TABLES LIKE 'products'")->fetchColumn();
    if (!$hasProductsTable && is_file($schemaFile)) {
        $sql = file_get_contents($schemaFile);
        $statements = array_filter(array_map('trim', explode(';', $sql)));
        foreach ($statements as $stmt) {
            if ($stmt === '' || stripos($stmt, 'CREATE DATABASE') === 0 || stripos($stmt, 'USE ') === 0) {
                continue;
            }
            $pdo->exec($stmt);
        }
    }

    $hasHeroCol = (bool) $pdo->query("SHOW COLUMNS FROM store_settings LIKE 'hero_banners_json'")->fetchColumn();
    if (!$hasHeroCol) {
        $pdo->exec('ALTER TABLE store_settings ADD COLUMN hero_banners_json LONGTEXT NULL AFTER courier_fee_pekalongan');
    }

    $isFreshInstall = ((int) $pdo->query('SELECT COUNT(*) FROM store_settings')->fetchColumn()) === 0;
    seedAdminsIfEmpty($pdo);
    seedSettingsIfEmpty($pdo);
    seedCouponsIfEmpty($pdo);
    if ($isFreshInstall) {
        seedProductsIfEmpty($pdo);
    }
}

function seedAdminsIfEmpty(PDO $pdo): void
{
    $count = (int) $pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
    if ($count > 0) {
        return;
    }

    $stmt = $pdo->prepare(
        'INSERT INTO admin_users (id, username, alias, name, role, password_hash) VALUES (?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        'adm-1',
        'admin@sakpore.sch.id',
        'admin',
        'Admin Business Center',
        'super_admin',
        password_hash('Sakpore@2026', PASSWORD_BCRYPT),
    ]);
    $stmt->execute([
        'adm-2',
        'kasir@sakpore.sch.id',
        'kasir',
        'Kasir Swalayan SMKN 2',
        'admin',
        password_hash('KasirSmk2#26', PASSWORD_BCRYPT),
    ]);
}

function seedSettingsIfEmpty(PDO $pdo): void
{
    $count = (int) $pdo->query('SELECT COUNT(*) FROM store_settings')->fetchColumn();
    if ($count > 0) {
        return;
    }

    $stmt = $pdo->prepare(
        'INSERT INTO store_settings (
            id, brand_name, full_name, school_name, acronym_meaning, tagline,
            address, phone, wa_admin, email, website, operating_hours,
            qris_enabled, qris_mode, base_static_qris, qris_merchant_name, qris_merchant_city,
            qris_nmid, qris_acquirer, qris_postal_code, qris_expiry_minutes, qris_static_image_url,
            cod_enabled, cod_max_order_total, cod_max_cash_nominal, courier_fee_pekalongan
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    $stmt->execute([
        1,
        'SAKPORE',
        'SAKPORE — Business Center & Swalayan SMKN 2 Pekalongan',
        'SMK Negeri 2 Pekalongan',
        'Spiritual • Aktual • Kompeten • Profesional • Orientasi Global • Revolusi Industri • Excellence',
        'Platform belanja resmi Teaching Factory & Swalayan SMK Negeri 2 Pekalongan. Menghubungkan produk swalayan, karya kreatif siswa, dan UMKM mitra Kota Pekalongan.',
        'Jl. Perintis Kemerdekaan No. 29, Kraton Kidul, Kec. Pekalongan Barat, Kota Pekalongan, Jawa Tengah 51191',
        '(0285) 423200',
        '6281252607608',
        'admin@smk2pekalongan.sch.id',
        'https://www.smk2pekalongan.sch.id',
        'Senin – Jumat: 07.00 – 15.30 WIB | Sabtu: 07.30 – 12.00 WIB',
        1,
        'DYNAMIC_EMV',
        '00020101021126610016ID.CO.SHOPEE.WWW01189360091800241576270208241576270303UBE51440014ID.CO.QRIS.WWW0215ID10266377936410303UBE5204481253033605802ID5910Zhar store6010PEKALONGAN61055111162070703A0163041111',
        'Zhar store',
        'PEKALONGAN',
        'ID1026637793641',
        'ID.CO.SHOPEE.WWW',
        '51111',
        15,
        null,
        1,
        1000000,
        5000000,
        5000,
    ]);
}

function seedCouponsIfEmpty(PDO $pdo): void
{
    $count = (int) $pdo->query('SELECT COUNT(*) FROM coupons')->fetchColumn();
    if ($count > 0) {
        return;
    }

    $stmt = $pdo->prepare(
        'INSERT INTO coupons (code, type, value, max_discount, min_order, label, active) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $defaults = [
        ['SAKPORE10', 'percent', 10, 15000, 15000, 'Diskon 10% (Maks. Rp15.000) min. belanja Rp15.000', 1],
        ['HEMAT5K', 'fixed', 5000, 5000, 25000, 'Potongan langsung Rp5.000 min. belanja Rp25.000', 1],
        ['SMK2HEBAT', 'percent', 15, 20000, 40000, 'Diskon Spesial Warga SMKN 2 Pekalongan 15% (min. Rp40.000)', 1],
    ];
    foreach ($defaults as $row) {
        $stmt->execute($row);
    }
}

function getDefaultProductsData(): array
{
    return [
        [
            'id' => 101,
            'name' => 'Es Teh Manis Sakpore Jumbo',
            'slug' => 'es-teh-manis-sakpore-jumbo',
            'sku' => 'SKP-MNM-001',
            'category' => 'minuman',
            'category_label' => 'Minuman',
            'price' => 4000,
            'is_flash_sale' => 1,
            'flash_sale_price' => 3000,
            'is_featured' => 1,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 48,
            'emoji' => '🧋',
            'badge_color' => '#014530',
            'description' => 'Teh racik khas kantin Swalayan Sakpore SMKN 2 Pekalongan dengan gula asli dan es batu kristal higienis. Segar untuk jam istirahat sekolah.',
            'variants' => [
                ['id' => 'v101-1', 'name' => 'Original Manis', 'price_delta' => 0, 'stock' => 30],
                ['id' => 'v101-2', 'name' => 'Less Sugar', 'price_delta' => 0, 'stock' => 12],
                ['id' => 'v101-3', 'name' => 'Tambah Lemon', 'price_delta' => 1000, 'stock' => 6],
            ],
        ],
        [
            'id' => 102,
            'name' => 'Nasi Megono Khas Pekalongan Bento',
            'slug' => 'nasi-megono-khas-pekalongan-bento',
            'sku' => 'SKP-MKN-002',
            'category' => 'makanan',
            'category_label' => 'Makanan',
            'price' => 10000,
            'is_flash_sale' => 1,
            'flash_sale_price' => 8500,
            'is_featured' => 1,
            'is_preorder' => 0,
            'is_mitra' => 1,
            'partner_name' => 'Unit Tata Boga & Kuliner PKK',
            'stock' => 25,
            'emoji' => '🍱',
            'badge_color' => '#E51F2C',
            'description' => 'Nasi megono nangka muda bumbu kecombrang khas Pekalongan lengkap dengan mendoan hangat dan sambal terasi dalam kemasan bento rapi.',
            'variants' => [
                ['id' => 'v102-1', 'name' => 'Biasa + Mendoan', 'price_delta' => 0, 'stock' => 15],
                ['id' => 'v102-2', 'name' => 'Komplit + Telur Balado', 'price_delta' => 3000, 'stock' => 10],
            ],
        ],
        [
            'id' => 103,
            'name' => 'Syal & Totebag Batik Tulis Siswa',
            'slug' => 'syal-totebag-batik-tulis-siswa',
            'sku' => 'SKP-BTK-003',
            'category' => 'batik-kriya',
            'category_label' => 'Batik & Kriya',
            'price' => 45000,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 1,
            'is_preorder' => 1,
            'is_mitra' => 1,
            'partner_name' => 'Kriya Kreatif Siswa SMKN 2',
            'stock' => 14,
            'emoji' => '👜',
            'badge_color' => '#014530',
            'description' => 'Totebag kanvas premium bermotif Batik Jlamprang Pekalongan hasil karya proyek P5 & kewirausahaan siswa. Cocok untuk aktivitas sekolah maupun hadiah.',
            'variants' => [
                ['id' => 'v103-1', 'name' => 'Motif Jlamprang Merah', 'price_delta' => 0, 'stock' => 8],
                ['id' => 'v103-2', 'name' => 'Motif Buketan Hijau', 'price_delta' => 0, 'stock' => 6],
            ],
        ],
        [
            'id' => 104,
            'name' => 'Es Tarik Malaka Susu Creamy',
            'slug' => 'es-tarik-malaka-susu-creamy',
            'sku' => 'SKP-MNM-004',
            'category' => 'minuman',
            'category_label' => 'Minuman',
            'price' => 6000,
            'is_flash_sale' => 1,
            'flash_sale_price' => 5000,
            'is_featured' => 1,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 32,
            'emoji' => '🥛',
            'badge_color' => '#014530',
            'description' => 'Minuman teh tarik creamy berpadu susu evaporasi pilihan dan gula aren cair. Dibuat fresh setiap hari di Business Center.',
            'variants' => [
                ['id' => 'v104-1', 'name' => 'Cup Reguler 14oz', 'price_delta' => 0, 'stock' => 20],
                ['id' => 'v104-2', 'name' => 'Cup Large 18oz', 'price_delta' => 2000, 'stock' => 12],
            ],
        ],
        [
            'id' => 105,
            'name' => 'Mie Cup Kari Spesial Seduh Hangat',
            'slug' => 'mie-cup-kari-spesial',
            'sku' => 'SKP-MKN-005',
            'category' => 'makanan',
            'category_label' => 'Makanan',
            'price' => 7000,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 40,
            'emoji' => '🍜',
            'badge_color' => '#E51F2C',
            'description' => 'Mie instan cup rasa kari spesial, dapat dipesan dalam kondisi diseduh air panas siap santap atau kemasan segel swalayan.',
            'variants' => [
                ['id' => 'v105-1', 'name' => 'Siap Santap (Diseduh)', 'price_delta' => 500, 'stock' => 20],
                ['id' => 'v105-2', 'name' => 'Kemasan Segel', 'price_delta' => 0, 'stock' => 20],
            ],
        ],
        [
            'id' => 106,
            'name' => 'Air Mineral Le Minerale 600ml',
            'slug' => 'air-mineral-600ml',
            'sku' => 'SKP-MNM-006',
            'category' => 'minuman',
            'category_label' => 'Minuman',
            'price' => 3500,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 96,
            'emoji' => '💧',
            'badge_color' => '#014530',
            'description' => 'Air mineral kemasan botol 600ml dingin maupun suhu ruang. Tersedia stok melimpah di Swalayan Sakpore.',
            'variants' => [
                ['id' => 'v106-1', 'name' => 'Dingin (Kulkas)', 'price_delta' => 0, 'stock' => 60],
                ['id' => 'v106-2', 'name' => 'Suhu Ruang', 'price_delta' => 0, 'stock' => 36],
            ],
        ],
        [
            'id' => 107,
            'name' => 'Paket Alat Tulis Ujian & Praktek',
            'slug' => 'paket-alat-tulis-ujian',
            'sku' => 'SKP-ATK-007',
            'category' => 'alat-tulis',
            'category_label' => 'Alat Tulis',
            'price' => 15000,
            'is_flash_sale' => 1,
            'flash_sale_price' => 12000,
            'is_featured' => 1,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 35,
            'emoji' => '✏️',
            'badge_color' => '#014530',
            'description' => 'Paket lengkap kebutuhan belajar siswa: 2 pulpen gel hitam, 1 pensil 2B, penghapus, penggaris 15cm, dan map bening.',
            'variants' => [],
        ],
        [
            'id' => 108,
            'name' => 'Keripik Tempe Kriuk UMKM Kraton',
            'slug' => 'keripik-tempe-kriuk-umkm',
            'sku' => 'SKP-SNK-008',
            'category' => 'snack',
            'category_label' => 'Snack',
            'price' => 6000,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 1,
            'is_preorder' => 0,
            'is_mitra' => 1,
            'partner_name' => 'UMKM Binaan Kraton Kidul',
            'stock' => 28,
            'emoji' => '🍘',
            'badge_color' => '#E51F2C',
            'description' => 'Keripik tempe renyah tipis berbalut tepung daun jeruk gurih produksi UMKM mitra sekitar SMKN 2 Pekalongan.',
            'variants' => [
                ['id' => 'v108-1', 'name' => 'Original Daun Jeruk', 'price_delta' => 0, 'stock' => 18],
                ['id' => 'v108-2', 'name' => 'Balado Pedas Manis', 'price_delta' => 500, 'stock' => 10],
            ],
        ],
        [
            'id' => 109,
            'name' => 'Jamu Beras Kencur & Kunyit Asam Botol',
            'slug' => 'jamu-beras-kencur-kunyit-asam',
            'sku' => 'SKP-MNM-009',
            'category' => 'minuman',
            'category_label' => 'Minuman',
            'price' => 8000,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 0,
            'is_mitra' => 1,
            'partner_name' => 'Kelompok PKK XI Pemasaran',
            'stock' => 18,
            'emoji' => '🍯',
            'badge_color' => '#014530',
            'description' => 'Minuman herbal tradisional segar tanpa pengawet dalam botol 250ml, produk unggulan wirausaha siswa PKK.',
            'variants' => [
                ['id' => 'v109-1', 'name' => 'Beras Kencur 250ml', 'price_delta' => 0, 'stock' => 10],
                ['id' => 'v109-2', 'name' => 'Kunyit Asam 250ml', 'price_delta' => 0, 'stock' => 8],
            ],
        ],
        [
            'id' => 110,
            'name' => 'Buku Tulis Sakpore 58 Lembar (Pack 5)',
            'slug' => 'buku-tulis-sakpore-pack-5',
            'sku' => 'SKP-ATK-010',
            'category' => 'alat-tulis',
            'category_label' => 'Alat Tulis',
            'price' => 18500,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 42,
            'emoji' => '📓',
            'badge_color' => '#014530',
            'description' => 'Paket 5 buku tulis sampul tebal 58 lembar kertas putih bersih, ekonomis untuk seluruh mata pelajaran.',
            'variants' => [],
        ],
        [
            'id' => 111,
            'name' => 'Snack Bantal Keju & Cokelat 19gr',
            'slug' => 'snack-bantal-keju-cokelat',
            'sku' => 'SKP-SNK-011',
            'category' => 'snack',
            'category_label' => 'Snack',
            'price' => 2000,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 75,
            'emoji' => '🧀',
            'badge_color' => '#E51F2C',
            'description' => 'Camilan renyah isi krim keju atau cokelat favorit siswa saat istirahat.',
            'variants' => [
                ['id' => 'v111-1', 'name' => 'Keju', 'price_delta' => 0, 'stock' => 45],
                ['id' => 'v111-2', 'name' => 'Cokelat', 'price_delta' => 0, 'stock' => 30],
            ],
        ],
        [
            'id' => 112,
            'name' => 'Gula Pasir Kemasan Swalayan 1 Kg',
            'slug' => 'gula-pasir-kemasan-1kg',
            'sku' => 'SKP-SMB-012',
            'category' => 'sembako',
            'category_label' => 'Sembako',
            'price' => 17500,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 0,
            'is_mitra' => 0,
            'partner_name' => null,
            'stock' => 20,
            'emoji' => '🛍️',
            'badge_color' => '#014530',
            'description' => 'Gula pasir kristal putih bersih kemasan 1 kg untuk kebutuhan rumah tangga guru, staf, maupun masyarakat sekitar.',
            'variants' => [],
        ],
        [
            'id' => 113,
            'name' => 'Gantungan Kunci Akrilik Maskot Sakpore',
            'slug' => 'gantungan-kunci-akrilik-sakpore',
            'sku' => 'SKP-BTK-013',
            'category' => 'batik-kriya',
            'category_label' => 'Batik & Kriya',
            'price' => 12000,
            'is_flash_sale' => 0,
            'flash_sale_price' => null,
            'is_featured' => 0,
            'is_preorder' => 1,
            'is_mitra' => 1,
            'partner_name' => 'Studio Desain Siswa SMKN 2',
            'stock' => 0,
            'emoji' => '🔑',
            'badge_color' => '#E51F2C',
            'description' => 'Merchandise eksklusif gantungan kunci akrilik dua sisi logo SAKPORE SMKN 2 Pekalongan (stok saat ini habis — segera restock).',
            'variants' => [],
        ],
    ];
}

function seedProductsIfEmpty(PDO $pdo, bool $forceReset = false): void
{
    if (!$forceReset) {
        $count = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
        if ($count > 0) {
            return;
        }
    } else {
        $pdo->exec('DELETE FROM product_variants');
        $pdo->exec('DELETE FROM products');
    }

    $insProd = $pdo->prepare(
        'INSERT INTO products (
            id, name, slug, sku, category, category_label, price,
            is_flash_sale, flash_sale_price, flash_sale_ends_offset_hours,
            is_featured, is_preorder, is_mitra, partner_name, stock,
            emoji, image_url, badge_color, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 5, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
    );
    $insVar = $pdo->prepare(
        'INSERT INTO product_variants (id, product_id, name, price_delta, stock) VALUES (?, ?, ?, ?, ?)'
    );

    foreach (getDefaultProductsData() as $p) {
        $insProd->execute([
            $p['id'],
            $p['name'],
            $p['slug'],
            $p['sku'],
            $p['category'],
            $p['category_label'],
            $p['price'],
            $p['is_flash_sale'],
            $p['flash_sale_price'],
            $p['is_featured'],
            $p['is_preorder'],
            $p['is_mitra'],
            $p['partner_name'],
            $p['stock'],
            $p['emoji'],
            $p['badge_color'],
            $p['description'],
        ]);
        foreach ($p['variants'] as $v) {
            $insVar->execute([$v['id'], $p['id'], $v['name'], $v['price_delta'], $v['stock']]);
        }
    }
}
