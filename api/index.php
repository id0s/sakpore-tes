<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/helpers.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$route = preg_replace('#^/api#', '', $path) ?: '/';

try {
    $pdo = getPdo();
} catch (Throwable $e) {
    jsonResponse(['ok' => false, 'message' => 'Koneksi database MySQL gagal: ' . $e->getMessage()], 500);
}

function fetchProductsWithVariants(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM products ORDER BY id DESC')->fetchAll();
    $varRows = $pdo->query('SELECT * FROM product_variants')->fetchAll();
    $varByProduct = [];
    foreach ($varRows as $v) {
        $varByProduct[(int) $v['product_id']][] = [
            'id' => $v['id'],
            'name' => $v['name'],
            'priceDelta' => (int) $v['price_delta'],
            'stock' => (int) $v['stock'],
        ];
    }

    return array_map(function ($p) use ($varByProduct) {
        $pid = (int) $p['id'];
        return [
            'id' => $pid,
            'name' => $p['name'],
            'slug' => $p['slug'],
            'sku' => $p['sku'],
            'category' => $p['category'],
            'categoryLabel' => $p['category_label'],
            'price' => (int) $p['price'],
            'isFlashSale' => (bool) $p['is_flash_sale'],
            'flashSalePrice' => $p['flash_sale_price'] !== null ? (int) $p['flash_sale_price'] : null,
            'flashSaleEndsOffsetHours' => (int) $p['flash_sale_ends_offset_hours'],
            'isFeatured' => (bool) $p['is_featured'],
            'isPreorder' => (bool) $p['is_preorder'],
            'isMitra' => (bool) $p['is_mitra'],
            'partnerName' => $p['partner_name'],
            'stock' => (int) $p['stock'],
            'emoji' => $p['emoji'],
            'imageUrl' => $p['image_url'],
            'badgeColor' => $p['badge_color'],
            'description' => $p['description'],
            'variants' => $varByProduct[$pid] ?? [],
        ];
    }, $rows);
}

function fetchSettingsFormatted(PDO $pdo): array
{
    $s = $pdo->query('SELECT * FROM store_settings WHERE id = 1')->fetch();
    return [
        'brandName' => $s['brand_name'],
        'fullName' => $s['full_name'],
        'schoolName' => $s['school_name'],
        'acronymMeaning' => $s['acronym_meaning'],
        'tagline' => $s['tagline'],
        'address' => $s['address'],
        'phone' => $s['phone'],
        'waAdmin' => $s['wa_admin'],
        'email' => $s['email'],
        'website' => $s['website'],
        'operatingHours' => $s['operating_hours'],
        'qris' => [
            'enabled' => (bool) $s['qris_enabled'],
            'mode' => $s['qris_mode'],
            'baseStaticQris' => $s['base_static_qris'],
            'merchantName' => $s['qris_merchant_name'],
            'merchantCity' => $s['qris_merchant_city'],
            'nmid' => $s['qris_nmid'],
            'acquirer' => $s['qris_acquirer'],
            'postalCode' => $s['qris_postal_code'],
            'expiryMinutes' => (int) $s['qris_expiry_minutes'],
            'staticImageUrl' => $s['qris_static_image_url'],
        ],
        'cod' => [
            'enabled' => (bool) $s['cod_enabled'],
            'maxOrderTotal' => (int) $s['cod_max_order_total'],
            'maxCashNominal' => (int) $s['cod_max_cash_nominal'],
            'courierFeePekalongan' => (int) $s['courier_fee_pekalongan'],
            'freeDeliveryInSchool' => 0,
        ],
        'heroBanners' => !empty($s['hero_banners_json'])
            ? (json_decode($s['hero_banners_json'], true) ?: null)
            : null,
    ];
}

function fetchCouponsFormatted(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM coupons ORDER BY created_at DESC')->fetchAll();
    return array_map(function ($c) {
        return [
            'code' => $c['code'],
            'type' => $c['type'],
            'value' => (int) $c['value'],
            'maxDiscount' => (int) $c['max_discount'],
            'minOrder' => (int) $c['min_order'],
            'label' => $c['label'],
            'active' => (bool) $c['active'],
        ];
    }, $rows);
}

function formatOrderRow(array $ord, array $items): array
{
    return [
        'orderCode' => $ord['order_code'],
        'createdAt' => gmdate('c', strtotime($ord['created_at'])),
        'updatedAt' => gmdate('c', strtotime($ord['updated_at'])),
        'status' => $ord['status'],
        'paymentStatus' => $ord['payment_status'],
        'customerName' => $ord['customer_name'],
        'customerPhone' => $ord['customer_phone'],
        'fulfillmentType' => $ord['fulfillment_type'],
        'fulfillmentLabel' => $ord['fulfillment_label'],
        'destinationDetail' => $ord['destination_detail'],
        'customerNotes' => $ord['customer_notes'],
        'paymentMethod' => $ord['payment_method'],
        'paymentMethodLabel' => $ord['payment_method_label'],
        'cashNominal' => $ord['cash_nominal'] !== null ? (int) $ord['cash_nominal'] : null,
        'changeAmount' => (int) $ord['change_amount'],
        'qrisPayload' => $ord['qris_payload'],
        'qrisRefCode' => $ord['qris_ref_code'],
        'qrisProofDataUrl' => $ord['qris_proof_data_url'],
        'couponCode' => $ord['coupon_code'],
        'subtotal' => (int) $ord['subtotal'],
        'discountAmount' => (int) $ord['discount_amount'],
        'shippingFee' => (int) $ord['shipping_fee'],
        'totalAmount' => (int) $ord['total_amount'],
        'cancelReason' => $ord['cancel_reason'],
        'timeline' => json_decode($ord['timeline_json'] ?: '[]', true) ?: [],
        'items' => array_map(fn ($it) => [
            'productId' => (int) $it['product_id'],
            'variantId' => $it['variant_id'],
            'name' => $it['name'],
            'variantName' => $it['variant_name'],
            'emoji' => $it['emoji'],
            'unitPrice' => (int) $it['unit_price'],
            'quantity' => (int) $it['quantity'],
        ], $items),
    ];
}

