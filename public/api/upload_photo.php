<?php
/**
 * Upload Foto Progres Lahan (Jurnal Cek Lahan) untuk Deskboard.
 * - Terproteksi PIN yang sama dengan sync.php
 * - Hanya menerima JPG / PNG / WebP maksimal 3 MB
 * - Menyimpan ke folder api/uploads/ dan mengembalikan URL relatif
 */
date_default_timezone_set('Asia/Jakarta');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function out($payload, $status = 200) {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$cfgFile = __DIR__ . '/config.php';
if (!file_exists($cfgFile)) {
    out(['ok' => false, 'error' => 'api/config.php tidak ditemukan.'], 500);
}
$cfg = require $cfgFile;

$pinCfg = (string)($cfg['pin'] ?? '');
if ($pinCfg !== '') {
    $given = (string)($_SERVER['HTTP_X_DESKBOARD_PIN'] ?? ($_GET['pin'] ?? ''));
    if (!hash_equals($pinCfg, $given)) {
        out(['ok' => false, 'locked' => true, 'error' => 'PIN salah atau belum diisi.'], 401);
    }
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    out(['ok' => false, 'error' => 'Gunakan POST multipart/form-data.'], 405);
}

if (!isset($_FILES['photo']) || !is_uploaded_file($_FILES['photo']['tmp_name'])) {
    out(['ok' => false, 'error' => 'Tidak ada foto yang dikirim.'], 400);
}

if ((int)$_FILES['photo']['size'] > 3 * 1024 * 1024) {
    out(['ok' => false, 'error' => 'Ukuran foto maksimal 3 MB.'], 400);
}

$imgInfo = @getimagesize($_FILES['photo']['tmp_name']);
if (!$imgInfo || empty($imgInfo['mime'])) {
    out(['ok' => false, 'error' => 'File bukan gambar yang valid.'], 400);
}

$mimeMap = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
];
$ext = $mimeMap[$imgInfo['mime']] ?? '';
if ($ext === '') {
    out(['ok' => false, 'error' => 'Format gambar didukung hanya JPG, PNG, atau WebP.'], 400);
}

$dir = __DIR__ . '/uploads';
if (!is_dir($dir)) {
    @mkdir($dir, 0755, true);
}

$filename = 'sawah_' . date('Ymd_His') . '_' . substr(bin2hex(random_bytes(3)), 0, 6) . '.' . $ext;
$dest = $dir . '/' . $filename;

if (!move_uploaded_file($_FILES['photo']['tmp_name'], $dest)) {
    out(['ok' => false, 'error' => 'Gagal menyimpan foto di api/uploads/. Pastikan izin folder 755.'], 500);
}

out([
    'ok' => true,
    'url' => './api/uploads/' . $filename,
    'size' => filesize($dest),
]);
