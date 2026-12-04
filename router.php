<?php
$rootDir = __DIR__;
$distDir = $rootDir . DIRECTORY_SEPARATOR . 'dist';
$uploadsDir = $rootDir . DIRECTORY_SEPARATOR . 'uploads';
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// 1. Route API requests to PHP MySQL backend
if ($uriPath === '/api' || str_starts_with($uriPath, '/api/')) {
    require $rootDir . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'index.php';
    return true;
}

// 2. Serve uploaded product / QRIS / payment proof images
if (str_starts_with($uriPath, '/uploads/')) {
    $requestedUpload = realpath($rootDir . $uriPath);
    if ($requestedUpload && strpos($requestedUpload, $uploadsDir) === 0 && is_file($requestedUpload)) {
        $ext = strtolower(pathinfo($requestedUpload, PATHINFO_EXTENSION));
        $imgMimes = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'webp' => 'image/webp'];
        header('Content-Type: ' . ($imgMimes[$ext] ?? 'application/octet-stream'));
        readfile($requestedUpload);
        return true;
    }
    http_response_code(404);
    return true;
}

// 3. Serve built frontend static files
$requested = realpath($distDir . $uriPath);
if ($requested && strpos($requested, $distDir) === 0 && is_file($requested)) {
    $ext = strtolower(pathinfo($requested, PATHINFO_EXTENSION));
    $mimeMap = [
        'html' => 'text/html; charset=utf-8',
        'js'   => 'application/javascript; charset=utf-8',
        'mjs'  => 'application/javascript; charset=utf-8',
        'css'  => 'text/css; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'png'  => 'image/png',
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'svg'  => 'image/svg+xml',
        'ico'  => 'image/x-icon',
        'woff2'=> 'font/woff2',
    ];
    if (isset($mimeMap[$ext])) {
        header('Content-Type: ' . $mimeMap[$ext]);
    }
    readfile($requested);
    return true;
}

// 4. SPA fallback to dist/index.html for Vue Router history routes
header('Content-Type: text/html; charset=utf-8');
readfile($distDir . DIRECTORY_SEPARATOR . 'index.html');
return true;