// ==========================================
// ROUTER DISPATCH
// ==========================================
if ($method === 'GET' && $route === '/health') {
    $dbVer = $pdo->query('SELECT VERSION()')->fetchColumn();
    jsonResponse(['ok' => true, 'database' => 'sakpore_db', 'engine' => $dbVer]);
}

if ($method === 'GET' && $route === '/bootstrap') {
    jsonResponse([
        'ok' => true,
        'products' => fetchProductsWithVariants($pdo),
        'settings' => fetchSettingsFormatted($pdo),
        'coupons' => fetchCouponsFormatted($pdo),
    ]);
}

// ==========================================
// AUTH ENDPOINTS
// ==========================================
if ($method === 'POST' && $route === '/auth/login') {
    $body = readJsonBody();
    $username = strtolower(cleanText($body['username'] ?? ''));
    $password = (string) ($body['password'] ?? '');
    $attemptKey = 'login:' . ($_SERVER['REMOTE_ADDR'] ?? 'local');
    $nowMs = (int) round(microtime(true) * 1000);

    $lockStmt = $pdo->prepare('SELECT * FROM admin_login_attempts WHERE attempt_key = ?');
    $lockStmt->execute([$attemptKey]);
    $lockRow = $lockStmt->fetch();
    if ($lockRow && (int) $lockRow['locked_until'] > $nowMs) {
        $waitSec = (int) ceil(((int) $lockRow['locked_until'] - $nowMs) / 1000);
        jsonResponse([
            'ok' => false,
            'locked' => true,
            'lockedUntil' => (int) $lockRow['locked_until'],
            'message' => "Terlalu banyak percobaan gagal. Coba lagi dalam {$waitSec} detik.",
        ], 429);
    }

    if (strlen($username) < 3 || strlen($password) < 6) {
        jsonResponse(['ok' => false, 'message' => 'Username dan password wajib diisi.'], 422);
    }

    $uStmt = $pdo->prepare('SELECT * FROM admin_users WHERE username = ? OR alias = ? LIMIT 1');
    $uStmt->execute([$username, $username]);
    $user = $uStmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        $fails = ($lockRow ? (int) $lockRow['failed_attempts'] : 0) + 1;
        if ($fails >= 5) {
            $lockedUntil = $nowMs + 60000;
            $pdo->prepare(
                'INSERT INTO admin_login_attempts (attempt_key, failed_attempts, locked_until)
                 VALUES (?, 0, ?) ON DUPLICATE KEY UPDATE failed_attempts = 0, locked_until = VALUES(locked_until)'
            )->execute([$attemptKey, $lockedUntil]);
            jsonResponse([
                'ok' => false,
                'locked' => true,
                'lockedUntil' => $lockedUntil,
                'message' => 'Terlalu banyak percobaan gagal (5×). Login dikunci selama 60 detik.',
            ], 429);
        }
        $pdo->prepare(
            'INSERT INTO admin_login_attempts (attempt_key, failed_attempts, locked_until)
             VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE failed_attempts = VALUES(failed_attempts), locked_until = 0'
        )->execute([$attemptKey, $fails]);
        $rem = 5 - $fails;
        jsonResponse([
            'ok' => false,
            'failedAttempts' => $fails,
            'message' => "Username atau password admin tidak sesuai (sisa {$rem} percobaan).",
        ], 401);
    }

    $pdo->prepare('DELETE FROM admin_login_attempts WHERE attempt_key = ?')->execute([$attemptKey]);
    $token = bin2hex(random_bytes(24));
    $expiresAtTs = time() + 4 * 3600;

    $pdo->prepare('INSERT INTO admin_sessions (token, admin_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 4 HOUR))')
        ->execute([$token, $user['id']]);

    jsonResponse([
        'ok' => true,
        'message' => "Selamat datang, {$user['name']}!",
        'session' => [
            'id' => $user['id'],
            'username' => $user['username'],
            'name' => $user['name'],
            'role' => $user['role'],
            'token' => $token,
            'issuedAt' => $nowMs,
            'expiresAt' => $expiresAtTs * 1000,
        ],
    ]);
}

if ($method === 'GET' && $route === '/auth/me') {
    $admin = requireAdmin($pdo);
    jsonResponse(['ok' => true, 'admin' => $admin]);
}

if ($method === 'POST' && $route === '/auth/logout') {
    $token = getBearerToken();
    if ($token) {
        $pdo->prepare('DELETE FROM admin_sessions WHERE token = ?')->execute([$token]);
    }
    jsonResponse(['ok' => true]);
}

