<?php
/**
 * Manajemen Knowledge Base (Materi PDF / TXT / MD) untuk AI Deskboard (Groq / Gemini / Telegram).
 * - GET  : daftar dokumen di folder api/knowledge/
 * - POST : upload file .pdf / .txt / .md (atau teks manual) agar langsung dibaca AI
 * - DELETE (atau POST action=delete) : hapus dokumen
 */
date_default_timezone_set('Asia/Jakarta');
@ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_DEPRECATED & ~E_NOTICE & ~E_WARNING);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

register_shutdown_function(function () {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode([
            'ok' => false,
            'error' => 'PHP Error: ' . $err['message'],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_IGNORE);
    }
});

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function out($payload, $status = 200) {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_IGNORE);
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

$dir = __DIR__ . '/knowledge';
if (!is_dir($dir)) {
    @mkdir($dir, 0755, true);
}
require_once __DIR__ . '/ai_cache.php';

function knowledgeStatsPayload($dir, $forceRebuild = false) {
    $idx = aiBuildKnowledgeIndex($dir, $forceRebuild);
    return [
        'docCount' => (int)($idx['docCount'] ?? 0),
        'chunkCount' => (int)($idx['chunkCount'] ?? 0),
        'builtAt' => (string)($idx['builtAt'] ?? ''),
    ];
}

/**
 * Ekstraksi teks ringan dari file PDF:
 * 1) Coba pdftotext jika tersedia di server Linux hosting
 * 2) Fallback parser stream FlateDecode + operator teks PDF (Tj/TJ) murni PHP
 */
function extractPdfText($pdfPath) {
    if (function_exists('shell_exec')) {
        $bin = trim((string)@shell_exec('command -v pdftotext 2>/dev/null'));
        if ($bin !== '') {
            $out = @shell_exec(escapeshellcmd($bin) . ' ' . escapeshellarg($pdfPath) . ' - 2>/dev/null');
            if (is_string($out) && strlen(trim($out)) > 40) {
                return trim($out);
            }
        }
    }

    $content = @file_get_contents($pdfPath);
    if (!is_string($content) || $content === '') return '';

    $texts = [];
    if (preg_match_all('/stream[\r\n]+(.*?)[\r\n]+endstream/s', $content, $streams)) {
        foreach ($streams[1] as $raw) {
            $decoded = @gzuncompress($raw);
            if ($decoded === false) $decoded = @gzinflate($raw);
            if ($decoded === false) $decoded = $raw;

            if (preg_match_all('/\(([^()\\\\]*(?:\\\\.[^()\\\\]*)*)\)\s*Tj/s', $decoded, $m1)) {
                foreach ($m1[1] as $t) $texts[] = stripcslashes($t);
            }
            if (preg_match_all('/\[(.*?)\]\s*TJ/s', $decoded, $m2)) {
                foreach ($m2[1] as $arr) {
                    if (preg_match_all('/\(([^()\\\\]*(?:\\\\.[^()\\\\]*)*)\)/s', $arr, $parts)) {
                        $texts[] = implode('', array_map('stripcslashes', $parts[1]));
                    }
                }
            }
        }
    }

    $joined = implode("\n", $texts);
    if (function_exists('iconv')) {
        $clean = @iconv('UTF-8', 'UTF-8//IGNORE', $joined);
        if (is_string($clean)) $joined = $clean;
    } elseif (function_exists('mb_convert_encoding')) {
        $joined = (string)@mb_convert_encoding($joined, 'UTF-8', 'UTF-8');
    }
    $joined = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/', ' ', $joined);
    if (!is_string($joined)) $joined = '';
    $joined = preg_replace('/[ \t]+/', ' ', $joined);
    $joined = preg_replace('/\n{3,}/', "\n\n", (string)$joined);
    return trim((string)$joined);
}

function listDocs($dir) {
    $docs = [];
    if (!is_dir($dir)) return $docs;
    foreach (scandir($dir) as $file) {
        if ($file === '.' || $file === '..') continue;
        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        if (!in_array($ext, ['txt', 'md', 'pdf'], true)) continue;
        $path = $dir . '/' . $file;
        if (!is_file($path)) continue;
        $docs[] = [
            'name' => $file,
            'ext' => $ext,
            'size' => filesize($path),
            'updatedAt' => date('c', filemtime($path)),
            'readableByAi' => ($ext === 'txt' || $ext === 'md' || is_file($dir . '/' . pathinfo($file, PATHINFO_FILENAME) . '.txt')),
        ];
    }
    usort($docs, function ($a, $b) {
        return strcmp($b['updatedAt'], $a['updatedAt']);
    });
    return $docs;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    out(['ok' => true, 'docs' => listDocs($dir), 'indexStats' => knowledgeStatsPayload($dir, false)]);
}

