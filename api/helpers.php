<?php

function jsonResponse($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function cleanText(?string $val): string
{
    if ($val === null) {
        return '';
    }
    $stripped = strip_tags($val);
    $stripped = preg_replace('/[\x00-\x1F\x7F]/u', '', $stripped);
    $stripped = preg_replace('/\s+/u', ' ', $stripped);
    return trim((string) $stripped);
}

function normalizePhone(string $raw): ?string
{
    $stripped = preg_replace('/[\s().-]/', '', $raw);
    if (!$stripped) {
        return null;
    }
    if (str_starts_with($stripped, '+62')) {
        $stripped = '62' . substr($stripped, 3);
    } elseif (str_starts_with($stripped, '0')) {
        $stripped = '62' . substr($stripped, 1);
    } elseif (str_starts_with($stripped, '8')) {
        $stripped = '62' . $stripped;
    }
    if (!preg_match('/^628[1-9][0-9]{7,11}$/', $stripped)) {
        return null;
    }
    return $stripped;
}

function getBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$header && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/Bearer\s+([A-Za-z0-9\-_.]+)/i', $header, $m)) {
        return $m[1];
    }
    return null;
}

function findAuthenticatedAdmin(PDO $pdo): ?array
{
    $token = getBearerToken();
    if (!$token) {
        return null;
    }
    $stmt = $pdo->prepare(
        'SELECT s.token, s.expires_at, u.id, u.username, u.name, u.role
         FROM admin_sessions s
         JOIN admin_users u ON u.id = s.admin_id
         WHERE s.token = ? AND s.expires_at > NOW()
         LIMIT 1'
    );
    $stmt->execute([$token]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function requireAdmin(PDO $pdo): array
{
    $admin = findAuthenticatedAdmin($pdo);
    if (!$admin || !in_array($admin['role'], ['admin', 'super_admin'], true)) {
        jsonResponse(['ok' => false, 'message' => 'Sesi admin tidak valid atau sudah kedaluwarsa.'], 401);
    }
    return $admin;
}

/**
 * Store base64 image Data URL cleanly on disk under /uploads/ and return relative URL path.
 */
function persistImageIfDataUrl(?string $value, string $prefix = 'img'): ?string
{
    if (!$value) {
        return null;
    }
    if (str_starts_with($value, '/uploads/') || str_starts_with($value, 'http://') || str_starts_with($value, 'https://')) {
        return $value;
    }
    if (!preg_match('#^data:image/(png|jpeg|jpg|webp);base64,(.+)$#i', $value, $m)) {
        return null;
    }
    $ext = strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
    $binary = base64_decode($m[2], true);
    if ($binary === false || strlen($binary) === 0 || strlen($binary) > 2 * 1024 * 1024) {
        return null;
    }

    $uploadDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0775, true);
    }
    $filename = $prefix . '-' . date('YmdHis') . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
    file_put_contents($uploadDir . DIRECTORY_SEPARATOR . $filename, $binary);
    return '/uploads/' . $filename;
}

function categoryLabelFor(string $cat): string
{
    $map = [
        'makanan' => 'Makanan',
        'minuman' => 'Minuman',
        'snack' => 'Snack',
        'batik-kriya' => 'Batik & Kriya',
        'alat-tulis' => 'Alat Tulis',
        'sembako' => 'Sembako',
    ];
    return $map[$cat] ?? 'Lainnya';
}

function slugifyText(string $text): string
{
    $s = strtolower(trim($text));
    $s = preg_replace('/[^a-z0-9\s-]/', '', $s);
    $s = preg_replace('/[\s-]+/', '-', $s);
    return trim((string) $s, '-') ?: 'produk';
}