if ($method === 'POST' && $route === '/auth/change-password') {
    $admin = requireAdmin($pdo);
    $body = readJsonBody();
    $current = (string) ($body['currentPassword'] ?? '');
    $next = (string) ($body['newPassword'] ?? '');
    $confirm = (string) ($body['confirmPassword'] ?? '');

    if ($next !== $confirm || !preg_match('/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/', $next)) {
        jsonResponse(['ok' => false, 'message' => 'Password baru minimal 8 karakter (huruf besar, kecil, & angka).'], 422);
    }

    $uStmt = $pdo->prepare('SELECT * FROM admin_users WHERE id = ?');
    $uStmt->execute([$admin['id']]);
    $user = $uStmt->fetch();
    if (!$user || !password_verify($current, $user['password_hash'])) {
        jsonResponse(['ok' => false, 'errors' => ['currentPassword' => 'Password saat ini salah.'], 'message' => 'Password saat ini tidak sesuai.'], 422);
    }

    $pdo->prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?')
        ->execute([password_hash($next, PASSWORD_BCRYPT), $admin['id']]);
    jsonResponse(['ok' => true, 'message' => 'Password admin berhasil diperbarui di MySQL.']);
}

// ==========================================
// ADMIN PRODUCTS, SETTINGS & COUPONS
// ==========================================
if ($method === 'POST' && $route === '/admin/products') {
    requireAdmin($pdo);
    $b = readJsonBody();
    $name = cleanText($b['name'] ?? '');
    $sku = strtoupper(cleanText($b['sku'] ?? ''));
    $category = cleanText($b['category'] ?? 'makanan');
    $price = (int) ($b['price'] ?? 0);
    $isFlash = !empty($b['isFlashSale']) ? 1 : 0;
    $flashPrice = $isFlash && isset($b['flashSalePrice']) ? (int) $b['flashSalePrice'] : null;
    $variants = is_array($b['variants'] ?? null) ? $b['variants'] : [];
    $stock = count($variants) > 0
        ? array_sum(array_map(fn ($v) => max(0, (int) ($v['stock'] ?? 0)), $variants))
        : max(0, (int) ($b['stock'] ?? 0));

    if (strlen($name) < 3 || $price < 500 || !$sku) {
        jsonResponse(['ok' => false, 'message' => 'Nama, SKU, dan harga produk tidak valid.'], 422);
    }
    if ($isFlash && ($flashPrice === null || $flashPrice >= $price)) {
        jsonResponse(['ok' => false, 'message' => 'Harga promo harus lebih rendah dari harga normal.'], 422);
    }

    $dup = $pdo->prepare('SELECT id FROM products WHERE sku = ?');
    $dup->execute([$sku]);
    if ($dup->fetchColumn()) {
        jsonResponse(['ok' => false, 'errors' => ['sku' => "SKU \"{$sku}\" sudah terdaftar."], 'message' => "SKU \"{$sku}\" sudah terdaftar."], 422);
    }

    $slug = slugifyText($name) . '-' . substr((string) time(), -4);
    $imageUrl = persistImageIfDataUrl($b['imageUrl'] ?? null, 'prod');
    $isMitra = !empty($b['isMitra']) ? 1 : 0;
    $partnerName = $isMitra ? cleanText($b['partnerName'] ?? '') : null;

    $stmt = $pdo->prepare(
        'INSERT INTO products (
            name, slug, sku, category, category_label, price,
            is_flash_sale, flash_sale_price, is_featured, is_preorder, is_mitra, partner_name,
            stock, emoji, image_url, badge_color, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $name,
        $slug,
        $sku,
        $category,
        categoryLabelFor($category),
        $price,
        $isFlash,
        $flashPrice,
        !empty($b['isFeatured']) ? 1 : 0,
        !empty($b['isPreorder']) ? 1 : 0,
        $isMitra,
        $partnerName,
        $stock,
        cleanText($b['emoji'] ?? '🛍️') ?: '🛍️',
        $imageUrl,
        $isMitra ? '#E51F2C' : '#014530',
        cleanText($b['description'] ?? ''),
    ]);
    $newId = (int) $pdo->lastInsertId();

    $insVar = $pdo->prepare('INSERT INTO product_variants (id, product_id, name, price_delta, stock) VALUES (?, ?, ?, ?, ?)');
    foreach ($variants as $v) {
        $insVar->execute([
            cleanText($v['id'] ?? ('var-' . bin2hex(random_bytes(3)))),
            $newId,
            cleanText($v['name'] ?? 'Varian'),
            max(0, (int) ($v['priceDelta'] ?? 0)),
            max(0, (int) ($v['stock'] ?? 0)),
        ]);
    }

    jsonResponse(['ok' => true, 'id' => $newId, 'products' => fetchProductsWithVariants($pdo)]);
}