if ($method === 'POST') {
    $action = $_POST['action'] ?? ($_GET['action'] ?? '');

    // Hapus dokumen
    if ($action === 'delete') {
        $name = basename((string)($_POST['name'] ?? ''));
        if ($name === '' || $name === '.' || $name === '..') {
            out(['ok' => false, 'error' => 'Nama file tidak valid.'], 400);
        }
        $target = $dir . '/' . $name;
        if (is_file($target)) @unlink($target);
        // Jika PDF dihapus, hapus juga file teks ekstraksinya
        if (strtolower(pathinfo($name, PATHINFO_EXTENSION)) === 'pdf') {
            $txtPair = $dir . '/' . pathinfo($name, PATHINFO_FILENAME) . '.txt';
            if (is_file($txtPair)) @unlink($txtPair);
        }
        out(['ok' => true, 'docs' => listDocs($dir), 'indexStats' => knowledgeStatsPayload($dir, true)]);
    }

    // Cek error upload PHP (mis. ukuran melebihi upload_max_filesize)
    if (isset($_FILES['file']) && (int)$_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        $code = (int)$_FILES['file']['error'];
        if ($code === UPLOAD_ERR_INI_SIZE || $code === UPLOAD_ERR_FORM_SIZE) {
            out(['ok' => false, 'error' => 'Ukuran file melebihi batas upload server PHP (' . ini_get('upload_max_filesize') . ').'], 413);
        }
        out(['ok' => false, 'error' => 'Upload gagal (PHP upload error #' . $code . ').'], 400);
    }

    // Upload file PDF / TXT / MD
    if (isset($_FILES['file']) && is_uploaded_file($_FILES['file']['tmp_name'])) {
        $origName = basename((string)$_FILES['file']['name']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (!in_array($ext, ['pdf', 'txt', 'md'], true)) {
            out(['ok' => false, 'error' => 'Format didukung hanya .pdf, .txt, atau .md'], 400);
        }
        if ((int)$_FILES['file']['size'] > 10 * 1024 * 1024) {
            out(['ok' => false, 'error' => 'Ukuran file maksimal 10 MB.'], 400);
        }

        $safeBase = preg_replace('/[^a-zA-Z0-9_-]+/', '_', pathinfo($origName, PATHINFO_FILENAME));
        $safeBase = trim($safeBase, '_') ?: ('materi_' . time());
        $destFile = $dir . '/' . $safeBase . '.' . $ext;

        if (!move_uploaded_file($_FILES['file']['tmp_name'], $destFile)) {
            out(['ok' => false, 'error' => 'Gagal menyimpan file di folder api/knowledge/. Pastikan izin folder 755.'], 500);
        }

        $extractedChars = 0;
        $note = 'File berhasil diupload dan siap dibaca AI.';

        if ($ext === 'pdf') {
            $extracted = extractPdfText($destFile);
            $manualSummary = trim((string)($_POST['summary'] ?? ''));
            $combined = trim($manualSummary . ($manualSummary && $extracted ? "\n\n" : '') . $extracted);
            if (strlen($combined) > 30) {
                file_put_contents($dir . '/' . $safeBase . '.txt', $combined);
                $extractedChars = strlen($combined);
                $note = "PDF tersimpan & teks berhasil diekstrak ({$extractedChars} karakter) untuk AI.";
            } else {
                $note = 'PDF tersimpan, namun teks di dalamnya berbentuk gambar/scan. Tambahkan ringkasan teks jika ingin dibaca penuh oleh AI.';
            }
        } else {
            $extractedChars = filesize($destFile);
        }

        out([
            'ok' => true,
            'message' => $note,
            'extractedChars' => $extractedChars,
            'docs' => listDocs($dir),
            'indexStats' => knowledgeStatsPayload($dir, true),
        ]);
    }

    // Simpan file / catatan via JSON (aman dari WAF/ModSecurity multipart block)
    $raw = file_get_contents('php://input');
    $json = json_decode($raw ?: '', true);
    if (is_array($json) && ($json['action'] ?? '') === 'delete') {
        $name = basename((string)($json['name'] ?? ''));
        $target = $dir . '/' . $name;
        if ($name !== '' && is_file($target)) @unlink($target);
        if (strtolower(pathinfo($name, PATHINFO_EXTENSION)) === 'pdf') {
            $txtPair = $dir . '/' . pathinfo($name, PATHINFO_FILENAME) . '.txt';
            if (is_file($txtPair)) @unlink($txtPair);
        }
        out(['ok' => true, 'docs' => listDocs($dir), 'indexStats' => knowledgeStatsPayload($dir, true)]);
    }
    if (is_array($json) && ($json['action'] ?? '') === 'save_file') {
        $origName = basename((string)($json['filename'] ?? 'materi.txt'));
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (!in_array($ext, ['txt', 'md'], true)) $ext = 'txt';
        $safeBase = preg_replace('/[^a-zA-Z0-9_-]+/', '_', pathinfo($origName, PATHINFO_FILENAME));
        $safeBase = trim($safeBase, '_') ?: ('materi_' . time());
        $content = trim((string)($json['content'] ?? ''));
        if ($content === '') {
            out(['ok' => false, 'error' => 'Isi file kosong.'], 400);
        }
        file_put_contents($dir . '/' . $safeBase . '.' . $ext, $content);
        out([
            'ok' => true,
            'message' => 'File ' . $safeBase . '.' . $ext . ' berhasil diupload & langsung diindeks untuk AI.',
            'extractedChars' => strlen($content),
            'docs' => listDocs($dir),
            'indexStats' => knowledgeStatsPayload($dir, true),
        ]);
    }
    if (is_array($json) && ($json['action'] ?? '') === 'upload_b64') {
        $origName = basename((string)($json['filename'] ?? 'materi.pdf'));
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (!in_array($ext, ['pdf', 'txt', 'md'], true)) {
            out(['ok' => false, 'error' => 'Format didukung hanya .pdf, .txt, atau .md'], 400);
        }
        $b64 = (string)($json['dataBase64'] ?? '');
        $b64 = preg_replace('/^data:[^;]+;base64,/', '', $b64);
        $bin = base64_decode($b64, true);
        if ($bin === false || strlen($bin) === 0) {
            out(['ok' => false, 'error' => 'Data file tidak valid atau kosong.'], 400);
        }
        if (strlen($bin) > 10 * 1024 * 1024) {
            out(['ok' => false, 'error' => 'Ukuran file maksimal 10 MB.'], 400);
        }
        $safeBase = preg_replace('/[^a-zA-Z0-9_-]+/', '_', pathinfo($origName, PATHINFO_FILENAME));
        $safeBase = trim($safeBase, '_') ?: ('materi_' . time());
        $destFile = $dir . '/' . $safeBase . '.' . $ext;
        if (@file_put_contents($destFile, $bin) === false) {
            out(['ok' => false, 'error' => 'Gagal menyimpan file di folder api/knowledge/. Pastikan izin folder 755.'], 500);
        }
        $extractedChars = 0;
        $note = 'File berhasil diupload & langsung diindeks untuk AI.';
        if ($ext === 'pdf') {
            $extracted = extractPdfText($destFile);
            $manualSummary = trim((string)($json['summary'] ?? ''));
            $combined = trim($manualSummary . ($manualSummary && $extracted ? "\n\n" : '') . $extracted);
            if (strlen($combined) > 30) {
                file_put_contents($dir . '/' . $safeBase . '.txt', $combined);
                $extractedChars = strlen($combined);
                $note = "PDF tersimpan & teks berhasil diekstrak ({$extractedChars} karakter) untuk AI.";
            } else {
                $note = 'PDF tersimpan, namun teks di dalamnya berbentuk gambar/scan. Tambahkan ringkasan teks jika ingin dibaca penuh oleh AI.';
            }
        } else {
            $extractedChars = strlen($bin);
        }
        out([
            'ok' => true,
            'message' => $note,
            'extractedChars' => $extractedChars,
            'docs' => listDocs($dir),
            'indexStats' => knowledgeStatsPayload($dir, true),
        ]);
    }
    if (is_array($json) && !empty($json['content'])) {
        $title = preg_replace('/[^a-zA-Z0-9_-]+/', '_', (string)($json['title'] ?? 'catatan_' . time()));
        $title = trim($title, '_') ?: ('catatan_' . time());
        file_put_contents($dir . '/' . $title . '.txt', trim((string)$json['content']));
        out([
            'ok' => true,
            'message' => 'Materi teks tersimpan & langsung diindeks untuk AI.',
            'docs' => listDocs($dir),
            'indexStats' => knowledgeStatsPayload($dir, true),
        ]);
    }

    out(['ok' => false, 'error' => 'Tidak ada file atau materi yang dikirim.'], 400);
}

out(['ok' => false, 'error' => 'Method tidak didukung.'], 405);