if (preg_match('#^/admin/products/(\d+)$#', $route, $m)) {
    requireAdmin($pdo);
    $pid = (int) $m[1];

    if ($method === 'PUT') {
        $b = readJsonBody();
        $name = cleanText($b['name'] ?? '');
        $sku = strtoupper(cleanText($b['sku'] ?? ''));
        $category = cleanText($b['category'] ?? 'makanan');
        $price = (int) ($b['price'] ?? 0);
        $isFlash = !empty($b['isFlashSale']) ? 1 : 0;
        $flashPrice = $isFlash && isset($b['flashSalePrice']) ? (int) $b['flashSalePrice'] : null;
        $variants = is_array($b['variants'] ?? null) ? $b['variants'] : [];
        $stock = count($variants) > 0
            ? array_sum(array_map(fn ($v) => max(0, (int) ($v['stock'] ?? 0)), $variants))
            : max(0, (int) ($b['stock'] ?? 0));

        $dup = $pdo->prepare('SELECT id FROM products WHERE sku = ? AND id != ?');
        $dup->execute([$sku, $pid]);
        if ($dup->fetchColumn()) {
            jsonResponse(['ok' => false, 'errors' => ['sku' => "SKU \"{$sku}\" sudah dipakai produk lain."], 'message' => "SKU \"{$sku}\" sudah dipakai produk lain."], 422);
        }

        $imageUrl = persistImageIfDataUrl($b['imageUrl'] ?? null, 'prod');
        $isMitra = !empty($b['isMitra']) ? 1 : 0;
        $partnerName = $isMitra ? cleanText($b['partnerName'] ?? '') : null;

        $pdo->prepare(
            'UPDATE products SET
                name = ?, sku = ?, category = ?, category_label = ?, price = ?,
                is_flash_sale = ?, flash_sale_price = ?, is_featured = ?, is_preorder = ?,
                is_mitra = ?, partner_name = ?, stock = ?, emoji = ?, image_url = ?,
                badge_color = ?, description = ?
             WHERE id = ?'
        )->execute([
            $name,
            $sku,
            $category,
            categoryLabelFor($category),
            $price,
            $isFlash,
            $flashPrice,
            !empty($b['isFeatured']) ? 1 : 0,
            !empty($b['isPreorder']) ? 1 : 0,
            $isMitra,
            $partnerName,
            $stock,
            cleanText($b['emoji'] ?? '🛍️') ?: '🛍️',
            $imageUrl,
            $isMitra ? '#E51F2C' : '#014530',
            cleanText($b['description'] ?? ''),
            $pid,
        ]);

        $pdo->prepare('DELETE FROM product_variants WHERE product_id = ?')->execute([$pid]);
        $insVar = $pdo->prepare('INSERT INTO product_variants (id, product_id, name, price_delta, stock) VALUES (?, ?, ?, ?, ?)');
        foreach ($variants as $v) {
            $insVar->execute([
                cleanText($v['id'] ?? ('var-' . bin2hex(random_bytes(3)))),
                $pid,
                cleanText($v['name'] ?? 'Varian'),
                max(0, (int) ($v['priceDelta'] ?? 0)),
                max(0, (int) ($v['stock'] ?? 0)),
            ]);
        }
        jsonResponse(['ok' => true, 'products' => fetchProductsWithVariants($pdo)]);
    }

    if ($method === 'PATCH') {
        $b = readJsonBody();
        $fields = [];
        $vals = [];
        if (array_key_exists('stock', $b)) {
            $fields[] = 'stock = ?';
            $vals[] = max(0, (int) $b['stock']);
        }
        if (array_key_exists('isFeatured', $b)) {
            $fields[] = 'is_featured = ?';
            $vals[] = $b['isFeatured'] ? 1 : 0;
        }
        if (array_key_exists('isFlashSale', $b)) {
            $fields[] = 'is_flash_sale = ?';
            $vals[] = $b['isFlashSale'] ? 1 : 0;
        }
        if (array_key_exists('flashSalePrice', $b)) {
            $fields[] = 'flash_sale_price = ?';
            $vals[] = $b['flashSalePrice'] !== null ? (int) $b['flashSalePrice'] : null;
        }
        if ($fields) {
            $vals[] = $pid;
            $pdo->prepare('UPDATE products SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($vals);
        }
        jsonResponse(['ok' => true, 'products' => fetchProductsWithVariants($pdo)]);
    }

    if ($method === 'DELETE') {
        $pdo->prepare('DELETE FROM products WHERE id = ?')->execute([$pid]);
        jsonResponse(['ok' => true, 'products' => fetchProductsWithVariants($pdo)]);
    }
}

if ($method === 'PUT' && $route === '/admin/settings') {
    requireAdmin($pdo);
    $b = readJsonBody();
    $qrisOn = !empty($b['qrisEnabled']) ? 1 : 0;
    $codOn = !empty($b['codEnabled']) ? 1 : 0;
    if (!$qrisOn && !$codOn) {
        jsonResponse(['ok' => false, 'message' => 'Minimal satu metode pembayaran harus aktif.'], 422);
    }

    $waAdmin = normalizePhone((string) ($b['waAdmin'] ?? '')) ?: '6281252607608';
    $staticImg = persistImageIfDataUrl($b['staticQrisImageUrl'] ?? null, 'qris');

    $pdo->prepare(
        'UPDATE store_settings SET
            wa_admin = ?, qris_enabled = ?, qris_mode = ?, base_static_qris = ?,
            qris_merchant_name = ?, qris_merchant_city = ?, qris_nmid = ?, qris_postal_code = ?,
            qris_expiry_minutes = ?, qris_static_image_url = ?,
            cod_enabled = ?, cod_max_order_total = ?, cod_max_cash_nominal = ?, courier_fee_pekalongan = ?
         WHERE id = 1'
    )->execute([
        $waAdmin,
        $qrisOn,
        ($b['qrisMode'] ?? 'DYNAMIC_EMV') === 'STATIC_IMAGE' ? 'STATIC_IMAGE' : 'DYNAMIC_EMV',
        trim((string) ($b['baseStaticQris'] ?? '')),
        substr(cleanText($b['merchantName'] ?? 'Zhar store'), 0, 25),
        strtoupper(substr(cleanText($b['merchantCity'] ?? 'PEKALONGAN'), 0, 15)),
        strtoupper(substr(cleanText($b['nmid'] ?? ''), 0, 30)),
        substr(cleanText($b['postalCode'] ?? '51111'), 0, 5),
        max(5, min(120, (int) ($b['expiryMinutes'] ?? 15))),
        $staticImg,
        $codOn,
        max(10000, (int) ($b['codMaxOrderTotal'] ?? 1000000)),
        max(10000, (int) ($b['codMaxCashNominal'] ?? 5000000)),
        max(0, (int) ($b['courierFeePekalongan'] ?? 5000)),
    ]);

    jsonResponse(['ok' => true, 'settings' => fetchSettingsFormatted($pdo)]);
}

if ($method === 'PUT' && $route === '/admin/hero') {
    requireAdmin($pdo);
    $b = readJsonBody();
    $rawBanners = $b['banners'] ?? null;

    if ($rawBanners === null) {
        $pdo->exec('UPDATE store_settings SET hero_banners_json = NULL WHERE id = 1');
        jsonResponse(['ok' => true, 'heroBanners' => null, 'settings' => fetchSettingsFormatted($pdo)]);
    }

    if (!is_array($rawBanners) || count($rawBanners) < 1 || count($rawBanners) > 6) {
        jsonResponse(['ok' => false, 'message' => 'Minimal 1 dan maksimal 6 slide Hero Banner.'], 422);
    }

    $cleanBanners = [];
    foreach ($rawBanners as $idx => $item) {
        if (!is_array($item)) {
            continue;
        }
        $imgRaw = trim((string) ($item['image'] ?? ''));
        $imgSaved = $imgRaw !== '' ? persistImageIfDataUrl($imgRaw, 'hero') : '/banners/hero-sakpore-front.webp';
        $highlights = [];
        if (is_array($item['highlights'] ?? null)) {
            foreach ($item['highlights'] as $h) {
                $t = cleanText($h);
                if ($t !== '') {
                    $highlights[] = substr($t, 0, 40);
                }
            }
        }
        $ctaTo = trim((string) ($item['ctaTo'] ?? '/katalog'));
        if ($ctaTo === '' || $ctaTo[0] !== '/') {
            $ctaTo = '/katalog';
        }
        $cleanBanners[] = [
            'id' => preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($item['id'] ?? ('banner-' . ($idx + 1)))) ?: ('banner-' . ($idx + 1)),
            'image' => $imgSaved,
            'badge' => substr(cleanText($item['badge'] ?? 'SAKPORE • SMKN 2 Pekalongan'), 0, 80),
            'titlePrefix' => substr(cleanText($item['titlePrefix'] ?? ''), 0, 80),
            'titleHighlight' => substr(cleanText($item['titleHighlight'] ?? 'Swalayan Sakpore.'), 0, 80),
            'subtitle' => substr(cleanText($item['subtitle'] ?? ''), 0, 260),
            'highlights' => array_slice($highlights, 0, 3),
            'showHighlights' => !empty($item['showHighlights']),
            'ctaLabel' => substr(cleanText($item['ctaLabel'] ?? 'Jelajahi Katalog'), 0, 40),
            'ctaTo' => substr($ctaTo, 0, 120),
            'accent' => ($item['accent'] ?? 'green') === 'red' ? 'red' : 'green',
            'textAlign' => ($item['textAlign'] ?? 'left') === 'right' ? 'right' : 'left',
            'posX' => max(0, min(100, (int) ($item['posX'] ?? 50))),
            'posY' => max(0, min(100, (int) ($item['posY'] ?? 50))),
            'overlayOpacity' => max(0, min(95, (int) ($item['overlayOpacity'] ?? 85))),
            'blurPx' => max(0, min(6, round((float) ($item['blurPx'] ?? 0), 1))),
            'showVignette' => !empty($item['showVignette']),
        ];
    }

    if (count($cleanBanners) === 0) {
        jsonResponse(['ok' => false, 'message' => 'Data slide Hero tidak valid.'], 422);
    }

    $pdo->prepare('UPDATE store_settings SET hero_banners_json = ? WHERE id = 1')
        ->execute([json_encode($cleanBanners, JSON_UNESCAPED_UNICODE)]);

    jsonResponse([
        'ok' => true,
        'heroBanners' => $cleanBanners,
        'settings' => fetchSettingsFormatted($pdo),
    ]);
}

if ($method === 'POST' && $route === '/admin/coupons') {
    requireAdmin($pdo);
    $b = readJsonBody();
    $code = strtoupper(cleanText($b['code'] ?? ''));
    if (!preg_match('/^[A-Z0-9_-]{3,24}$/', $code)) {
        jsonResponse(['ok' => false, 'message' => 'Kode kupon tidak valid.'], 422);
    }
    $pdo->prepare(
        'INSERT INTO coupons (code, type, value, max_discount, min_order, label, active)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE type=VALUES(type), value=VALUES(value), max_discount=VALUES(max_discount), min_order=VALUES(min_order), label=VALUES(label), active=VALUES(active)'
    )->execute([
        $code,
        ($b['type'] ?? 'percent') === 'fixed' ? 'fixed' : 'percent',
        max(1, (int) ($b['value'] ?? 10)),
        max(500, (int) ($b['maxDiscount'] ?? 15000)),
        max(0, (int) ($b['minOrder'] ?? 0)),
        cleanText($b['label'] ?? $code),
        !empty($b['active']) ? 1 : 0,
    ]);
    jsonResponse(['ok' => true, 'coupons' => fetchCouponsFormatted($pdo)]);
}

if (preg_match('#^/admin/coupons/([A-Za-z0-9_-]+)/toggle$#', $route, $m) && $method === 'PATCH') {
    requireAdmin($pdo);
    $pdo->prepare('UPDATE coupons SET active = IF(active = 1, 0, 1) WHERE code = ?')->execute([strtoupper($m[1])]);
    jsonResponse(['ok' => true, 'coupons' => fetchCouponsFormatted($pdo)]);
}

if (preg_match('#^/admin/coupons/([A-Za-z0-9_-]+)$#', $route, $m) && $method === 'DELETE') {
    requireAdmin($pdo);
    $pdo->prepare('DELETE FROM coupons WHERE code = ?')->execute([strtoupper($m[1])]);
    jsonResponse(['ok' => true, 'coupons' => fetchCouponsFormatted($pdo)]);
}

if ($method === 'POST' && $route === '/admin/reset') {
    requireAdmin($pdo);
    $pdo->exec('DELETE FROM store_settings');
    $pdo->exec('DELETE FROM coupons');
    seedSettingsIfEmpty($pdo);
    seedCouponsIfEmpty($pdo);
    seedProductsIfEmpty($pdo, true);
    jsonResponse([
        'ok' => true,
        'products' => fetchProductsWithVariants($pdo),
        'settings' => fetchSettingsFormatted($pdo),
        'coupons' => fetchCouponsFormatted($pdo),
    ]);
}

// ==========================================
// ORDERS ENDPOINTS (PUBLIC TRACK/CREATE + ADMIN STATUS)
// ==========================================
if ($method === 'GET' && $route === '/orders') {
    $code = strtoupper(cleanText($_GET['code'] ?? ''));
    $codesParam = cleanText($_GET['codes'] ?? '');

    if ($code !== '') {
        $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? LIMIT 1');
        $stmt->execute([$code]);
        $ord = $stmt->fetch();
        if (!$ord) {
            jsonResponse(['ok' => false, 'message' => 'Pesanan tidak ditemukan.'], 404);
        }
        $itStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
        $itStmt->execute([$ord['id']]);
        jsonResponse(['ok' => true, 'order' => formatOrderRow($ord, $itStmt->fetchAll())]);
    }

    if ($codesParam !== '') {
        $codes = array_values(array_filter(array_map('strtoupper', array_map('trim', explode(',', $codesParam)))));
        if (!$codes) {
            jsonResponse(['ok' => true, 'orders' => []]);
        }
        $placeholders = implode(',', array_fill(0, count($codes), '?'));
        $stmt = $pdo->prepare("SELECT * FROM orders WHERE order_code IN ({$placeholders}) ORDER BY created_at DESC");
        $stmt->execute($codes);
        $orders = $stmt->fetchAll();
    } else {
        requireAdmin($pdo);
        $orders = $pdo->query('SELECT * FROM orders ORDER BY created_at DESC')->fetchAll();
    }

    $result = [];
    $itStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
    foreach ($orders as $ord) {
        $itStmt->execute([$ord['id']]);
        $result[] = formatOrderRow($ord, $itStmt->fetchAll());
    }
    jsonResponse(['ok' => true, 'orders' => $result]);
}

if ($method === 'POST' && $route === '/orders') {
    $b = readJsonBody();
    $customerName = cleanText($b['customerName'] ?? '');
    $customerPhone = normalizePhone((string) ($b['customerPhone'] ?? ''));
    $fulfillmentType = cleanText($b['fulfillmentType'] ?? '');
    $destinationDetail = cleanText($b['destinationDetail'] ?? '');
    $customerNotes = cleanText($b['customerNotes'] ?? '');
    $paymentMethod = cleanText($b['paymentMethod'] ?? '');
    $itemsInput = is_array($b['items'] ?? null) ? $b['items'] : [];

    if (strlen($customerName) < 3 || !$customerPhone || !in_array($paymentMethod, ['QRIS', 'COD'], true) || count($itemsInput) === 0) {
        jsonResponse(['ok' => false, 'message' => 'Data checkout atau item pesanan tidak valid.'], 422);
    }

    $settings = fetchSettingsFormatted($pdo);
    if ($paymentMethod === 'QRIS' && !$settings['qris']['enabled']) {
        jsonResponse(['ok' => false, 'message' => 'Pembayaran QRIS sedang dinonaktifkan admin.'], 422);
    }
    if ($paymentMethod === 'COD' && !$settings['cod']['enabled']) {
        jsonResponse(['ok' => false, 'message' => 'Pembayaran COD sedang dinonaktifkan admin.'], 422);
    }

    $pdo->beginTransaction();
    try {
        $verifiedItems = [];
        $subtotal = 0;

        foreach ($itemsInput as $reqItem) {
            $pid = (int) ($reqItem['productId'] ?? 0);
            $vid = isset($reqItem['variantId']) && $reqItem['variantId'] !== '' ? cleanText((string) $reqItem['variantId']) : null;
            $qty = max(1, (int) ($reqItem['quantity'] ?? 0));

            $pStmt = $pdo->prepare('SELECT * FROM products WHERE id = ? FOR UPDATE');
            $pStmt->execute([$pid]);
            $prod = $pStmt->fetch();
            if (!$prod) {
                throw new RuntimeException('Produk di keranjang tidak ditemukan di database.');
            }

            $basePrice = ($prod['is_flash_sale'] && $prod['flash_sale_price'] !== null)
                ? (int) $prod['flash_sale_price']
                : (int) $prod['price'];
            $variantName = null;
            $priceDelta = 0;

            if ($vid !== null) {
                $vStmt = $pdo->prepare('SELECT * FROM product_variants WHERE id = ? AND product_id = ? FOR UPDATE');
                $vStmt->execute([$vid, $pid]);
                $varRow = $vStmt->fetch();
                if (!$varRow) {
                    throw new RuntimeException("Varian untuk {$prod['name']} tidak ditemukan.");
                }
                if ((int) $varRow['stock'] < $qty) {
                    throw new RuntimeException("Stok varian {$varRow['name']} ({$prod['name']}) tidak mencukupi.");
                }
                $variantName = $varRow['name'];
                $priceDelta = (int) $varRow['price_delta'];
                $pdo->prepare('UPDATE product_variants SET stock = stock - ? WHERE id = ?')->execute([$qty, $vid]);
                $pdo->prepare('UPDATE products SET stock = GREATEST(0, stock - ?) WHERE id = ?')->execute([$qty, $pid]);
            } else {
                if ((int) $prod['stock'] < $qty) {
                    throw new RuntimeException("Stok {$prod['name']} tidak mencukupi (tersisa {$prod['stock']}).");
                }
                $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?')->execute([$qty, $pid]);
            }

            $unitPrice = max(0, $basePrice + $priceDelta);
            $subtotal += $unitPrice * $qty;
            $verifiedItems[] = [
                'productId' => $pid,
                'variantId' => $vid,
                'name' => $prod['name'],
                'variantName' => $variantName,
                'emoji' => $prod['emoji'],
                'unitPrice' => $unitPrice,
                'quantity' => $qty,
            ];
        }

        // Coupon discount computed server-side
        $couponCode = isset($b['couponCode']) && $b['couponCode'] !== '' ? strtoupper(cleanText((string) $b['couponCode'])) : null;
        $discountAmount = 0;
        if ($couponCode) {
            $cStmt = $pdo->prepare('SELECT * FROM coupons WHERE code = ? AND active = 1 LIMIT 1');
            $cStmt->execute([$couponCode]);
            $coupon = $cStmt->fetch();
            if ($coupon && $subtotal >= (int) $coupon['min_order']) {
                if ($coupon['type'] === 'percent') {
                    $rawDisc = (int) round(($subtotal * (int) $coupon['value']) / 100);
                    $discountAmount = min($rawDisc, (int) $coupon['max_discount'] ?: $rawDisc);
                } else {
                    $discountAmount = min((int) $coupon['value'], $subtotal);
                }
            } else {
                $couponCode = null;
            }
        }

        $shippingFee = $fulfillmentType === 'DELIVER_COURIER' ? (int) $settings['cod']['courierFeePekalongan'] : 0;
        $totalAmount = max(0, $subtotal - $discountAmount + $shippingFee);

        $cashNominal = null;
        $changeAmount = 0;
        if ($paymentMethod === 'COD') {
            if ($totalAmount > (int) $settings['cod']['maxOrderTotal']) {
                throw new RuntimeException('Total tagihan melebihi batas maksimal COD.');
            }
            $cashNominal = isset($b['cashNominal']) && $b['cashNominal'] !== null ? (int) $b['cashNominal'] : $totalAmount;
            if ($cashNominal < $totalAmount) {
                throw new RuntimeException('Nominal uang tunai COD kurang dari total tagihan.');
            }
            $changeAmount = $cashNominal - $totalAmount;
        }

        $orderCode = cleanText($b['orderCode'] ?? '');
        if (!$orderCode) {
            $orderCode = 'SKP-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(2)));
        }

        $fulfillmentLabel = $fulfillmentType === 'PICKUP_STORE'
            ? 'Ambil di Swalayan Sakpore'
            : ($fulfillmentType === 'DELIVER_COURIER' ? 'Kurir Area Kota Pekalongan' : 'Antar ke Ruangan / Kelas');

        $paymentStatus = ($paymentMethod === 'QRIS' && !empty($b['qrisConfirmedPaid'])) ? 'WAITING_VERIFICATION' : 'UNPAID';
        $qrisProofUrl = $paymentMethod === 'QRIS' ? persistImageIfDataUrl($b['qrisProofDataUrl'] ?? null, 'proof') : null;
        $nowIso = gmdate('c');
        $timeline = [[
            'status' => 'PENDING',
            'label' => 'Pesanan Dibuat',
            'note' => $paymentMethod === 'QRIS'
                ? 'Menunggu verifikasi pembayaran QRIS oleh kasir Business Center Sakpore.'
                : 'Pesanan COD diterima. Kurir siswa akan menyiapkan kembalian sesuai nominal.',
            'timestamp' => $nowIso,
        ]];

        $insOrd = $pdo->prepare(
            'INSERT INTO orders (
                order_code, status, payment_status, customer_name, customer_phone,
                fulfillment_type, fulfillment_label, destination_detail, customer_notes,
                payment_method, payment_method_label, cash_nominal, change_amount,
                qris_payload, qris_ref_code, qris_proof_data_url, coupon_code,
                subtotal, discount_amount, shipping_fee, total_amount, timeline_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $insOrd->execute([
            $orderCode,
            'PENDING',
            $paymentStatus,
            $customerName,
            $customerPhone,
            $fulfillmentType,
            $fulfillmentLabel,
            $destinationDetail,
            $customerNotes,
            $paymentMethod,
            $paymentMethod === 'QRIS' ? 'QRIS (Non-Tunai)' : 'COD (Bayar di Tempat / Tunai)',
            $cashNominal,
            $changeAmount,
            $paymentMethod === 'QRIS' ? ($b['qrisPayload'] ?? null) : null,
            $paymentMethod === 'QRIS' ? strtoupper(cleanText($b['qrisRefCode'] ?? '')) : '',
            $qrisProofUrl,
            $couponCode,
            $subtotal,
            $discountAmount,
            $shippingFee,
            $totalAmount,
            json_encode($timeline, JSON_UNESCAPED_UNICODE),
        ]);
        $orderId = (int) $pdo->lastInsertId();

        $insItem = $pdo->prepare(
            'INSERT INTO order_items (order_id, product_id, variant_id, name, variant_name, emoji, unit_price, quantity)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($verifiedItems as $it) {
            $insItem->execute([
                $orderId,
                $it['productId'],
                $it['variantId'],
                $it['name'],
                $it['variantName'],
                $it['emoji'],
                $it['unitPrice'],
                $it['quantity'],
            ]);
        }

        $pdo->commit();

        $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
        $ordStmt->execute([$orderId]);
        $itStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
        $itStmt->execute([$orderId]);
        jsonResponse(['ok' => true, 'order' => formatOrderRow($ordStmt->fetch(), $itStmt->fetchAll())], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['ok' => false, 'message' => $e->getMessage()], 422);
    }
}

if (preg_match('#^/orders/([A-Za-z0-9-]+)/cancel$#', $route, $m) && $method === 'POST') {
    $code = strtoupper($m[1]);
    $b = readJsonBody();
    $reason = cleanText($b['reason'] ?? '');
    if (strlen($reason) < 5) {
        jsonResponse(['ok' => false, 'message' => 'Alasan pembatalan minimal 5 karakter.'], 422);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? FOR UPDATE');
        $stmt->execute([$code]);
        $ord = $stmt->fetch();
        if (!$ord) {
            throw new RuntimeException('Pesanan tidak ditemukan.');
        }
        if ($ord['status'] !== 'PENDING') {
            throw new RuntimeException('Pesanan hanya bisa dibatalkan selama masih berstatus Menunggu Konfirmasi.');
        }

        // Restore product & variant stock
        $itStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
        $itStmt->execute([$ord['id']]);
        $items = $itStmt->fetchAll();
        foreach ($items as $it) {
            $pdo->prepare('UPDATE products SET stock = stock + ? WHERE id = ?')->execute([(int) $it['quantity'], (int) $it['product_id']]);
            if ($it['variant_id']) {
                $pdo->prepare('UPDATE product_variants SET stock = stock + ? WHERE id = ?')->execute([(int) $it['quantity'], $it['variant_id']]);
            }
        }

        $timeline = json_decode($ord['timeline_json'] ?: '[]', true) ?: [];
        $timeline[] = [
            'status' => 'CANCELLED_BY_CUSTOMER',
            'label' => 'Dibatalkan Pelanggan',
            'note' => "Alasan: {$reason}",
            'timestamp' => gmdate('c'),
        ];

        $pdo->prepare('UPDATE orders SET status = ?, cancel_reason = ?, timeline_json = ? WHERE id = ?')
            ->execute(['CANCELLED_BY_CUSTOMER', $reason, json_encode($timeline, JSON_UNESCAPED_UNICODE), $ord['id']]);
        $pdo->commit();

        $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
        $ordStmt->execute([$ord['id']]);
        jsonResponse(['ok' => true, 'order' => formatOrderRow($ordStmt->fetch(), $items)]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['ok' => false, 'message' => $e->getMessage()], 422);
    }
}

if (preg_match('#^/admin/orders/([A-Za-z0-9-]+)/status$#', $route, $m) && $method === 'PATCH') {
    requireAdmin($pdo);
    $code = strtoupper($m[1]);
    $b = readJsonBody();
    $nextStatus = cleanText($b['status'] ?? '');
    $allowed = ['PENDING', 'PROCESSING', 'READY', 'COMPLETED', 'CANCELLED'];
    if (!in_array($nextStatus, $allowed, true)) {
        jsonResponse(['ok' => false, 'message' => 'Status pesanan tidak valid.'], 422);
    }

    $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? LIMIT 1');
    $stmt->execute([$code]);
    $ord = $stmt->fetch();
    if (!$ord) {
        jsonResponse(['ok' => false, 'message' => 'Pesanan tidak ditemukan.'], 404);
    }

    $paymentStatus = $ord['payment_status'];
    if (in_array($nextStatus, ['PROCESSING', 'READY', 'COMPLETED'], true)) {
        if ($ord['payment_method'] === 'QRIS' || $nextStatus === 'COMPLETED') {
            $paymentStatus = 'PAID';
        }
    }

    $timeline = json_decode($ord['timeline_json'] ?: '[]', true) ?: [];
    $timeline[] = [
        'status' => $nextStatus,
        'label' => $nextStatus,
        'note' => cleanText($b['note'] ?? '') ?: "Status diperbarui menjadi {$nextStatus}.",
        'timestamp' => gmdate('c'),
    ];

    $pdo->prepare('UPDATE orders SET status = ?, payment_status = ?, timeline_json = ? WHERE id = ?')
        ->execute([$nextStatus, $paymentStatus, json_encode($timeline, JSON_UNESCAPED_UNICODE), $ord['id']]);

    $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
    $ordStmt->execute([$ord['id']]);
    $itStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
    $itStmt->execute([$ord['id']]);
    jsonResponse(['ok' => true, 'order' => formatOrderRow($ordStmt->fetch(), $itStmt->fetchAll())]);
}

jsonResponse(['ok' => false, 'message' => 'Endpoint API tidak ditemukan.'], 404);
