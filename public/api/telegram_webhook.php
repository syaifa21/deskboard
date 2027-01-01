<?php
/**
 * Bot Telegram 2 Arah (Webhook) untuk Deskboard — UI Interaktif & AI Terstruktur.
 *
 * Cara aktifkan sekali saja (buka di browser):
 *   https://DOMAIN/api/telegram_webhook.php?action=setwebhook&key=PIN
 *
 * Fitur:
 * - Menu tombol interaktif (Inline Keyboard + Reply Keyboard bawah)
 * - Chat bebas langsung dijawab AI (Groq/Gemini/xAI) dengan data MySQL + 1 file knowledge (panduan_padi.txt)
 * - Pilih & kunci model AI langsung dari Telegram (sinkron dengan Web via app_settings.ai_locked_model)
 * - Catat cepat: /biaya, /jurnal, /keluar, /masuk, /todo, /memo, /status, /tanya
 */
date_default_timezone_set('Asia/Jakarta');

$cfg = require __DIR__ . '/config.php';
$token = trim((string)($cfg['telegram_token'] ?? ''));
$allowedChatId = trim((string)($cfg['telegram_chat_id'] ?? ''));
$pin = (string)($cfg['pin'] ?? '');

function tgHttp($url, $post = null) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_FOLLOWLOCATION => true,
        ]);
        if ($post !== null) {
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $post);
        }
        $res = curl_exec($ch);
        curl_close($ch);
        return $res;
    }
    $opts = ['http' => ['timeout' => 20]];
    if ($post !== null) {
        $opts['http']['method'] = 'POST';
        $opts['http']['header'] = "Content-Type: application/x-www-form-urlencoded\r\n";
        $opts['http']['content'] = http_build_query($post);
    }
    return @file_get_contents($url, false, stream_context_create($opts));
}

function sendTyping($token, $chatId) {
    tgHttp("https://api.telegram.org/bot{$token}/sendChatAction", [
        'chat_id' => $chatId,
        'action' => 'typing',
    ]);
}

function answerCallback($token, $callbackId, $text = '') {
    $params = ['callback_query_id' => $callbackId];
    if ($text !== '') $params['text'] = $text;
    tgHttp("https://api.telegram.org/bot{$token}/answerCallbackQuery", $params);
}

function replyTg($token, $chatId, $text, $replyMarkup = null) {
    $payload = [
        'chat_id' => $chatId,
        'text' => $text,
        'parse_mode' => 'HTML',
        'disable_web_page_preview' => 'true',
    ];
    if ($replyMarkup !== null) {
        $payload['reply_markup'] = json_encode($replyMarkup, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    $res = tgHttp("https://api.telegram.org/bot{$token}/sendMessage", $payload);
    $dec = json_decode((string)$res, true);
    // Fallback otomatis ke plain text jika Telegram menolak HTML (agar bot TIDAK PERNAH diam)
    if (!is_array($dec) || empty($dec['ok'])) {
        $plain = html_entity_decode(strip_tags((string)$text), ENT_QUOTES, 'UTF-8');
        $plainPayload = [
            'chat_id' => $chatId,
            'text' => mb_substr($plain !== '' ? $plain : 'Respons kosong.', 0, 4000, 'UTF-8'),
            'disable_web_page_preview' => 'true',
        ];
        if ($replyMarkup !== null) {
            $plainPayload['reply_markup'] = json_encode($replyMarkup, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        return tgHttp("https://api.telegram.org/bot{$token}/sendMessage", $plainPayload);
    }
    return $res;
}

function sendLongTg($token, $chatId, $html, $replyMarkup = null) {
    $limit = 3850;
    if (mb_strlen($html, 'UTF-8') <= $limit) {
        replyTg($token, $chatId, $html, $replyMarkup);
        return;
    }
    $chunks = [];
    $current = '';
    foreach (explode("\n", $html) as $line) {
        if (mb_strlen($current . "\n" . $line, 'UTF-8') > $limit) {
            if ($current !== '') $chunks[] = $current;
            $current = $line;
        } else {
            $current = ($current === '') ? $line : ($current . "\n" . $line);
        }
    }
    if ($current !== '') $chunks[] = $current;
    $lastIdx = count($chunks) - 1;
    foreach ($chunks as $i => $chunk) {
        replyTg($token, $chatId, $chunk, ($i === $lastIdx) ? $replyMarkup : null);
    }
}

function esc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

function rp($n) {
    $val = (float)$n;
    $sign = $val < 0 ? '-' : '';
    return $sign . 'Rp' . number_format(abs($val), 0, ',', '.');
}

function parseAmount($str) {
    $clean = strtolower(trim($str));
    if (preg_match('/^(\d+(?:[.,]\d+)?)\s*(jt|juta)$/', $clean, $m)) {
        return (float)str_replace(',', '.', $m[1]) * 1000000;
    }
    if (preg_match('/^(\d+(?:[.,]\d+)?)\s*(rb|k)$/', $clean, $m)) {
        return (float)str_replace(',', '.', $m[1]) * 1000;
    }
    return (float)preg_replace('/[^\d]/', '', $clean);
}

/**
 * Ubah Markdown AI (**bold**, *italic*, `code`, ### heading, - bullet) menjadi HTML Telegram yang rapi & aman.
 */
function markdownToTgHtml($md) {
    $text = str_replace(["\r\n", "\r"], "\n", trim((string)$md));
    // Escape HTML dulu agar tidak rusak oleh karakter < > &
    $text = htmlspecialchars($text, ENT_QUOTES, 'UTF-8');

    // Hilangkan blok kode triple backtick -> jadikan <pre>
    $text = preg_replace('/```[a-zA-Z0-9_-]*\n(.*?)```/s', '<pre>$1</pre>', $text);
    // Inline code `...`
    $text = preg_replace('/`([^`\n]+)`/', '<code>$1</code>', $text);
    // Heading ### / ## / # -> Bold dengan ikon
    $text = preg_replace('/^#{1,4}\s+(.+)$/m', '<b>📌 $1</b>', $text);
    // Garis pemisah --- atau ___
    $text = preg_replace('/^[-_*]{3,}\s*$/m', '──────────────', $text);
    // Bold **teks**
    $text = preg_replace('/\*\*([^*\n]+)\*\*/', '<b>$1</b>', $text);
    // Bullet di awal baris (- atau *) -> •
    $text = preg_replace('/^[\t ]*[-*]\s+/m', '• ', $text);
    // Italic *teks* (hanya yang tidak di awal baris)
    $text = preg_replace('/(?<!\*)\*([^*\n]+)\*(?!\*)/', '<i>$1</i>', $text);
    // Rapikan baris kosong berlebih
    $text = preg_replace('/\n{3,}/', "\n\n", $text);

    return trim($text);
}

function hstPhaseLabel($hst, $target = 115) {
    if ($hst <= 10) return '🌱 Adaptasi & Akar';
    if ($hst <= 35) return '🌿 Anakan Aktif (AWD & BWD)';
    if ($hst <= 55) return '🌾 Primordia / Bunting';
    if ($hst <= 90) return '🌼 Pembungaan & Pengisian';
    if ($hst < $target) return '🟡 Pemasakan (Keringkan Lahan)';
    return '🚜 Siap Panen';
}

function tgProgressBar($pct, $len = 8) {
    $p = max(0, min(100, (int)round($pct)));
    $filled = (int)round(($p / 100) * $len);
    return str_repeat('▓', $filled) . str_repeat('░', max(0, $len - $filled)) . " {$p}%";
}

function mainReplyKeyboard() {
    return [
        'keyboard' => [
            [['text' => '🌾 Status Sawah'], ['text' => '📊 RAB & BEP']],
            [['text' => '💰 Keuangan'], ['text' => '🩺 Dokter Padi']],
            [['text' => '🤝 Tim Ahli AI'], ['text' => '📋 Menu']],
        ],
        'resize_keyboard' => true,
        'is_persistent' => true,
    ];
}

function mainInlineMenu() {
    return [
        'inline_keyboard' => [
            [
                ['text' => '🤝 Pilih Peran AI', 'callback_data' => 'cb:roles'],
                ['text' => '📊 RAB & BEP Exact', 'callback_data' => 'cb:bep'],
            ],
            [
                ['text' => '🌾 Status Sawah', 'callback_data' => 'cb:status'],
                ['text' => '📋 Laporan Lahan', 'callback_data' => 'cb:laporan'],
            ],
            [
                ['text' => '💰 Keuangan', 'callback_data' => 'cb:finance'],
                ['text' => '📒 Buku Utang', 'callback_data' => 'cb:debts'],
            ],
            [
                ['text' => '🩺 Dokter Padi (Foto)', 'callback_data' => 'cb:dokter_padi'],
                ['text' => '🤖 Tanya Cepat AI', 'callback_data' => 'cb:ai_menu'],
            ],
            [
                ['text' => '✅ To-Do Aktif', 'callback_data' => 'cb:todos'],
                ['text' => '⚙️ Model AI', 'callback_data' => 'cb:models'],
            ],
            [
                ['text' => '💾 Backup JSON', 'callback_data' => 'cb:backup'],
                ['text' => '📝 Format Catat', 'callback_data' => 'cb:formats'],
            ],
        ],
    ];
}

function aiQuickInlineMenu($activeRole = 'panel') {
    $r = aiNormalizeRole($activeRole);
    return [
        'inline_keyboard' => [
            [
                ['text' => ($r === 'panel' ? '✅ ' : '') . '🤝 Panel 3 Ahli', 'callback_data' => 'cb:setrole:panel'],
                ['text' => ($r === 'keuangan' ? '✅ ' : '') . '💰 Keuangan', 'callback_data' => 'cb:setrole:keuangan'],
            ],
            [
                ['text' => ($r === 'pertanian' ? '✅ ' : '') . '🌾 Pertanian', 'callback_data' => 'cb:setrole:pertanian'],
                ['text' => ($r === 'auditor' ? '✅ ' : '') . '🔍 Auditor', 'callback_data' => 'cb:setrole:auditor'],
            ],
            [['text' => '🤝 Diskusi Panel: Evaluasi Lengkap Sawah & Kas', 'callback_data' => 'cb:ask:panel_all']],
            [['text' => '💰 Hitung RAB, BEP, HPP & Simulasi Profit', 'callback_data' => 'cb:ask:bep']],
            [['text' => '🌾 Cek HST, Pupuk BWD, AWD & Cuaca Semprot', 'callback_data' => 'cb:ask:hst']],
            [['text' => '🔍 Audit Anomali, Kebocoran & Pembukuan', 'callback_data' => 'cb:ask:audit']],
            [
                ['text' => '⚙️ Ganti Model', 'callback_data' => 'cb:models'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ];
}

// Helper 1-klik daftar webhook ke Telegram
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && ($_GET['action'] ?? '') === 'setwebhook') {
    header('Content-Type: text/plain; charset=utf-8');
    if ($pin !== '' && !hash_equals($pin, (string)($_GET['key'] ?? ''))) {
        http_response_code(403);
        exit("Forbidden\n");
    }
    if ($token === '') {
        http_response_code(400);
        exit("telegram_token belum diisi di api/config.php\n");
    }
    $scheme = 'https';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $path = strtok($_SERVER['REQUEST_URI'] ?? '/api/telegram_webhook.php', '?');
    $webhookUrl = "{$scheme}://{$host}{$path}";
    $res = tgHttp("https://api.telegram.org/bot{$token}/setWebhook", ['url' => $webhookUrl]);
    echo "Webhook URL: {$webhookUrl}\nRespons Telegram: {$res}\n";
    exit;
}

header('Content-Type: application/json; charset=utf-8');

if ($token === '' || $allowedChatId === '') {
    echo json_encode(['ok' => false, 'error' => 'Telegram belum dikonfigurasi']);
    exit;
}

$raw = file_get_contents('php://input');
$update = json_decode($raw ?: '', true);

$cb = $update['callback_query'] ?? null;
$msg = $update['message'] ?? null;

$chatId = '';
$callbackId = '';
$callbackData = '';
$text = '';
$photoFileId = '';
$photoCaption = '';

if ($cb) {
    $chatId = (string)($cb['message']['chat']['id'] ?? '');
    $callbackId = (string)($cb['id'] ?? '');
    $callbackData = (string)($cb['data'] ?? '');
} elseif ($msg && !empty($msg['photo']) && is_array($msg['photo'])) {
    $chatId = (string)($msg['chat']['id'] ?? '');
    $largest = end($msg['photo']);
    $photoFileId = (string)($largest['file_id'] ?? '');
    $photoCaption = trim((string)($msg['caption'] ?? ''));
} elseif ($msg && !empty($msg['text'])) {
    $chatId = (string)($msg['chat']['id'] ?? '');
    $text = trim((string)$msg['text']);
} else {
    echo json_encode(['ok' => true]);
    exit;
}

if (!hash_equals($allowedChatId, $chatId)) {
    if ($callbackId !== '') answerCallback($token, $callbackId, 'Akses ditolak.');
    echo json_encode(['ok' => true, 'ignored' => true]);
    exit;
}

function connectDb($cfg) {
    $hosts = [$cfg['host']];
    if ($cfg['host'] === 'localhost') $hosts[] = '127.0.0.1';
    foreach ($hosts as $h) {
        try {
            return new PDO(
                sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $h, (int)($cfg['port'] ?? 3306), $cfg['dbname'], $cfg['charset'] ?? 'utf8mb4'),
                $cfg['username'],
                $cfg['password'],
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
            );
        } catch (Exception $e) {
            // next host
        }
    }
    return null;
}

function bumpSection($pdo, $section) {
    $now = (int)round(microtime(true) * 1000);
    $st = $pdo->prepare("INSERT INTO section_versions (section_name, version, last_device) VALUES (:s, :v, 'telegram') ON DUPLICATE KEY UPDATE version = VALUES(version), last_device = VALUES(last_device)");
    $st->execute([':s' => $section, ':v' => $now]);
}

function getLockedModel($pdo) {
    try {
        $row = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'ai_locked_model' LIMIT 1")->fetch();
        if ($row && isset($row['setting_value'])) return trim((string)$row['setting_value']);
    } catch (Exception $e) {
        // ignore
    }
    return '';
}

function setLockedModel($pdo, $model) {
    try {
        $now = (int)round(microtime(true) * 1000);
        $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('ai_locked_model', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $st->execute([':v' => trim((string)$model), ':t' => $now]);
        $pdo->exec("DELETE FROM app_settings WHERE setting_key = 'ai_briefing_cache'");
        return true;
    } catch (Exception $e) {
        return false;
    }
}

function discoverProviderModels($cfg) {
    $all = [];
    $gKey = trim((string)($cfg['gemini_api_key'] ?? ''));
    if ($gKey !== '') {
        $all = array_merge($all, ['deskboard-agronomist', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-2.5-flash']);
    }
    $qKey = trim((string)($cfg['groq_api_key'] ?? $cfg['ai_api_key'] ?? ''));
    if ((substr($qKey, 0, 4) === 'gsk_' || substr($qKey, 0, 4) === 'xai-') && function_exists('curl_init')) {
        $base = (substr($qKey, 0, 4) === 'gsk_') ? 'https://api.groq.com/openai/v1' : 'https://api.x.ai/v1';
        $ch = curl_init($base . '/models');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $qKey],
        ]);
        $d = json_decode((string)curl_exec($ch), true);
        curl_close($ch);
        $live = [];
        foreach (($d['data'] ?? []) as $item) {
            $id = (string)($item['id'] ?? '');
            if ($id !== '' && !preg_match('/whisper|tts|guard|safeguard|embed|moderation|orpheus|playai/i', $id)) {
                $live[] = $id;
            }
        }
        sort($live);
        $all = array_merge($all, $live);
    }
    return array_values(array_unique($all ?: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-2.5-flash']));
}

require_once __DIR__ . '/ai_engine.php';

function loadKnowledge($query, $maxChars = 1400, $requireMatch = true) {
    return aiSearchKnowledge(__DIR__ . '/knowledge', $query, $maxChars, $requireMatch);
}

function getTgActiveRole($pdo) {
    if (!$pdo) return 'panel';
    try {
        $r = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'tg_active_role' LIMIT 1")->fetch();
        if ($r && !empty($r['setting_value'])) return aiNormalizeRole($r['setting_value']);
    } catch (Exception $e) {}
    return 'panel';
}

function setTgActiveRole($pdo, $role) {
    $norm = aiNormalizeRole($role);
    if (!$pdo) return $norm;
    try {
        $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_active_role', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $st->execute([':v' => $norm, ':t' => (int)round(microtime(true) * 1000)]);
    } catch (Exception $e) {}
    return $norm;
}

function saveTgLastQuestion($pdo, $q) {
    if (!$pdo || trim((string)$q) === '') return;
    try {
        $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_last_question', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $st->execute([':v' => mb_substr(trim((string)$q), 0, 500, 'UTF-8'), ':t' => (int)round(microtime(true) * 1000)]);
    } catch (Exception $e) {}
}

function loadTgLastQuestion($pdo) {
    if (!$pdo) return '';
    try {
        $r = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'tg_last_question' LIMIT 1")->fetch();
        if ($r && !empty($r['setting_value'])) return trim((string)$r['setting_value']);
    } catch (Exception $e) {}
    return '';
}

function sendRolesCard($pdo, $token, $chatId) {
    $active = getTgActiveRole($pdo);
    $roles = aiRolesCatalog();
    $cur = $roles[$active] ?? $roles['panel'];
    $lines = [
        "🤝 <b>TIM AHLI AI DESKBOARD</b>",
        "──────────────",
        "Peran aktif sekarang: <b>{$cur['emoji']} " . esc($cur['name']) . "</b>",
        "",
        "Pilih spesialis yang ingin kamu ajak diskusi:",
        "• <b>🤝 Panel 3 Ahli</b> — 3 konsultan bahas bareng + opsi keputusan (cocok saat bingung)",
        "• <b>💰 Ahli Keuangan</b> — RAB, BEP, HPP, ROI, simulasi harga & arus kas dompet",
        "• <b>🌾 Ahli Pertanian</b> — HST, pupuk BWD, AWD, cuaca semprot & OPT (IRAC/FRAC)",
        "• <b>🔍 Auditor</b> — cek kebocoran, anomali biaya, duplikat, utang/kasbon & risiko BEP",
        "",
        "<i>Perintah cepat:</i> <code>/panel</code> · <code>/keuangan</code> · <code>/pertanian</code> · <code>/auditor</code>",
    ];
    replyTg($token, $chatId, implode("\n", $lines), aiQuickInlineMenu($active));
}

function sendRabBepCard($pdo, $token, $chatId) {
    $ws = aiLoadFullWorkspace($pdo, []);
    $a = $ws['analytics'] ?? [];
    $s = $a['sawahSummary'] ?? [];
    $k = $a['keuanganSummary'] ?? [];
    $aud = $a['auditSummary'] ?? [];
    $plots = $a['sawahPetak'] ?? [];

    $bepStatus = !empty($s['amanDiBawahBulog']) ? '🟢 Aman ≤ HPP Bulog' : '🔴 Di atas HPP Bulog!';
    $out = [
        "📊 <b>RINGKASAN RAB, BEP &amp; PRA-AUDIT (EXACT DB)</b>",
        "<i>" . esc((string)($s['musimAktifNama'] ?? 'Musim Aktif')) . " · " . date('d M Y, H:i') . " WIB</i>",
        "━━━━━━━━━━━━━━",
        "🌾 <b>TOTAL SAWAH ({$s['jumlahPetak']} Petak)</b>",
        "• Luas: <b>" . number_format((float)($s['totalBata'] ?? 0), 0, ',', '.') . " bata</b> (" . ($s['totalBau'] ?? 0) . " bau / " . ($s['totalHa'] ?? 0) . " ha)",
        "• RAB Operasional: <b>" . rp($s['totalOperasionalRp'] ?? 0) . "</b>",
        "• Sewa Lahan/Musim: <b>" . rp($s['totalSewaMusimRp'] ?? 0) . "</b>",
        "• <b>TOTAL RAB: " . rp($s['totalRabRp'] ?? 0) . "</b> (" . rp($s['biayaPerBauRp'] ?? 0) . "/bau)",
        "• Realisasi Dompet Sawah: <b>" . rp($s['realisasiDompetSawahRp'] ?? 0) . "</b> (Selisih: " . rp($s['selisihRabVsRealRp'] ?? 0) . ")",
        "",
        "💵 <b>ANALISIS BEP &amp; PROFIT</b>",
        "• Proyeksi GKP: <b>" . number_format((float)($s['estKgGkpTotal'] ?? 0), 0, ',', '.') . " kg</b> (GKG: " . number_format((float)($s['estKgGkgTotal'] ?? 0), 0, ',', '.') . " kg)",
        "• <b>BEP Harga GKP: " . rp($s['bepHargaGkpRp'] ?? 0) . "/kg</b> ({$bepStatus})",
        "• BEP Volume: <b>" . number_format((float)($s['bepKgTotal'] ?? 0), 0, ',', '.') . " kg</b> (" . ($s['bepTonPerBau'] ?? 0) . " ton/bau)",
        "• Est. Laba (Simulasi " . rp($s['rataHargaSimGkp'] ?? 6600) . "/kg): <b>" . rp($s['estLabaSimRp'] ?? 0) . "</b> (ROI " . ($s['roiSimPersen'] ?? 0) . "%)",
        "• Est. Laba HPP Bulog (Rp6.500): <b>" . rp($s['estLabaBulogRp'] ?? 0) . "</b>",
        "• Catu 6:1 → Pemilik <b>" . rp($s['bagiHasilCatu61PemilikRp'] ?? 0) . "</b> | Garap <b>" . rp($s['bagiHasilCatu61PenggarapRp'] ?? 0) . "</b>",
    ];

    if ($plots) {
        $out[] = "";
        $out[] = "📍 <b>PER PETAK:</b>";
        foreach ($plots as $p) {
            $own = ($p['status'] === 'sewa') ? '🟣 Sewa' : '🟢 Milik';
            $out[] = "• <b>" . esc($p['nama']) . "</b> ({$own} · {$p['luasBau']} bau · {$p['hst']} HST)";
            $out[] = "  └ RAB " . rp($p['totalRabRp']) . " | BEP <b>" . rp($p['bepHargaGkp']) . "/kg</b> | Est.Laba " . rp($p['estLabaSimRp']);
        }
    }

    $out[] = "";
    $out[] = "🔍 <b>SKOR PRA-AUDIT: {$aud['skorKesehatan']}/100</b> ({$aud['jumlahTemuan']} temuan)";
    if (!empty($aud['temuan'])) {
        foreach (array_slice($aud['temuan'], 0, 3) as $tf) {
            $sevIco = ($tf['severity'] === 'tinggi') ? '🔴' : (($tf['severity'] === 'sedang') ? '🟡' : 'ℹ️');
            $out[] = "{$sevIco} " . esc($tf['temuan']);
        }
    } else {
        $out[] = "✅ Pembukuan terpantau rapi & aman.";
    }
    $out[] = "";
    $out[] = "💼 Saldo Dompet Sawah: <b>" . rp($k['saldoDanaSawahRp'] ?? 0) . "</b> | Pribadi: <b>" . rp($k['saldoPribadiRp'] ?? 0) . "</b>";

    sendLongTg($token, $chatId, implode("\n", $out), [
        'inline_keyboard' => [
            [
                ['text' => '💰 Diskusi Ahli Keuangan', 'callback_data' => 'cb:ask:bep'],
                ['text' => '🔍 Audit Lengkap', 'callback_data' => 'cb:ask:audit'],
            ],
            [
                ['text' => '🤝 Diskusi Panel 3 Ahli', 'callback_data' => 'cb:ask:panel_all'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ]);
}

function runAiQuestion($pdo, $cfg, $token, $chatId, $question, $today, $explicitRole = '', $webSearchMode = 'auto') {
    sendTyping($token, $chatId);

    $activeRole = getTgActiveRole($pdo);
    $role = ($explicitRole !== '')
        ? aiNormalizeRole($explicitRole)
        : aiDetectRequestedRoleFromText($question, $activeRole);

    saveTgLastQuestion($pdo, $question);

    $lockedModel = getLockedModel($pdo);
    $ans = aiAskUnified($pdo, $cfg, [
        'question' => $question,
        'role' => $role,
        'channel' => 'tg',
        'lockedModel' => $lockedModel,
        'webSearch' => $webSearchMode,
        'force' => false,
        'clientContext' => [],
        'knowledgeDir' => __DIR__ . '/knowledge',
    ]);

    if (empty($ans['ok'])) {
        replyTg(
            $token,
            $chatId,
            "❌ <b>AI gagal merespons</b>\n<code>" . esc((string)($ans['error'] ?? 'Unknown error')) . "</code>\n\nJika model sedang limit, coba ganti di <b>⚙️ Model AI</b>.",
            ['inline_keyboard' => [[['text' => '⚙️ Pilih Model AI', 'callback_data' => 'cb:models'], ['text' => '🤝 Pilih Peran', 'callback_data' => 'cb:roles']]]]
        );
        return;
    }

    $roles = aiRolesCatalog();
    $roleInfo = $roles[$ans['role'] ?? $role] ?? $roles['panel'];
    $usedModel = (string)($ans['model'] ?? 'AI');
    $sources = is_array($ans['sources'] ?? null) ? $ans['sources'] : [];
    $lockBadge = !empty($ans['cached']) ? '⚡ Cache' : (($lockedModel !== '') ? '🔒' : '⚡');
    $followNote = !empty($ans['followUp']) ? ' · 💬 Lanjutan' : '';
    $srcLine = !empty($sources) ? "\n<i>📚 Referensi: " . esc(implode(' · ', array_slice($sources, 0, 5))) . "</i>" : '';
    $body = markdownToTgHtml((string)$ans['answer']);

    $msgHtml = "{$roleInfo['emoji']} <b>" . esc(strtoupper($roleInfo['name'])) . "</b>\n"
        . "──────────────\n"
        . $body
        . "\n{$srcLine}"
        . "\n<i>{$lockBadge} " . esc($usedModel) . "{$followNote}</i>";

    // Tombol cepat untuk melihat sudut pandang peran lain dari pertanyaan yang sama!
    $otherRoleBtns = [];
    foreach (['panel', 'keuangan', 'pertanian', 'auditor'] as $rid) {
        if ($rid === $roleInfo['id']) continue;
        $ri = $roles[$rid];
        $otherRoleBtns[] = ['text' => "{$ri['emoji']} Tanya {$ri['short']}", 'callback_data' => "cb:reask:{$rid}"];
    }

    $kb = [
        'inline_keyboard' => [
            array_slice($otherRoleBtns, 0, 2),
            [
                $otherRoleBtns[2] ?? ['text' => '🤝 Pilih Peran', 'callback_data' => 'cb:roles'],
                ['text' => '🌐 Cari Referensi Web', 'callback_data' => 'cb:reask_web'],
            ],
            [
                ['text' => '🆕 Topik Baru', 'callback_data' => 'cb:ai_reset'],
                ['text' => '📊 RAB & BEP', 'callback_data' => 'cb:bep'],
                ['text' => '📋 Menu', 'callback_data' => 'cb:menu'],
            ],
        ],
    ];
    sendLongTg($token, $chatId, $msgHtml, $kb);
}

function sendLaporanCekLahanCard($pdo, $token, $chatId, $today) {
    $seasonRow = $pdo->query('SELECT id, name FROM sawah_seasons WHERE is_active = 1 LIMIT 1')->fetch();
    $seasonId = $seasonRow ? $seasonRow['id'] : '';
    $seasonName = $seasonRow ? $seasonRow['name'] : 'Musim Aktif';

    $plots = $pdo->query('SELECT * FROM sawah_plots ORDER BY sort_order ASC')->fetchAll();
    $plotNames = [];
    $totalBata = 0;
    $out = [
        "📋 <b>LAPORAN CEK LAHAN &amp; MUSIM</b>",
        "<i>" . esc($seasonName) . " · " . date('d M Y, H:i') . " WIB</i>",
        "━━━━━━━━━━━━━━",
    ];

    if (!$plots) {
        $out[] = "• Belum ada petak sawah terdaftar.";
    } else {
        foreach ($plots as $p) {
            $plotNames[$p['id']] = $p['name'];
            $bata = (float)($p['luas_bata'] ?? 0);
            $totalBata += $bata;
            $bau = round($bata / 500, 2);
            $hst = 0;
            if (!empty($p['tanggal_tanam'])) {
                $diff = (new DateTime($today))->diff(new DateTime($p['tanggal_tanam']));
                $hst = $diff->invert ? $diff->days : 0;
            }
            $target = max(60, (int)($p['target_panen_hst'] ?: 112));
            $pct = min(100, round(($hst / $target) * 100));
            $left = max(0, $target - $hst);
            $ownBadge = ($p['ownership'] === 'sewa') ? '🟣 Sewa' : '🟢 Milik';
            $out[] = "🌾 <b>" . esc($p['name']) . "</b> ({$ownBadge})";
            $out[] = "  ├ Luas: <b>" . number_format($bata, 0, ',', '.') . " bata</b> ({$bau} bau) · " . esc($p['varietas'] ?: 'Padi');
            $out[] = "  ├ Progres: <code>" . tgProgressBar($pct, 8) . "</code> (<b>{$hst}/{$target} HST</b> · H-{$left})";
            $out[] = "  └ Fase: " . hstPhaseLabel($hst, $target);
        }
    }

    // 5 Log Cek Lahan & Perawatan Terbaru
    $logs = [];
    try {
        if ($seasonId !== '') {
            $st = $pdo->prepare("SELECT * FROM sawah_logs WHERE season_id = :sid OR season_id = '' ORDER BY log_date DESC, updated_at DESC LIMIT 5");
            $st->execute([':sid' => $seasonId]);
            $logs = $st->fetchAll();
        } else {
            $logs = $pdo->query("SELECT * FROM sawah_logs ORDER BY log_date DESC, updated_at DESC LIMIT 5")->fetchAll();
        }
    } catch (Exception $e) {}

    $out[] = "";
    $out[] = "🔍 <b>5 CEK LAHAN &amp; PERAWATAN TERBARU</b>";
    if (!$logs) {
        $out[] = "• Belum ada catatan cek lahan musim ini.";
    } else {
        $typeIcons = [
            'pengecekan' => '🔍',
            'semprot' => '💊',
            'pupuk' => '🌱',
            'pengairan' => '💧',
            'penyiangan' => '🌿',
            'observasi' => '🐛',
        ];
        foreach ($logs as $l) {
            $ico = $typeIcons[$l['log_type'] ?? ''] ?? '📝';
            $pName = $plotNames[$l['plot_id'] ?? ''] ?? ($l['plot_id'] ?? 'Petak');
            $cleanNote = trim((string)preg_replace('/\[foto:[^\]]+\]/', '', (string)($l['note'] ?? '')));
            $prod = trim((string)($l['product'] ?? ''));
            $dose = trim((string)($l['dose'] ?? ''));
            $detail = trim($prod . ($dose !== '' ? " ({$dose})" : ''));
            $out[] = "{$ico} <b>" . esc($l['log_date']) . "</b> · " . esc($pName) . " <i>({$l['hst']} HST)</i>";
            if ($detail !== '') $out[] = "  ├ " . esc($detail);
            if ($cleanNote !== '') $out[] = "  └ <i>" . esc(mb_substr($cleanNote, 0, 110, 'UTF-8')) . "</i>";
        }
    }

    // Ringkasan RAB & Kasbon Aktif
    $rabTotal = 0;
    try {
        if ($seasonId !== '') {
            $stRab = $pdo->prepare("SELECT COALESCE(SUM(amount),0) AS s FROM sawah_expenses WHERE season_id = :sid OR season_id = ''");
            $stRab->execute([':sid' => $seasonId]);
            $rabTotal = (float)$stRab->fetch()['s'];
        } else {
            $rabTotal = (float)$pdo->query("SELECT COALESCE(SUM(amount),0) AS s FROM sawah_expenses")->fetch()['s'];
        }
    } catch (Exception $e) {}

    $kasbonSisa = 0;
    try {
        $kasbonSisa = (float)$pdo->query("SELECT COALESCE(SUM(GREATEST(0, total_amount - paid_amount)),0) AS s FROM sawah_kasbon")->fetch()['s'];
    } catch (Exception $e) {}

    $out[] = "";
    $out[] = "📊 <b>RINGKASAN ANGGARAN MUSIM</b>";
    $out[] = "• Total Luas: <b>" . number_format($totalBata, 0, ',', '.') . " bata</b> (" . round($totalBata / 500, 2) . " bau)";
    $out[] = "• Total RAB Modal: <b>" . rp($rabTotal) . "</b>";
    if ($kasbonSisa > 0) {
        $out[] = "• Sisa Kasbon/DP: <b>" . rp($kasbonSisa) . "</b>";
    }
    $out[] = "";
    $out[] = "<i>Catat cek lahan cepat:</i> <code>/ceklahan BWD 3.5 air macak aman</code>";

    sendLongTg($token, $chatId, implode("\n", $out), [
        'inline_keyboard' => [
            [
                ['text' => '🩺 Dokter Padi (Foto)', 'callback_data' => 'cb:dokter_padi'],
                ['text' => '🤖 Analisa OPT & HST', 'callback_data' => 'cb:ask:opt'],
            ],
            [
                ['text' => '🌾 Status Sawah', 'callback_data' => 'cb:status'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ]);
}

function sendStatusCard($pdo, $token, $chatId, $today) {
    $seasonRow = $pdo->query('SELECT id, name FROM sawah_seasons WHERE is_active = 1 LIMIT 1')->fetch();
    $seasonId = $seasonRow ? $seasonRow['id'] : '';
    $seasonName = $seasonRow ? $seasonRow['name'] : 'Musim Aktif';

    $plots = $pdo->query('SELECT * FROM sawah_plots ORDER BY sort_order ASC')->fetchAll();
    $out = [
        "📊 <b>STATUS DESKBOARD</b>",
        "<i>" . date('d M Y, H:i') . " WIB</i>",
        "━━━━━━━━━━━━━━",
        "🌾 <b>SAWAH — " . esc($seasonName) . "</b>",
    ];

    if (!$plots) {
        $out[] = "• Belum ada petak sawah tercatat.";
    } else {
        foreach ($plots as $p) {
            $hst = 0;
            if (!empty($p['tanggal_tanam'])) {
                $diff = (new DateTime($today))->diff(new DateTime($p['tanggal_tanam']));
                $hst = $diff->invert ? $diff->days : 0;
            }
            $target = max(60, (int)($p['target_panen_hst'] ?: 115));
            $pct = min(100, round(($hst / $target) * 100));
            $left = max(0, $target - $hst);
            $phase = hstPhaseLabel($hst, $target);
            $out[] = "• <b>" . esc($p['name']) . "</b> (" . esc($p['varietas'] ?: '-') . ")";
            $out[] = "  ├ <code>" . tgProgressBar($pct, 8) . "</code> · <b>{$hst} HST</b> (H-{$left})";
            $out[] = "  └ {$phase}";
        }
    }

    $wsStatus = aiLoadFullWorkspace($pdo, []);
    $sSum = $wsStatus['analytics']['sawahSummary'] ?? [];
    $opModal = (float)($sSum['totalOperasionalRp'] ?? 0);
    $sewaModal = (float)($sSum['totalSewaMusimRp'] ?? 0);
    $totalRab = (float)($sSum['totalRabRp'] ?? $opModal);
    $bepHarga = (float)($sSum['bepHargaGkpRp'] ?? 0);
    $out[] = "💵 Total RAB Sawah: <b>" . rp($totalRab) . "</b>" . ($sewaModal > 0 ? " <i>(Op " . rp($opModal) . " + Sewa " . rp($sewaModal) . ")</i>" : '');
    if ($bepHarga > 0) {
        $bepIcon = ($bepHarga <= 6500) ? '🟢' : '🔴';
        $out[] = "⚖️ BEP Harga GKP: {$bepIcon} <b>" . rp($bepHarga) . "/kg</b> <i>(HPP Bulog Rp6.500)</i>";
    }

    $ym = date('Y-m');
    $txRows = $pdo->query("SELECT tx_type, COALESCE(SUM(amount),0) AS s FROM finance_transactions WHERE tx_date LIKE '{$ym}%' GROUP BY tx_type")->fetchAll();
    $inc = 0; $exp = 0;
    foreach ($txRows as $r) {
        if ($r['tx_type'] === 'income') $inc = (float)$r['s'];
        elseif ($r['tx_type'] === 'expense') $exp = (float)$r['s'];
    }
    $todoCount = (int)$pdo->query('SELECT COUNT(*) AS c FROM todos WHERE done = 0')->fetch()['c'];

    $out[] = "";
    $out[] = "💰 <b>ARUS KAS (" . date('M Y') . ")</b>";
    $out[] = "• 🟢 Masuk: <b>" . rp($inc) . "</b>";
    $out[] = "• 🔴 Keluar: <b>" . rp($exp) . "</b>";
    $out[] = "• 💎 Selisih: <b>" . rp($inc - $exp) . "</b>";
    $out[] = "";
    $out[] = "✅ To-Do aktif: <b>{$todoCount} tugas</b>";

    $kb = [
        'inline_keyboard' => [
            [
                ['text' => '📊 RAB & BEP Exact', 'callback_data' => 'cb:bep'],
                ['text' => '💰 Detail Keuangan', 'callback_data' => 'cb:finance'],
            ],
            [
                ['text' => '🤝 Diskusi Tim Ahli', 'callback_data' => 'cb:roles'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ];
    replyTg($token, $chatId, implode("\n", $out), $kb);
}

function sendFinanceCard($pdo, $token, $chatId) {
    $ym = date('Y-m');
    // Hitung saldo kumulatif all-time tiap dompet (termasuk transfer antar dompet)
    $allRows = $pdo->query("SELECT tx_type, pot, COALESCE(SUM(amount),0) AS s FROM finance_transactions GROUP BY tx_type, pot")->fetchAll();
    $pots = [];
    foreach ($allRows as $r) {
        $amt = (float)$r['s'];
        $pot = $r['pot'] ?: 'operasional';
        if (!isset($pots[$pot])) $pots[$pot] = 0;
        if ($r['tx_type'] === 'income' || $r['tx_type'] === 'transfer_in') {
            $pots[$pot] += $amt;
        } else {
            $pots[$pot] -= $amt;
        }
    }
    $saldoPribadi = 0;
    $saldoSawah = 0;
    foreach ($pots as $k => $v) {
        if ($k === 'sawah' || preg_match('/sawah|tani|padi/i', $k)) $saldoSawah += $v;
        else $saldoPribadi += $v;
    }

    // Arus kas bulan ini (tanpa transfer internal)
    $mRows = $pdo->query("SELECT tx_type, COALESCE(SUM(amount),0) AS s FROM finance_transactions WHERE tx_date LIKE '{$ym}%' GROUP BY tx_type")->fetchAll();
    $inc = 0; $exp = 0;
    foreach ($mRows as $r) {
        if ($r['tx_type'] === 'income') $inc = (float)$r['s'];
        elseif ($r['tx_type'] === 'expense') $exp = (float)$r['s'];
    }

    $recent = $pdo->query("SELECT tx_type, pot, note, amount, tx_date FROM finance_transactions ORDER BY tx_date DESC, updated_at DESC LIMIT 5")->fetchAll();

    $out = [
        "💰 <b>RINGKASAN KEUANGAN</b>",
        "<i>" . date('M Y') . " · Saldo Kumulatif</i>",
        "━━━━━━━━━━━━━━",
        "👤 Saldo Pribadi: <b>" . rp($saldoPribadi) . "</b>",
        "🌾 Dana Sawah (Real): <b>" . rp($saldoSawah) . "</b>",
        "💎 Total Semua Dompet: <b>" . rp($saldoPribadi + $saldoSawah) . "</b>",
        "",
        "📊 <b>Arus Kas Bulan Ini:</b>",
        "• 🟢 Masuk: <b>" . rp($inc) . "</b>",
        "• 🔴 Keluar: <b>" . rp($exp) . "</b>",
    ];
    if ($pots) {
        $out[] = "";
        $out[] = "📂 <b>Rincian Dompet:</b>";
        foreach ($pots as $k => $v) {
            $ico = ($k === 'sawah' || preg_match('/sawah|tani|padi/i', $k)) ? '🌾' : '💳';
            $out[] = "• {$ico} " . ucfirst(esc($k)) . ": <b>" . rp($v) . "</b>";
        }
    }
    if ($recent) {
        $out[] = "";
        $out[] = "🧾 <b>5 Transaksi Terakhir:</b>";
        foreach ($recent as $t) {
            $ico = ($t['tx_type'] === 'income') ? '🟢 +' : (($t['tx_type'] === 'transfer_in' || $t['tx_type'] === 'transfer_out') ? '🔄 ' : '🔴 -');
            $out[] = "{$ico}" . rp($t['amount']) . " · " . esc($t['note']) . " <i>(" . esc($t['tx_date']) . ")</i>";
        }
    }
    $out[] = "";
    $out[] = "<i>Catat cepat:</i> <code>kopi 15rb</code> atau <code>/keluar operasional 50rb Bensin</code>";

    replyTg($token, $chatId, implode("\n", $out), [
        'inline_keyboard' => [
            [
                ['text' => '📒 Buku Utang', 'callback_data' => 'cb:debts'],
                ['text' => '📋 Laporan Lahan', 'callback_data' => 'cb:laporan'],
            ],
            [
                ['text' => '🌾 Status Sawah', 'callback_data' => 'cb:status'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ]);
}

function sendTodosCard($pdo, $token, $chatId) {
    $todos = $pdo->query('SELECT title, priority, due_date FROM todos WHERE done = 0 ORDER BY sort_order ASC LIMIT 12')->fetchAll();
    $out = [
        "✅ <b>DAFTAR TO-DO AKTIF</b>",
        "──────────────",
    ];
    if (!$todos) {
        $out[] = "🎉 Semua tugas beres! Tidak ada to-do yang tertunda.";
    } else {
        foreach ($todos as $t) {
            $ico = ($t['priority'] === 'high') ? '🔴' : '🟡';
            $due = !empty($t['due_date']) ? " <i>(" . esc($t['due_date']) . ")</i>" : '';
            $out[] = "{$ico} " . esc($t['title']) . $due;
        }
    }
    $out[] = "";
    $out[] = "<i>Tambah cepat:</i> <code>/todo Beli obat wereng</code>";
    replyTg($token, $chatId, implode("\n", $out), [
        'inline_keyboard' => [
            [
                ['text' => '🌾 Status Sawah', 'callback_data' => 'cb:status'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ]);
}

function sendModelsCard($pdo, $cfg, $token, $chatId) {
    $locked = getLockedModel($pdo);
    $models = discoverProviderModels($cfg);
    $preferred = ['deskboard-agronomist', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
    $ordered = [];
    foreach ($preferred as $pm) {
        if (in_array($pm, $models, true)) $ordered[] = $pm;
    }
    foreach ($models as $m) {
        if (!in_array($m, $ordered, true)) $ordered[] = $m;
    }
    $ordered = array_slice($ordered, 0, 6);

    $statusTxt = $locked !== ''
        ? "🔒 Terkunci ke: <code>" . esc($locked) . "</code>"
        : "⚡ Mode: <b>Auto (Fallback otomatis)</b>";

    $rows = [];
    $rows[] = [[
        'text' => ($locked === '' ? '✅ ' : '🔓 ') . 'Auto (Fallback Otomatis)',
        'callback_data' => 'cb:setmodel:',
    ]];
    foreach ($ordered as $m) {
        $rows[] = [[
            'text' => ($locked === $m ? '🔒 ' : '🤖 ') . $m,
            'callback_data' => 'cb:setmodel:' . substr($m, 0, 48),
        ]];
    }
    $rows[] = [['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu']];

    replyTg(
        $token,
        $chatId,
        "⚙️ <b>PILIH &amp; KUNCI MODEL AI</b>\n──────────────\n{$statusTxt}\n\nPilihan ini langsung tersinkron antara <b>Web Deskboard</b> dan <b>Telegram</b>.",
        ['inline_keyboard' => $rows]
    );
}

function sendFormatsCard($token, $chatId) {
    $msg = "📝 <b>FORMAT CATAT CEPAT</b>\n"
        . "──────────────\n"
        . "🌾 <b>Biaya Sawah:</b>\n<code>/biaya pupuk 450rb Urea 2 sak</code>\n\n"
        . "🧴 <b>Jurnal Perawatan Sawah:</b>\n<code>/jurnal semprot Amistartop | 20ml/tangki | sore</code>\n\n"
        . "🔴 <b>Pengeluaran Pribadi:</b>\n<code>/keluar operasional 50rb Bensin</code>\n"
        . "<i>(Pos: operasional, sawah, tabungan, darurat)</i>\n\n"
        . "🟢 <b>Pemasukan:</b>\n<code>/masuk tabungan 1jt Proyek</code>\n\n"
        . "✅ <b>Tambah To-Do:</b>\n<code>/todo Beli obat wereng</code>\n\n"
        . "📌 <b>Pin Memo ke Layar Tablet:</b>\n<code>/memo Judul | Isi catatan</code>\n\n"
        . "🤖 <b>Tanya AI:</b>\nLangsung ketik pertanyaanmu di chat ini (atau pakai <code>/tanya ...</code>).";
    replyTg($token, $chatId, $msg, [
        'inline_keyboard' => [[['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu']]],
    ]);
}

function sendDebtsCard($pdo, $token, $chatId) {
    try {
        $rows = $pdo->query('SELECT * FROM finance_debts ORDER BY debt_date DESC, id DESC LIMIT 15')->fetchAll();
    } catch (Exception $e) {
        $rows = [];
    }
    $utangSisa = 0;
    $piutangSisa = 0;
    $activeLines = [];
    foreach ($rows as $r) {
        $rem = max(0, (float)$r['total_amount'] - (float)$r['paid_amount']);
        if ($rem <= 0) continue;
        if ($r['debt_type'] === 'piutang') {
            $piutangSisa += $rem;
            $activeLines[] = "🟢 <b>Piutang</b> · " . esc($r['person']) . " — <b>" . rp($rem) . "</b>" . (!empty($r['note']) ? " <i>(" . esc($r['note']) . ")</i>" : '');
        } else {
            $utangSisa += $rem;
            $activeLines[] = "🔴 <b>Utang</b> · " . esc($r['person']) . " — <b>" . rp($rem) . "</b>" . (!empty($r['note']) ? " <i>(" . esc($r['note']) . ")</i>" : '');
        }
    }
    $out = [
        "📒 <b>BUKU UTANG &amp; PIUTANG</b>",
        "──────────────",
        "🔴 Sisa Utang Saya: <b>" . rp($utangSisa) . "</b>",
        "🟢 Sisa Piutang: <b>" . rp($piutangSisa) . "</b>",
        "",
    ];
    if (!$activeLines) {
        $out[] = "🎉 Tidak ada utang/piutang yang belum lunas.";
    } else {
        $out = array_merge($out, array_slice($activeLines, 0, 10));
    }
    $out[] = "";
    $out[] = "<i>Catat santai:</i> <code>utang Pak Budi 500rb pupuk</code> atau <code>piutang Andi 200rb</code>";
    replyTg($token, $chatId, implode("\n", $out), [
        'inline_keyboard' => [
            [
                ['text' => '💰 Keuangan', 'callback_data' => 'cb:finance'],
                ['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu'],
            ],
        ],
    ]);
}

function matchPlotFromText($pdo, $text) {
    $plots = [];
    try {
        $plots = $pdo->query('SELECT id, name, tanggal_tanam FROM sawah_plots ORDER BY sort_order ASC')->fetchAll();
    } catch (Exception $e) {}
    if (!$plots) return null;
    $low = mb_strtolower((string)$text, 'UTF-8');
    foreach ($plots as $p) {
        $pName = mb_strtolower(trim((string)$p['name']), 'UTF-8');
        if ($pName !== '' && mb_strpos($low, $pName, 0, 'UTF-8') !== false) {
            return $p;
        }
        // Cek kata unik dari nama petak (misal "kidul", "lor", "barat", "timur")
        $words = preg_split('/[^a-z0-9]+/u', $pName) ?: [];
        foreach ($words as $w) {
            if (strlen($w) < 3 || in_array($w, ['blok', 'petak', 'sawah', 'sewa', 'milik', 'utama', 'lahan'], true)) continue;
            if (preg_match('/\b' . preg_quote($w, '/') . '\b/u', $low)) {
                return $p;
            }
        }
    }
    return $plots[0];
}

function parseCasualTransaction($text) {
    $t = trim((string)$text);
    $low = mb_strtolower($t, 'UTF-8');
    // 1. Jangan pernah bajak pesan panjang (> 10 kata) atau multi-kalimat — hampir pasti diskusi/pertanyaan!
    $words = preg_split('/\s+/u', $t) ?: [];
    if (count($words) > 10 || strpos($t, "\n") !== false) {
        return null;
    }
    // 2. Jangan pernah bajak pertanyaan, diskusi, simulasi, analisis, atau kebingungan!
    if (
        strpos($t, '?') !== false
        || preg_match('/\b(berapa|gimana|bagaimana|kenapa|mengapa|apa|apakah|kapan|siapa|dimana|menurut|kira-kira|kira2|bingung|diskusi|saran|rekomendasi|evaluasi|analisis|analisa|audit|hitung|simulasi|bandingkan|kalau|kalo|jika|misal|misalkan|worth|untung|rugi|bep|rab|hpp|bulog|boros|wajar|normal|bocor|kebocoran|cek|coba|tolong|bantu|jelasin|jelaskan|kasih|mending|sebaiknya|haruskah|lebih baik|strategi|solusi|masalah|kendala|referensi|cari|baca|database|data gw|data saya|ga ya|gak ya|nggak|ngga|tidak ya|ya kan|dong|sih|nih|gimana ya)\b/u', $low)
    ) {
        return null;
    }
    // 3. Abaikan jika angka diikuti satuan non-uang (kg, ton, bata, bau, ha, hst, ml, liter, sak, hari, bulan, persen)
    if (preg_match('/\b\d+(?:[.,]\d+)?\s*(kg|ton|kw|kuintal|bata|bau|ha|hektar|hst|ml|l|liter|sak|karung|hari|minggu|bulan|tahun|%|persen|tangki)\b/i', $low)
        && !preg_match('/\b\d+(?:[.,]\d+)?\s*(jt|juta|rb|ribu|k)\b/i', $low)) {
        return null;
    }
    // Cari nominal: cth 180rb, 1.5jt, 50k, Rp250000, 250000
    if (!preg_match('/(?:rp\.?\s*)?\b(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)\b|(?:rp\.?\s*)\b(\d{4,9})\b|\b(\d{5,9})\b/i', $t, $m)) {
        return null;
    }
    $amount = 0;
    if (!empty($m[1]) && !empty($m[2])) {
        $num = (float)str_replace(',', '.', $m[1]);
        $unit = strtolower($m[2]);
        $amount = in_array($unit, ['jt', 'juta'], true) ? $num * 1000000 : $num * 1000;
    } elseif (!empty($m[3])) {
        $amount = (float)$m[3];
    } elseif (!empty($m[4])) {
        $amount = (float)$m[4];
    }
    if ($amount < 1000) return null;

    // Harus mengandung kata kunci transaksi / utang / sawah
    $hasAction = preg_match('/\b(catat|beli|bayar|keluar|jajan|makan|kopi|bensin|isi|sewa|upah|buruh|pupuk|urea|phonska|npk|kcl|obat|herbisida|fungisida|insektisida|semprot|benih|bibit|traktor|bajak|tandur|combine|panen|pompa|diesel|masuk|terima|gaji|gajian|jual|dapet|dapat|utang|hutang|piutang|pinjam|pinjem|kasbon)\b/i', $low);
    if (!$hasAction) return null;

    $note = trim(preg_replace('/(?:rp\.?\s*)?\b(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)\b|(?:rp\.?\s*)\b(\d{4,9})\b|\b(\d{5,9})\b/i', '', $t));
    $note = trim(preg_replace('/\s+/', ' ', $note));
    if ($note === '') $note = $t;

    // Deteksi Utang / Piutang
    if (preg_match('/\b(piutang|pinjam|pinjem)\b/i', $low) && !preg_match('/\b(saya pinjam|aku pinjam|utang|hutang)\b/i', $low)) {
        $person = preg_replace('/\b(catat|piutang|ke|dari|pinjam|pinjem|uang|duit|buat|untuk)\b/i', '', $note);
        $person = trim(preg_replace('/\s+/', ' ', $person)) ?: 'Pihak Lain';
        return ['kind' => 'piutang', 'amount' => $amount, 'person' => mb_substr($person, 0, 60), 'note' => $note, 'raw' => $t];
    }
    if (preg_match('/\b(utang|hutang|saya pinjam|aku pinjam)\b/i', $low)) {
        $person = preg_replace('/\b(catat|utang|hutang|ke|sama|di|saya|aku|pinjam|uang|duit|buat|untuk)\b/i', '', $note);
        $person = trim(preg_replace('/\s+/', ' ', $person)) ?: 'Pihak Lain';
        return ['kind' => 'utang', 'amount' => $amount, 'person' => mb_substr($person, 0, 60), 'note' => $note, 'raw' => $t];
    }

    // Deteksi Pemasukan
    if (preg_match('/\b(masuk|terima|gaji|gajian|jual|dapet|dapat|transfer masuk)\b/i', $low)) {
        $pot = preg_match('/\b(sawah|gabah|panen|padi)\b/i', $low) ? 'sawah' : (preg_match('/\btabungan\b/i', $low) ? 'tabungan' : 'operasional');
        return ['kind' => 'income', 'amount' => $amount, 'pot' => $pot, 'note' => $note, 'raw' => $t];
    }

    // Deteksi Biaya Sawah
    $sawahCats = [
        'pupuk' => '/\b(pupuk|urea|phonska|npk|kcl|sp36|sp-36|kompos|za)\b/i',
        'obat' => '/\b(obat|pestisida|herbisida|fungisida|insektisida|semprot|amistartop|virtako|pexalon|spontan|regent|envoy|lindomin|nominee|gibgro|furadan)\b/i',
        'bibit' => '/\b(bibit|benih|inpari|ciherang|gredel|bojeng|bongong)\b/i',
        'traktor' => '/\b(traktor|bajak|garu|luku|rotari)\b/i',
        'irigasi' => '/\b(irigasi|pompa|diesel|solar|air sawah)\b/i',
        'panen' => '/\b(combine|panen|angkut gabah|karung gabah)\b/i',
        'upah' => '/\b(upah|buruh|tandur|matun|ngarambet|borongan sawah)\b/i',
    ];
    foreach ($sawahCats as $cat => $rx) {
        if (preg_match($rx, $low)) {
            return ['kind' => 'sawah', 'amount' => $amount, 'category' => $cat, 'note' => $note, 'raw' => $t];
        }
    }

    return ['kind' => 'expense', 'amount' => $amount, 'pot' => 'operasional', 'note' => $note, 'raw' => $t];
}

function saveDraft($pdo, $draft) {
    $now = (int)round(microtime(true) * 1000);
    $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_pending_draft', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
    $st->execute([':v' => json_encode($draft, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), ':t' => $now]);
}

function loadDraft($pdo) {
    try {
        $r = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'tg_pending_draft' LIMIT 1")->fetch();
        if ($r) {
            $d = json_decode($r['setting_value'], true);
            if (is_array($d)) return $d;
        }
    } catch (Exception $e) {
        // ignore
    }
    return null;
}

function commitDraft($pdo, $draft, $overrideKind, $today, $nowMs) {
    $kind = $overrideKind ?: ($draft['kind'] ?? 'expense');
    $amount = (float)($draft['amount'] ?? 0);
    $note = substr((string)($draft['note'] ?? 'Catatan Telegram'), 0, 255);
    $rawTxt = (string)($draft['raw'] ?? $note);

    if ($kind === 'sawah') {
        $seasonRow = $pdo->query('SELECT id, name FROM sawah_seasons WHERE is_active = 1 LIMIT 1')->fetch();
        $seasonId = $seasonRow ? $seasonRow['id'] : 'mt-2026-1';
        $plotRow = matchPlotFromText($pdo, $rawTxt);
        $plotId = $plotRow ? $plotRow['id'] : 'plot-milik-1';
        $plotName = $plotRow ? $plotRow['name'] : 'Petak Utama';
        $cat = substr((string)($draft['category'] ?? 'lainnya'), 0, 64);
        $st = $pdo->prepare('INSERT INTO sawah_expenses (id, season_id, plot_id, category, note, amount, exp_date, updated_at) VALUES (:id, :sid, :pid, :cat, :note, :amt, :dt, :ts)');
        $st->execute([':id' => 'exp-tg-' . $nowMs, ':sid' => $seasonId, ':pid' => $plotId, ':cat' => $cat, ':note' => $note, ':amt' => $amount, ':dt' => $today, ':ts' => $nowMs]);
        bumpSection($pdo, 'sawahData');
        return "✅ <b>Tersimpan ke Biaya Sawah</b>\n• " . esc($note) . " (" . esc($cat) . ") — <b>" . rp($amount) . "</b>\n• Petak: <b>" . esc($plotName) . "</b>";
    }
    if ($kind === 'utang' || $kind === 'piutang') {
        $pdo->exec("CREATE TABLE IF NOT EXISTS finance_debts (id VARCHAR(64) NOT NULL PRIMARY KEY, debt_type VARCHAR(16) NOT NULL DEFAULT 'utang', person VARCHAR(120) NOT NULL, total_amount DOUBLE NOT NULL DEFAULT 0, paid_amount DOUBLE NOT NULL DEFAULT 0, due_date VARCHAR(16) NOT NULL DEFAULT '', note VARCHAR(255) NOT NULL DEFAULT '', debt_date VARCHAR(16) NOT NULL DEFAULT '', updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $person = substr((string)($draft['person'] ?? 'Pihak Lain'), 0, 120);
        $st = $pdo->prepare('INSERT INTO finance_debts (id, debt_type, person, total_amount, paid_amount, due_date, note, debt_date, updated_at) VALUES (:id, :tp, :p, :amt, 0, "", :nt, :dt, :ts)');
        $st->execute([':id' => 'debt-tg-' . $nowMs, ':tp' => $kind, ':p' => $person, ':amt' => $amount, ':nt' => $note, ':dt' => $today, ':ts' => $nowMs]);
        bumpSection($pdo, 'debts');
        $lbl = ($kind === 'piutang') ? 'Piutang' : 'Utang Saya';
        return "✅ <b>Tersimpan ke Buku Utang ({$lbl})</b>\n• " . esc($person) . " — <b>" . rp($amount) . "</b>";
    }
    $txType = ($kind === 'income') ? 'income' : 'expense';
    $pot = substr((string)($draft['pot'] ?? 'operasional'), 0, 32);
    $st = $pdo->prepare('INSERT INTO finance_transactions (id, tx_type, pot, note, amount, tx_date, updated_at) VALUES (:id, :t, :p, :n, :a, :d, :ts)');
    $st->execute([':id' => 'fin-tg-' . $nowMs, ':t' => $txType, ':p' => $pot, ':n' => $note, ':a' => $amount, ':d' => $today, ':ts' => $nowMs]);
    bumpSection($pdo, 'transactions');
    $sign = ($txType === 'income') ? '🟢 +' : '🔴 -';
    return "✅ <b>Tersimpan ke Keuangan</b>\n• <b>{$sign}" . rp($amount) . "</b> · " . esc($note) . " (" . ucfirst(esc($pot)) . ")";
}

function sendTelegramBackup($pdo, $token, $chatId) {
    if (!function_exists('curl_init')) {
        replyTg($token, $chatId, '❌ cURL tidak aktif di server untuk kirim file backup.');
        return;
    }
    $q = function ($sql) use ($pdo) {
        try { return $pdo->query($sql)->fetchAll(); } catch (Exception $e) { return []; }
    };
    $settings = null;
    try {
        $sr = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'global_settings' LIMIT 1")->fetch();
        if ($sr) $settings = json_decode($sr['setting_value'], true);
    } catch (Exception $e) {}
    $payload = [
        'version' => 3,
        'exportedAt' => date('c'),
        'settings' => $settings,
        'sawahData' => [
            'seasons' => $q('SELECT * FROM sawah_seasons ORDER BY sort_order ASC'),
            'plots' => $q('SELECT * FROM sawah_plots ORDER BY sort_order ASC'),
            'expenses' => $q('SELECT * FROM sawah_expenses ORDER BY exp_date DESC'),
            'harvests' => $q('SELECT * FROM sawah_harvests ORDER BY harvest_date DESC'),
            'logs' => $q('SELECT * FROM sawah_logs ORDER BY log_date DESC'),
            'kasbon' => $q('SELECT * FROM sawah_kasbon ORDER BY kasbon_date DESC'),
        ],
        'transactions' => $q('SELECT * FROM finance_transactions ORDER BY tx_date DESC'),
        'debts' => $q('SELECT * FROM finance_debts ORDER BY debt_date DESC'),
        'goals' => $q('SELECT * FROM goals ORDER BY sort_order ASC'),
        'plannerData' => [
            'events' => $q('SELECT * FROM calendar_events ORDER BY event_date ASC'),
            'todos' => $q('SELECT * FROM todos ORDER BY sort_order ASC'),
            'memos' => $q('SELECT * FROM memos ORDER BY pinned DESC, sort_order ASC'),
        ],
    ];
    $filename = 'deskboard-backup-' . date('Y-m-d') . '.json';
    $tmp = tempnam(sys_get_temp_dir(), 'dbk_');
    file_put_contents($tmp, json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $ch = curl_init("https://api.telegram.org/bot{$token}/sendDocument");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_POSTFIELDS => [
            'chat_id' => $chatId,
            'caption' => '💾 Backup Database Deskboard · ' . date('d M Y H:i') . ' WIB',
            'document' => new CURLFile($tmp, 'application/json', $filename),
        ],
    ]);
    curl_exec($ch);
    curl_close($ch);
    @unlink($tmp);
}

function getGroqVisionModels($pdo, $cfg, $aiKey) {
    $locked = getLockedModel($pdo);
    $pref = trim((string)($cfg['groq_vision_model'] ?? ''));
    $found = [];
    if (function_exists('curl_init')) {
        $ch = curl_init('https://api.groq.com/openai/v1/models');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $aiKey],
        ]);
        $raw = curl_exec($ch);
        curl_close($ch);
        $dec = json_decode((string)$raw, true);
        if (isset($dec['data']) && is_array($dec['data'])) {
            foreach ($dec['data'] as $item) {
                $id = (string)($item['id'] ?? '');
                if ($id !== '' && preg_match('/(qwen3\.[689]|qwen.*vl|vision|muse-spark|pixtral|llava|gemma-3|llama-4)/i', $id)) {
                    $found[] = $id;
                }
            }
        }
    }
    return array_values(array_unique(array_filter(array_merge([$locked, $pref], $found, ['qwen/qwen3.8-27b']))));
}

function diagnosePadiPhoto($pdo, $cfg, $token, $chatId, $fileId, $caption) {
    sendTyping($token, $chatId);
    $aiKey = trim((string)($cfg['groq_api_key'] ?? $cfg['ai_api_key'] ?? $cfg['gemini_api_key'] ?? ''));
    if ($aiKey === '' || !function_exists('curl_init')) {
        replyTg($token, $chatId, '❌ API key AI belum siap untuk diagnosa foto.');
        return;
    }
    $gf = json_decode((string)tgHttp("https://api.telegram.org/bot{$token}/getFile?file_id=" . rawurlencode($fileId)), true);
    $filePath = (string)($gf['result']['file_path'] ?? '');
    if ($filePath === '') {
        replyTg($token, $chatId, '❌ Gagal mengunduh foto dari Telegram.');
        return;
    }
    $imgBytes = tgHttp("https://api.telegram.org/file/bot{$token}/{$filePath}");
    if (!$imgBytes) {
        replyTg($token, $chatId, '❌ File foto kosong.');
        return;
    }
    $b64 = base64_encode($imgBytes);
    $kDiag = aiSearchKnowledgeDetailed(__DIR__ . '/knowledge', 'opt hama penyakit kresek blast sundep beluk wereng klowor bwd bahan aktif semprot ' . $caption, 1300, false);
    $knowledge = $kDiag['text'];
    $diagSources = array_merge(['Foto Telegram', 'DB Petak Sawah'], $kDiag['sources']);

    $plots = [];
    try { $plots = $pdo->query('SELECT name, varietas, tanggal_tanam FROM sawah_plots ORDER BY sort_order ASC LIMIT 3')->fetchAll(); } catch (Exception $e) {}
    $today = date('Y-m-d');
    $plotInfo = [];
    foreach ($plots as $p) {
        $hst = 0;
        if (!empty($p['tanggal_tanam'])) {
            $diff = (new DateTime($today))->diff(new DateTime($p['tanggal_tanam']));
            $hst = $diff->invert ? $diff->days : 0;
        }
        $plotInfo[] = "{$p['name']} ({$p['varietas']}, {$hst} HST)";
    }

    $sys = "Kamu adalah Dokter Padi AI spesialis Pantura Indramayu. Analisa foto padi ini secara ringkas & praktis dalam Bahasa Indonesia (judul **tebal** + poin bullet '- ', TANPA tabel markdown): 1) Kemungkinan Diagnosis, 2) Rekomendasi Bahan Aktif + Rotasi IRAC/FRAC & Jam Semprot Stomata (mengacu HANYA pada <knowledge_base>; JANGAN mengarang angka dosis, ingatkan cek label kemasan & PPL setempat), 3) Pencegahan AWD/BWD.";
    $usr = "Petak aktif: " . implode(', ', $plotInfo)
        . ($caption !== '' ? "\n<farmer_note>{$caption}</farmer_note>" : '')
        . ($knowledge !== '' ? "\n\n<knowledge_base>\n{$knowledge}\n</knowledge_base>" : '');

    $answer = null;
    $usedModel = '';
    $lockedV = getLockedModel($pdo);
    $gKeyV = trim((string)($cfg['gemini_api_key'] ?? ''));
    if ($lockedV !== '' && stripos($lockedV, 'gemini-') === 0 && $gKeyV !== '') {
        $isVtx = (substr($gKeyV, 0, 3) === 'AQ.');
        $vEndpoints = [
            'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($lockedV) . ':generateContent?key=' . rawurlencode($gKeyV),
        ];
        if ($isVtx) {
            $vEndpoints[] = 'https://aiplatform.googleapis.com/v1/publishers/google/models/' . rawurlencode($lockedV) . ':generateContent?key=' . rawurlencode($gKeyV);
        }
        $vGenCfg = ['temperature' => 0.35, 'maxOutputTokens' => 1150];
        if (stripos($lockedV, 'gemini-4-') === 0 || stripos($lockedV, 'gemini-3.8-') === 0) {
            $vGenCfg['thinkingConfig'] = ['thinkingLevel' => 'low'];
        }
        $vPayload = json_encode([
            'systemInstruction' => ['parts' => [['text' => $sys]]],
            'contents' => [[
                'role' => 'user',
                'parts' => [
                    ['text' => $usr],
                    ['inlineData' => ['mimeType' => 'image/jpeg', 'data' => $b64]],
                ],
            ]],
            'generationConfig' => $vGenCfg,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        foreach ($vEndpoints as $gUrl) {
            $ch = curl_init($gUrl);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_TIMEOUT => 35,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS => $vPayload,
            ]);
            $res = json_decode((string)curl_exec($ch), true);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code >= 200 && $code < 300 && isset($res['candidates'][0]['content']['parts'][0]['text'])) {
                $usedModel = $lockedV;
                $answer = trim((string)$res['candidates'][0]['content']['parts'][0]['text']);
                break;
            }
        }
    }
    if ($answer === null && substr($aiKey, 0, 4) === 'gsk_') {
        foreach (getGroqVisionModels($pdo, $cfg, $aiKey) as $vm) {
            $payload = [
                'model' => $vm,
                'messages' => [
                    ['role' => 'system', 'content' => $sys],
                    ['role' => 'user', 'content' => [
                        ['type' => 'text', 'text' => $usr],
                        ['type' => 'image_url', 'image_url' => ['url' => 'data:image/jpeg;base64,' . $b64]],
                    ]],
                ],
                'temperature' => 0.35,
                'max_tokens' => 900,
            ];
            if (stripos($vm, 'qwen/qwen3') === 0) {
                $payload['reasoning_effort'] = 'none';
            }
            $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $aiKey],
                CURLOPT_POSTFIELDS => json_encode($payload),
            ]);
            $res = json_decode((string)curl_exec($ch), true);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code >= 200 && $code < 300 && isset($res['choices'][0]['message']['content'])) {
                $usedModel = $vm;
                $rawAns = trim((string)$res['choices'][0]['message']['content']);
                $answer = trim((string)preg_replace('/<think>.*?<\/think>\s*/is', '', $rawAns));
                break;
            }
        }
    }

    if ($answer !== null) {
        $srcLine = !empty($diagSources) ? "\n<i>📚 Sumber: " . esc(implode(' · ', array_slice($diagSources, 0, 5))) . "</i>" : '';
        $msgHtml = "🩺 <b>DOKTER PADI AI</b>\n──────────────\n" . markdownToTgHtml($answer) . "\n{$srcLine}\n<i>⚡ Vision: " . esc($usedModel) . "</i>";
        sendLongTg($token, $chatId, $msgHtml, mainInlineMenu());
    } else {
        replyTg($token, $chatId, '❌ AI Vision sedang sibuk atau foto tidak dapat dianalisa. Coba kirim ulang foto lebih jelas.');
    }
}

function scanReceiptPhoto($pdo, $cfg, $token, $chatId, $fileId, $caption) {
    sendTyping($token, $chatId);
    $aiKey = trim((string)($cfg['groq_api_key'] ?? $cfg['ai_api_key'] ?? $cfg['gemini_api_key'] ?? ''));
    if ($aiKey === '' || !function_exists('curl_init')) {
        replyTg($token, $chatId, '❌ API key AI belum siap untuk scan nota.');
        return;
    }
    $gf = json_decode((string)tgHttp("https://api.telegram.org/bot{$token}/getFile?file_id=" . rawurlencode($fileId)), true);
    $filePath = (string)($gf['result']['file_path'] ?? '');
    if ($filePath === '') {
        replyTg($token, $chatId, '❌ Gagal mengunduh foto dari Telegram.');
        return;
    }
    $imgBytes = tgHttp("https://api.telegram.org/file/bot{$token}/{$filePath}");
    if (!$imgBytes) {
        replyTg($token, $chatId, '❌ File foto kosong.');
        return;
    }
    $b64 = base64_encode($imgBytes);
    $prompt = "Baca foto nota/struk belanja ini dan kembalikan HANYA JSON valid: "
        . '{"amount": angka_total_rupiah_integer, "kind": "sawah|expense", "category": "pupuk|obat|bibit|traktor|upah|irigasi|panen|lainnya", "note": "ringkasan barang/toko singkat maks 60 huruf"}. '
        . ($caption !== '' ? "Catatan user: {$caption}." : '')
        . " Jika ini nota pupuk/obat/pertanian set kind='sawah', selain itu kind='expense'.";

    $parsed = null;
    if (substr($aiKey, 0, 4) === 'gsk_') {
        $visionModels = getGroqVisionModels($pdo, $cfg, $aiKey);
        foreach ($visionModels as $vm) {
            $payload = [
                'model' => $vm,
                'messages' => [[
                    'role' => 'user',
                    'content' => [
                        ['type' => 'text', 'text' => $prompt],
                        ['type' => 'image_url', 'image_url' => ['url' => 'data:image/jpeg;base64,' . $b64]],
                    ],
                ]],
                'temperature' => 0.1,
                'max_tokens' => 300,
            ];
            if (stripos($vm, 'qwen/qwen3') === 0) {
                $payload['reasoning_effort'] = 'none';
            }
            $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $aiKey],
                CURLOPT_POSTFIELDS => json_encode($payload),
            ]);
            $res = json_decode((string)curl_exec($ch), true);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code >= 200 && $code < 300 && isset($res['choices'][0]['message']['content'])) {
                $rawTxt = trim((string)$res['choices'][0]['message']['content']);
                $rawTxt = trim((string)preg_replace('/<think>.*?<\/think>\s*/is', '', $rawTxt));
                $txt = preg_replace('/^```json\s*|\s*```$/i', '', $rawTxt);
                $d = json_decode($txt, true);
                if (is_array($d) && !empty($d['amount'])) {
                    $parsed = $d;
                    break;
                }
            }
        }
    }

    if (!$parsed || (float)$parsed['amount'] <= 0) {
        // Simpan file_id terakhir supaya user bisa 1-tap diagnosa sebagai foto padi
        $stLp = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_last_photo', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $stLp->execute([':v' => json_encode(['fileId' => $fileId, 'caption' => $caption]), ':t' => (int)round(microtime(true) * 1000)]);
        replyTg(
            $token,
            $chatId,
            "📸 Foto ini tidak terbaca sebagai nota/struk belanja.\nKalau ini <b>foto daun/hama padi</b>, ketuk tombol di bawah untuk diagnosa Dokter Padi AI:",
            ['inline_keyboard' => [
                [['text' => '🩺 Diagnosa sebagai Foto Padi', 'callback_data' => 'cb:diagnose_last_photo']],
                [['text' => '📋 Menu Utama', 'callback_data' => 'cb:menu']],
            ]]
        );
        return;
    }

    $draft = [
        'kind' => (($parsed['kind'] ?? '') === 'sawah') ? 'sawah' : 'expense',
        'amount' => (float)$parsed['amount'],
        'category' => (string)($parsed['category'] ?? 'lainnya'),
        'pot' => 'operasional',
        'note' => trim((string)($parsed['note'] ?? 'Scan Nota')),
        'raw' => $caption ?: 'Scan Nota',
    ];
    saveDraft($pdo, $draft);
    $lbl = ($draft['kind'] === 'sawah') ? '🌾 Biaya Sawah (' . ucfirst($draft['category']) . ')' : '🔴 Pengeluaran Keuangan';
    $altBtn = ($draft['kind'] === 'sawah')
        ? ['text' => '💰 Simpan ke Keuangan', 'callback_data' => 'cb:confirm_draft:expense']
        : ['text' => '🌾 Simpan ke Sawah', 'callback_data' => 'cb:confirm_draft:sawah'];
    replyTg(
        $token,
        $chatId,
        "📸 <b>HASIL SCAN NOTA / STRUK</b>\n──────────────\n• Jenis: <b>{$lbl}</b>\n• Total: <b>" . rp($draft['amount']) . "</b>\n• Item: " . esc($draft['note']) . "\n\nSimpan ke Deskboard?",
        [
            'inline_keyboard' => [
                [['text' => '✅ Simpan', 'callback_data' => 'cb:confirm_draft'], $altBtn],
                [['text' => '❌ Batal', 'callback_data' => 'cb:cancel_draft']],
            ],
        ]
    );
}

function sendMainMenu($pdo, $token, $chatId) {
    $locked = getLockedModel($pdo);
    $activeRole = getTgActiveRole($pdo);
    $roles = aiRolesCatalog();
    $roleInfo = $roles[$activeRole] ?? $roles['panel'];
    $modelInfo = $locked !== '' ? "🔒 Model: <code>" . esc($locked) . "</code>" : "⚡ Model: <b>Auto</b>";
    $welcome = "🌿 <b>DESKBOARD TIM AHLI AI</b>\n"
        . "──────────────\n"
        . "Peran aktif: <b>{$roleInfo['emoji']} " . esc($roleInfo['name']) . "</b>\n"
        . "Langsung ketik pertanyaan/curhatan apa saja tentang sawah, RAB/BEP, keuangan, atau audit—AI membaca <b>100% database MySQL</b> kamu!\n\n"
        . "<i>Ganti peran cepat:</i> <code>/panel</code> · <code>/keuangan</code> · <code>/pertanian</code> · <code>/auditor</code> · <code>/bep</code>\n"
        . $modelInfo;
    replyTg($token, $chatId, $welcome, mainInlineMenu());
}

$pdo = connectDb($cfg);
if (!$pdo) {
    if ($callbackId !== '') answerCallback($token, $callbackId, 'Koneksi DB gagal.');
    replyTg($token, $chatId, '❌ Koneksi MySQL gagal.');
    echo json_encode(['ok' => false]);
    exit;
}

$today = date('Y-m-d');
$nowMs = (int)round(microtime(true) * 1000);

// ---------- HANDLE INLINE BUTTON CALLBACKS ----------
if ($cb) {
    if ($callbackData === 'cb:menu') {
        answerCallback($token, $callbackId);
        sendMainMenu($pdo, $token, $chatId);
    } elseif ($callbackData === 'cb:roles') {
        answerCallback($token, $callbackId);
        sendRolesCard($pdo, $token, $chatId);
    } elseif ($callbackData === 'cb:bep') {
        answerCallback($token, $callbackId, 'Menghitung RAB & BEP exact...');
        sendRabBepCard($pdo, $token, $chatId);
    } elseif (strpos($callbackData, 'cb:setrole:') === 0) {
        $chosenRole = setTgActiveRole($pdo, substr($callbackData, strlen('cb:setrole:')));
        $roles = aiRolesCatalog();
        $ri = $roles[$chosenRole] ?? $roles['panel'];
        answerCallback($token, $callbackId, "Aktif: {$ri['name']}");
        replyTg(
            $token,
            $chatId,
            "✅ Peran aktif diganti ke: <b>{$ri['emoji']} " . esc($ri['name']) . "</b>\n<i>" . esc($ri['desc']) . "</i>\n\nLangsung ketik pertanyaan atau kebingunganmu sekarang!",
            aiQuickInlineMenu($chosenRole)
        );
    } elseif (strpos($callbackData, 'cb:reask:') === 0) {
        $targetRole = aiNormalizeRole(substr($callbackData, strlen('cb:reask:')));
        $lastQ = loadTgLastQuestion($pdo);
        $roles = aiRolesCatalog();
        $ri = $roles[$targetRole] ?? $roles['panel'];
        if ($lastQ === '') {
            answerCallback($token, $callbackId, 'Belum ada pertanyaan sebelumnya');
            sendRolesCard($pdo, $token, $chatId);
        } else {
            answerCallback($token, $callbackId, "Menanyakan ke {$ri['name']}...");
            runAiQuestion($pdo, $cfg, $token, $chatId, $lastQ, $today, $targetRole);
        }
    } elseif ($callbackData === 'cb:reask_web') {
        $lastQ = loadTgLastQuestion($pdo);
        if ($lastQ === '') {
            answerCallback($token, $callbackId, 'Belum ada pertanyaan sebelumnya');
        } else {
            answerCallback($token, $callbackId, 'Mencari referensi web terpercaya...');
            runAiQuestion($pdo, $cfg, $token, $chatId, $lastQ, $today, getTgActiveRole($pdo), 'force');
        }
    } elseif ($callbackData === 'cb:status') {
        answerCallback($token, $callbackId, 'Memuat status...');
        sendStatusCard($pdo, $token, $chatId, $today);
    } elseif ($callbackData === 'cb:laporan') {
        answerCallback($token, $callbackId, 'Memuat laporan cek lahan...');
        sendLaporanCekLahanCard($pdo, $token, $chatId, $today);
    } elseif ($callbackData === 'cb:finance') {
        answerCallback($token, $callbackId, 'Memuat keuangan...');
        sendFinanceCard($pdo, $token, $chatId);
    } elseif ($callbackData === 'cb:debts') {
        answerCallback($token, $callbackId, 'Memuat buku utang...');
        sendDebtsCard($pdo, $token, $chatId);
    } elseif ($callbackData === 'cb:backup') {
        answerCallback($token, $callbackId, 'Menyiapkan file backup...');
        sendTelegramBackup($pdo, $token, $chatId);
    } elseif ($callbackData === 'cb:dokter_padi') {
        answerCallback($token, $callbackId, 'Mode Dokter Padi aktif');
        $stDm = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_photo_mode', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $stDm->execute([':v' => json_encode(['mode' => 'dokter', 'ts' => time()]), ':t' => $nowMs]);
        replyTg(
            $token,
            $chatId,
            "🩺 <b>MODE DOKTER PADI AKTIF (10 menit)</b>\n──────────────\nLangsung kirim <b>foto daun/batang/rumpun padi</b> sekarang (tanpa caption pun langsung didiagnosa).\nBoleh tambah catatan singkat di caption, cth: <i>pucuk kuning 3 hari, banyak ngengat</i>.\n\n<i>⚡ Vision AI + Referensi Panduan Padi Indramayu</i>"
        );
    } elseif ($callbackData === 'cb:diagnose_last_photo') {
        answerCallback($token, $callbackId, 'Menganalisa foto padi...');
        $lp = null;
        try {
            $r = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'tg_last_photo' LIMIT 1")->fetch();
            if ($r) $lp = json_decode($r['setting_value'], true);
        } catch (Exception $e) {}
        if ($lp && !empty($lp['fileId'])) {
            diagnosePadiPhoto($pdo, $cfg, $token, $chatId, $lp['fileId'], (string)($lp['caption'] ?? ''));
        } else {
            replyTg($token, $chatId, '⚠️ Foto terakhir tidak ditemukan. Kirim foto padi dengan caption <code>cek padi</code>.');
        }
    } elseif ($callbackData === 'cb:cancel_draft') {
        $pdo->exec("DELETE FROM app_settings WHERE setting_key = 'tg_pending_draft'");
        answerCallback($token, $callbackId, 'Dibatalkan');
        replyTg($token, $chatId, "❌ Pencatatan dibatalkan.");
    } elseif ($callbackData === 'cb:ask_draft') {
        $draft = loadDraft($pdo);
        $pdo->exec("DELETE FROM app_settings WHERE setting_key = 'tg_pending_draft'");
        answerCallback($token, $callbackId, 'Menanyakan ke AI...');
        if ($draft && !empty($draft['raw'])) {
            runAiQuestion($pdo, $cfg, $token, $chatId, $draft['raw'], $today);
        }
    } elseif (strpos($callbackData, 'cb:confirm_draft') === 0) {
        $draft = loadDraft($pdo);
        if (!$draft) {
            answerCallback($token, $callbackId, 'Draft sudah kedaluwarsa');
            replyTg($token, $chatId, "⚠️ Draft catatan tidak ditemukan atau sudah disimpan.");
        } else {
            $override = '';
            if (strpos($callbackData, 'cb:confirm_draft:') === 0) {
                $override = trim(substr($callbackData, strlen('cb:confirm_draft:')));
            }
            $resMsg = commitDraft($pdo, $draft, $override, $today, $nowMs);
            $pdo->exec("DELETE FROM app_settings WHERE setting_key = 'tg_pending_draft'");
            answerCallback($token, $callbackId, 'Tersimpan!');
            replyTg($token, $chatId, $resMsg, mainInlineMenu());
        }
    } elseif ($callbackData === 'cb:todos') {
        answerCallback($token, $callbackId);
        sendTodosCard($pdo, $token, $chatId);
    } elseif ($callbackData === 'cb:models') {
        answerCallback($token, $callbackId, 'Memuat daftar model...');
        sendModelsCard($pdo, $cfg, $token, $chatId);
    } elseif ($callbackData === 'cb:formats') {
        answerCallback($token, $callbackId);
        sendFormatsCard($token, $chatId);
    } elseif ($callbackData === 'cb:ai_reset') {
        aiClearRoleHistory($pdo, 'tg', '');
        answerCallback($token, $callbackId, 'Obrolan direset!');
        replyTg($token, $chatId, "🆕 <b>Topik baru siap!</b>\nRiwayat diskusi semua peran di Telegram sudah dibersihkan. Silakan kirim pertanyaan baru.");
    } elseif ($callbackData === 'cb:ai_menu') {
        answerCallback($token, $callbackId);
        sendRolesCard($pdo, $token, $chatId);
    } elseif (strpos($callbackData, 'cb:setmodel:') === 0) {
        $chosen = trim(substr($callbackData, strlen('cb:setmodel:')));
        setLockedModel($pdo, $chosen);
        answerCallback($token, $callbackId, $chosen !== '' ? "Terkunci: {$chosen}" : 'Mode Auto aktif');
        $label = $chosen !== '' ? "🔒 Model AI dikunci ke:\n<code>" . esc($chosen) . "</code>" : "⚡ Model AI dikembalikan ke mode <b>Auto</b>.";
        replyTg($token, $chatId, "✅ {$label}\n\n<i>Berlaku otomatis di Web Deskboard &amp; Telegram.</i>", mainInlineMenu());
    } elseif (strpos($callbackData, 'cb:ask:') === 0) {
        $preset = substr($callbackData, strlen('cb:ask:'));
        $presetMap = [
            'panel_all' => ['role' => 'panel', 'q' => 'Bantu saya evaluasi menyeluruh kondisi sawah, RAB/BEP, arus kas dompet, dan temuan audit hari ini, lalu beri prioritas tindakan paling penting minggu ini.'],
            'hst' => ['role' => 'pertanian', 'q' => 'Evaluasi kondisi HST semua petak sawah saya hari ini, cek fase pertumbuhan, kebutuhan pupuk susulan/BWD, jadwal AWD, cuaca live & aman tidaknya untuk semprot hari ini.'],
            'bep' => ['role' => 'keuangan', 'q' => 'Bedah lengkap RAB operasional + sewa per petak dan total, BEP harga & volume vs HPP Bulog Rp6.500/kg, bandingkan dengan pengeluaran riil Dompet Sawah, serta simulasi profit & bagi hasil Catu 6:1.'],
            'opt' => ['role' => 'pertanian', 'q' => 'Berdasarkan HST sawah, cuaca live, dan jurnal perawatan terakhir saya, apa risiko hama/penyakit (penggerek/sundep/beluk, WBC, kresek, blast, walang sangit) yang perlu diwaspadai sekarang dan rekomendasi bahan aktif + rotasi IRAC/FRAC?'],
            'audit' => ['role' => 'auditor', 'q' => 'Lakukan audit menyeluruh atas seluruh data sawah & keuangan saya di database: cek selisih RAB vs kas riil, risiko BEP, anomali biaya per bau, potensi duplikat transaksi, kasbon & utang jatuh tempo, serta beri checklist perbaikannya.'],
            'var' => ['role' => 'pertanian', 'q' => 'Berikan ringkasan rekomendasi varietas unggul Indramayu (Inpari 32/33, Gredel, Bojeng 03, IF16) dan strategi musim Rendengan vs Sadon (termasuk asuransi AUTP & hindari Yarnen).'],
        ];
        $picked = $presetMap[$preset] ?? ['role' => getTgActiveRole($pdo), 'q' => 'Berikan ringkasan singkat kondisi sawah dan keuangan saya hari ini.'];
        answerCallback($token, $callbackId, 'Menanyakan ke Tim Ahli...');
        runAiQuestion($pdo, $cfg, $token, $chatId, $picked['q'], $today, $picked['role']);
    } else {
        answerCallback($token, $callbackId);
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- HANDLE PHOTO (DOKTER PADI JIKA MODE DOKTER AKTIF / CAPTION PADI, SELAINNYA SCAN NOTA) ----------
if ($photoFileId !== '') {
    $capLow = mb_strtolower($photoCaption, 'UTF-8');
    $dokterModeActive = false;
    try {
        $pmRow = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'tg_photo_mode' LIMIT 1")->fetch();
        if ($pmRow) {
            $pm = json_decode((string)$pmRow['setting_value'], true);
            if (is_array($pm) && ($pm['mode'] ?? '') === 'dokter' && (time() - (int)($pm['ts'] ?? 0)) <= 600) {
                $dokterModeActive = true;
                $pdo->exec("DELETE FROM app_settings WHERE setting_key = 'tg_photo_mode'");
            }
        }
    } catch (Exception $e) {}

    if ($dokterModeActive || preg_match('/\b(padi|daun|batang|hama|penyakit|diagnosa|dokter|cek|kuning|bercak|wereng|kresek|blast|sundep|beluk|klowor|walang|tikus|ulat|sawah|tanaman)\b/i', $capLow)) {
        diagnosePadiPhoto($pdo, $cfg, $token, $chatId, $photoFileId, $photoCaption);
    } else {
        scanReceiptPhoto($pdo, $cfg, $token, $chatId, $photoFileId, $photoCaption);
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- HANDLE REPLY KEYBOARD SHORTCUTS ----------
if ($text === '🩺 Dokter Padi') {
    $stDm = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_photo_mode', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
    $stDm->execute([':v' => json_encode(['mode' => 'dokter', 'ts' => time()]), ':t' => $nowMs]);
    replyTg(
        $token,
        $chatId,
        "🩺 <b>MODE DOKTER PADI AKTIF (10 menit)</b>\n──────────────\nLangsung kirim <b>foto daun/batang/rumpun padi</b> sekarang (tanpa caption pun langsung didiagnosa).\nBoleh tambah catatan singkat di caption, cth: <i>daun menguning dari ujung, umur 30 HST</i>.\n\n<i>⚡ Vision AI + Referensi Panduan Padi Indramayu</i>"
    );
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '🌾 Status Sawah') {
    sendStatusCard($pdo, $token, $chatId, $today);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '📊 RAB & BEP') {
    sendRabBepCard($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '📋 Laporan Lahan') {
    sendLaporanCekLahanCard($pdo, $token, $chatId, $today);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '💰 Keuangan') {
    sendFinanceCard($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '✅ To-Do') {
    sendTodosCard($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '⚙️ Model AI') {
    sendModelsCard($pdo, $cfg, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '🤖 Tanya AI' || $text === '🤝 Tim Ahli AI') {
    sendRolesCard($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}
if ($text === '📋 Menu') {
    sendMainMenu($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}

$parts = preg_split('/\s+/', $text);
$cmd = strtolower(preg_replace('/@.+$/', '', $parts[0] ?? ''));
$rest = trim(substr($text, strlen($parts[0] ?? '')));

// ---------- /start, /help, /menu ----------
if ($cmd === '/start' || $cmd === '/help' || $cmd === '/menu') {
    replyTg($token, $chatId, "👋 <b>Menu Deskboard aktif!</b> Gunakan tombol di bawah layar atau langsung ngobrol santai dengan Tim Ahli AI.", mainReplyKeyboard());
    sendMainMenu($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /peran, /role, /tim ----------
if ($cmd === '/peran' || $cmd === '/role' || $cmd === '/tim') {
    if ($rest !== '') {
        $chosen = setTgActiveRole($pdo, $rest);
        $ri = aiRolesCatalog()[$chosen];
        replyTg($token, $chatId, "✅ Peran aktif: <b>{$ri['emoji']} " . esc($ri['name']) . "</b>\n<i>" . esc($ri['desc']) . "</i>", aiQuickInlineMenu($chosen));
    } else {
        sendRolesCard($pdo, $token, $chatId);
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /panel, /keuangan, /pertanian, /agronom, /auditor, /audit ----------
if (in_array($cmd, ['/panel', '/keuangan', '/pertanian', '/agronom', '/auditor', '/audit'], true)) {
    $roleMap = [
        '/panel' => 'panel',
        '/keuangan' => 'keuangan',
        '/pertanian' => 'pertanian',
        '/agronom' => 'pertanian',
        '/auditor' => 'auditor',
        '/audit' => 'auditor',
    ];
    $targetRole = $roleMap[$cmd];
    if ($rest !== '') {
        runAiQuestion($pdo, $cfg, $token, $chatId, $rest, $today, $targetRole);
    } elseif ($cmd === '/audit') {
        runAiQuestion($pdo, $cfg, $token, $chatId, 'Lakukan audit menyeluruh atas seluruh data sawah & keuangan saya di database: evaluasi selisih RAB vs kas riil, risiko BEP vs HPP Bulog, anomali biaya per bau, potensi duplikat transaksi, kasbon & utang jatuh tempo, serta checklist perbaikan prioritas.', $today, 'auditor');
    } else {
        setTgActiveRole($pdo, $targetRole);
        $ri = aiRolesCatalog()[$targetRole];
        replyTg(
            $token,
            $chatId,
            "✅ Mode <b>{$ri['emoji']} " . esc($ri['name']) . "</b> aktif!\n<i>" . esc($ri['desc']) . "</i>\n\nLangsung ketik pertanyaanmu di chat ini (atau tulis langsung setelah perintah, cth: <code>{$cmd} cek kondisi sawah saya</code>).",
            aiQuickInlineMenu($targetRole)
        );
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /bep, /rab ----------
if ($cmd === '/bep' || $cmd === '/rab') {
    if ($rest !== '') {
        runAiQuestion($pdo, $cfg, $token, $chatId, "Analisis RAB & BEP: {$rest}", $today, 'keuangan');
    } else {
        sendRabBepCard($pdo, $token, $chatId);
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /laporan, /ceklahan ----------
if ($cmd === '/laporan') {
    sendLaporanCekLahanCard($pdo, $token, $chatId, $today);
    echo json_encode(['ok' => true]);
    exit;
}
if ($cmd === '/ceklahan') {
    if ($rest === '') {
        sendLaporanCekLahanCard($pdo, $token, $chatId, $today);
    } else {
        $seasonRow = $pdo->query('SELECT id FROM sawah_seasons WHERE is_active = 1 LIMIT 1')->fetch();
        $seasonId = $seasonRow ? $seasonRow['id'] : 'mt-2026-1';
        $plotRow = matchPlotFromText($pdo, $rest);
        $plotId = $plotRow ? $plotRow['id'] : 'plot-milik-1';
        $plotName = $plotRow ? $plotRow['name'] : 'Petak Utama';
        $hst = 0;
        if ($plotRow && !empty($plotRow['tanggal_tanam'])) {
            $diff = (new DateTime($today))->diff(new DateTime($plotRow['tanggal_tanam']));
            $hst = $diff->invert ? $diff->days : 0;
        }
        $st = $pdo->prepare('INSERT INTO sawah_logs (id, season_id, plot_id, log_date, hst, log_type, product, dose, note, updated_at) VALUES (:id, :sid, :pid, :dt, :hst, :tp, :prod, :dose, :nt, :ts)');
        $st->execute([
            ':id' => 'log-tg-' . $nowMs,
            ':sid' => $seasonId,
            ':pid' => $plotId,
            ':dt' => $today,
            ':hst' => $hst,
            ':tp' => 'pengecekan',
            ':prod' => 'Cek Lahan Telegram',
            ':dose' => "{$hst} HST",
            ':nt' => substr($rest, 0, 255),
            ':ts' => $nowMs,
        ]);
        bumpSection($pdo, 'sawahData');
        replyTg(
            $token,
            $chatId,
            "✅ <b>Cek Lahan Tersimpan!</b>\n━━━━━━━━━━━━━━\n• Petak: <b>" . esc($plotName) . "</b> ({$hst} HST)\n• Catatan: " . esc($rest) . "\n\n<i>Otomatis tersinkron ke Jurnal Web Deskboard.</i>",
            ['inline_keyboard' => [[['text' => '📋 Lihat Laporan Lahan', 'callback_data' => 'cb:laporan'], ['text' => '📋 Menu', 'callback_data' => 'cb:menu']]]]
        );
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /baru, /reset ----------
if ($cmd === '/baru' || $cmd === '/reset') {
    aiClearRoleHistory($pdo, 'tg', '');
    replyTg($token, $chatId, "🆕 <b>Topik baru siap!</b>\nRiwayat percakapan semua peran sudah dibersihkan. Langsung ketik pertanyaan barumu.");
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /dokter, /dokterpadi ----------
if ($cmd === '/dokter' || $cmd === '/dokterpadi') {
    if ($rest !== '') {
        runAiQuestion($pdo, $cfg, $token, $chatId, "Diagnosa Dokter Padi (gejala): {$rest}", $today, 'pertanian');
    } else {
        $stDm = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('tg_photo_mode', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $stDm->execute([':v' => json_encode(['mode' => 'dokter', 'ts' => time()]), ':t' => $nowMs]);
        replyTg(
            $token,
            $chatId,
            "🩺 <b>MODE DOKTER PADI AKTIF (10 menit)</b>\n──────────────\nLangsung kirim <b>foto daun/batang/rumpun padi</b> sekarang (tanpa caption pun langsung didiagnosa).\nAtau ketik keluhan langsung: <code>/dokter pucuk daun kuning 35 HST</code>"
        );
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /model ----------
if ($cmd === '/model') {
    sendModelsCard($pdo, $cfg, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /tanya atau /ai <pertanyaan> ----------
if ($cmd === '/tanya' || $cmd === '/ai') {
    if ($rest === '') {
        sendRolesCard($pdo, $token, $chatId);
        echo json_encode(['ok' => true]);
        exit;
    }
    runAiQuestion($pdo, $cfg, $token, $chatId, $rest, $today);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /web <pertanyaan> (paksa cari referensi web terpercaya) ----------
if ($cmd === '/web' || $cmd === '/cari') {
    if ($rest === '') {
        replyTg($token, $chatId, "🌐 Ketik topik yang ingin dicari referensinya di web terpercaya (.go.id/.ac.id).\nContoh: <code>/web harga HET pupuk subsidi urea 2026</code>");
        echo json_encode(['ok' => true]);
        exit;
    }
    runAiQuestion($pdo, $cfg, $token, $chatId, $rest, $today, getTgActiveRole($pdo), 'force');
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /backup ----------
if ($cmd === '/backup') {
    sendTelegramBackup($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /utang ----------
if ($cmd === '/utang' || $cmd === '/piutang') {
    sendDebtsCard($pdo, $token, $chatId);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /status ----------
if ($cmd === '/status') {
    sendStatusCard($pdo, $token, $chatId, $today);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /biaya <kategori> <nominal> <keterangan> ----------
if ($cmd === '/biaya') {
    if (count($parts) < 3) {
        replyTg($token, $chatId, "Format: <code>/biaya pupuk 450rb Urea 2 sak Blok Lor</code>");
        echo json_encode(['ok' => true]);
        exit;
    }
    $cat = substr(strtolower($parts[1]), 0, 64);
    $amount = parseAmount($parts[2]);
    $note = trim(implode(' ', array_slice($parts, 3))) ?: ucfirst($cat);
    if ($amount <= 0) {
        replyTg($token, $chatId, "❌ Nominal tidak valid. Contoh: <code>450000</code> atau <code>450rb</code>.");
        echo json_encode(['ok' => true]);
        exit;
    }

    $seasonRow = $pdo->query('SELECT id, name FROM sawah_seasons WHERE is_active = 1 LIMIT 1')->fetch();
    $seasonId = $seasonRow ? $seasonRow['id'] : 'mt-2026-1';
    $plotRow = matchPlotFromText($pdo, $note);
    $plotId = $plotRow ? $plotRow['id'] : 'plot-milik-1';

    $st = $pdo->prepare('INSERT INTO sawah_expenses (id, season_id, plot_id, category, note, amount, exp_date, updated_at) VALUES (:id, :sid, :pid, :cat, :note, :amt, :dt, :ts)');
    $st->execute([
        ':id' => 'exp-tg-' . $nowMs,
        ':sid' => $seasonId,
        ':pid' => $plotId,
        ':cat' => $cat,
        ':note' => substr($note, 0, 255),
        ':amt' => $amount,
        ':dt' => $today,
        ':ts' => $nowMs,
    ]);
    bumpSection($pdo, 'sawahData');
    replyTg(
        $token,
        $chatId,
        "✅ <b>BIAYA SAWAH TERSIMPAN</b>\n──────────────\n• Item: <b>" . esc($note) . "</b> (" . esc($cat) . ")\n• Nominal: <b>" . rp($amount) . "</b>\n• Petak: " . esc($plotRow['name'] ?? '-') . " · " . esc($seasonRow['name'] ?? 'Musim Aktif'),
        ['inline_keyboard' => [[['text' => '📊 RAB & BEP', 'callback_data' => 'cb:bep'], ['text' => '📋 Menu', 'callback_data' => 'cb:menu']]]]
    );
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /keluar atau /masuk <pos> <nominal> <keterangan> ----------
if ($cmd === '/keluar' || $cmd === '/masuk') {
    if (count($parts) < 3) {
        replyTg($token, $chatId, "Format: <code>{$cmd} operasional 50rb Bensin</code>\nPos: operasional, sawah, tabungan, darurat");
        echo json_encode(['ok' => true]);
        exit;
    }
    $pot = strtolower($parts[1]);
    if (!in_array($pot, ['operasional', 'sawah', 'tabungan', 'darurat'], true)) {
        $pot = 'operasional';
    }
    $amount = parseAmount($parts[2]);
    $note = trim(implode(' ', array_slice($parts, 3))) ?: ($cmd === '/masuk' ? 'Pemasukan' : 'Pengeluaran');
    if ($amount <= 0) {
        replyTg($token, $chatId, "❌ Nominal tidak valid.");
        echo json_encode(['ok' => true]);
        exit;
    }
    $type = ($cmd === '/masuk') ? 'income' : 'expense';
    $st = $pdo->prepare('INSERT INTO finance_transactions (id, tx_type, pot, note, amount, tx_date, updated_at) VALUES (:id, :t, :p, :n, :a, :d, :ts)');
    $st->execute([
        ':id' => 'fin-tg-' . $nowMs,
        ':t' => $type,
        ':p' => $pot,
        ':n' => substr($note, 0, 255),
        ':a' => $amount,
        ':d' => $today,
        ':ts' => $nowMs,
    ]);
    bumpSection($pdo, 'transactions');
    $sign = ($type === 'income') ? '🟢 +' : '🔴 -';
    replyTg(
        $token,
        $chatId,
        "✅ <b>TRANSAKSI TERCATAT</b>\n──────────────\n• Nominal: <b>{$sign}" . rp($amount) . "</b>\n• Catatan: " . esc($note) . "\n• Pos: " . ucfirst(esc($pot)),
        ['inline_keyboard' => [[['text' => '💰 Lihat Keuangan', 'callback_data' => 'cb:finance'], ['text' => '📋 Menu', 'callback_data' => 'cb:menu']]]]
    );
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /todo <judul> ----------
if ($cmd === '/todo') {
    if ($rest === '') {
        replyTg($token, $chatId, "Format: <code>/todo Beli obat wereng</code>");
        echo json_encode(['ok' => true]);
        exit;
    }
    $st = $pdo->prepare("INSERT INTO todos (id, title, done, priority, due_date, repeat_days, sort_order, updated_at) VALUES (:id, :t, 0, 'normal', :d, 0, -1, :ts)");
    $st->execute([':id' => 'todo-tg-' . $nowMs, ':t' => substr($rest, 0, 200), ':d' => $today, ':ts' => $nowMs]);
    bumpSection($pdo, 'plannerData');
    replyTg(
        $token,
        $chatId,
        "✅ <b>TO-DO DITAMBAHKAN</b>\n• " . esc($rest),
        ['inline_keyboard' => [[['text' => '✅ Daftar To-Do', 'callback_data' => 'cb:todos'], ['text' => '📋 Menu', 'callback_data' => 'cb:menu']]]]
    );
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /memo <judul> | <isi> ----------
if ($cmd === '/memo') {
    if ($rest === '') {
        replyTg($token, $chatId, "Format: <code>/memo Judul | Isi memo</code>");
        echo json_encode(['ok' => true]);
        exit;
    }
    $segs = explode('|', $rest, 2);
    $title = count($segs) === 2 ? trim($segs[0]) : 'Memo Telegram';
    $content = count($segs) === 2 ? trim($segs[1]) : trim($segs[0]);
    $pdo->exec('UPDATE memos SET pinned = 0');
    $st = $pdo->prepare('INSERT INTO memos (id, title, content, pinned, sort_order, updated_at) VALUES (:id, :t, :c, 1, -1, :ts)');
    $st->execute([':id' => 'memo-tg-' . $nowMs, ':t' => substr($title, 0, 160), ':c' => $content, ':ts' => $nowMs]);
    bumpSection($pdo, 'plannerData');
    replyTg($token, $chatId, "📌 <b>MEMO TERSEMAT KE TABLET</b>\n──────────────\n<b>" . esc($title) . "</b>\n" . esc($content), mainInlineMenu());
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- /jurnal <jenis> <produk> | <dosis> | <catatan> ----------
if ($cmd === '/jurnal') {
    if (count($parts) < 3) {
        replyTg($token, $chatId, "Format: <code>/jurnal semprot Amistartop | 20ml/tangki | Blok Kidul sore hari</code>");
        echo json_encode(['ok' => true]);
        exit;
    }
    $type = substr(strtolower($parts[1]), 0, 32);
    $afterType = trim(substr($rest, strlen($parts[1])));
    $segs = array_map('trim', explode('|', $afterType));
    $product = $segs[0] ?? '';
    $dose = $segs[1] ?? '';
    $note = $segs[2] ?? '';

    $seasonRow = $pdo->query('SELECT id FROM sawah_seasons WHERE is_active = 1 LIMIT 1')->fetch();
    $seasonId = $seasonRow ? $seasonRow['id'] : 'mt-2026-1';
    $plotRow = matchPlotFromText($pdo, $afterType);
    $plotId = $plotRow ? $plotRow['id'] : 'plot-milik-1';
    $hst = 0;
    if (!empty($plotRow['tanggal_tanam'])) {
        $diff = (new DateTime($today))->diff(new DateTime($plotRow['tanggal_tanam']));
        $hst = $diff->invert ? $diff->days : 0;
    }

    $st = $pdo->prepare('INSERT INTO sawah_logs (id, season_id, plot_id, log_date, hst, log_type, product, dose, note, updated_at) VALUES (:id, :sid, :pid, :dt, :hst, :tp, :pr, :ds, :nt, :ts)');
    $st->execute([
        ':id' => 'log-tg-' . $nowMs,
        ':sid' => $seasonId,
        ':pid' => $plotId,
        ':dt' => $today,
        ':hst' => $hst,
        ':tp' => $type,
        ':pr' => substr($product, 0, 140),
        ':ds' => substr($dose, 0, 100),
        ':nt' => substr($note, 0, 255),
        ':ts' => $nowMs,
    ]);
    bumpSection($pdo, 'sawahData');
    replyTg(
        $token,
        $chatId,
        "✅ <b>JURNAL SAWAH TERCATAT ({$hst} HST)</b>\n──────────────\n• Petak: <b>" . esc($plotRow['name'] ?? '-') . "</b>\n• Jenis: <b>" . ucfirst(esc($type)) . "</b>\n• Produk: " . esc($product) . ($dose !== '' ? "\n• Dosis: " . esc($dose) : '') . ($note !== '' ? "\n• Catatan: " . esc($note) : ''),
        ['inline_keyboard' => [[['text' => '🌾 Status Sawah', 'callback_data' => 'cb:status'], ['text' => '📋 Menu', 'callback_data' => 'cb:menu']]]]
    );
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- CHAT BEBAS FLEKSIBEL: GANTI PERAN NATURAL / CATAT CEPAT / DISKUSI TIM AHLI AI ----------
if (substr($text, 0, 1) !== '/') {
    $lowText = mb_strtolower($text, 'UTF-8');

    // 1. Ganti peran secara natural (misal: "ganti ke auditor", "mode keuangan", "panggil tim ahli")
    if (preg_match('/^(ganti|pindah|ubah|aktifkan|pakai|mode|panggil)\s+(ke\s+|peran\s+|mode\s+)?(panel|3 ahli|tiga ahli|tim ahli|ahli keuangan|keuangan|ahli pertanian|pertanian|agronom|auditor|audit)$/u', $lowText, $rm)) {
        $chosen = setTgActiveRole($pdo, $rm[3]);
        $ri = aiRolesCatalog()[$chosen];
        replyTg(
            $token,
            $chatId,
            "✅ Siap! Sekarang kamu ngobrol dengan <b>{$ri['emoji']} " . esc($ri['name']) . "</b>.\n<i>" . esc($ri['desc']) . "</i>\n\nSilakan langsung ceritakan pertanyaan atau hal yang lagi bikin bingung!",
            aiQuickInlineMenu($chosen)
        );
        echo json_encode(['ok' => true]);
        exit;
    }

    // 2. Deteksi catat cepat (hanya untuk log singkat yang jelas, TIDAK membajak diskusi/pertanyaan!)
    $draft = parseCasualTransaction($text);
    if ($draft !== null) {
        saveDraft($pdo, $draft);
        $kindLabels = [
            'sawah' => '🌾 Biaya Sawah (' . ucfirst($draft['category'] ?? 'lainnya') . ')',
            'expense' => '🔴 Pengeluaran Keuangan',
            'income' => '🟢 Pemasukan Keuangan',
            'utang' => '📒 Buku Utang (Utang Saya)',
            'piutang' => '📒 Buku Utang (Piutang)',
        ];
        $lbl = $kindLabels[$draft['kind']] ?? 'Catatan';
        $preview = "✨ <b>TERDETEKSI CATATAN CEPAT</b>\n"
            . "──────────────\n"
            . "• Jenis: <b>{$lbl}</b>\n"
            . "• Nominal: <b>" . rp($draft['amount']) . "</b>\n"
            . (!empty($draft['person']) ? "• Pihak: <b>" . esc($draft['person']) . "</b>\n" : '')
            . "• Catatan: " . esc($draft['note']) . "\n\n"
            . "Simpan ke database Deskboard?";
        $altBtn = ($draft['kind'] === 'sawah')
            ? ['text' => '💰 Simpan ke Keuangan', 'callback_data' => 'cb:confirm_draft:expense']
            : ['text' => '🌾 Simpan ke Sawah', 'callback_data' => 'cb:confirm_draft:sawah'];
        replyTg($token, $chatId, $preview, [
            'inline_keyboard' => [
                [
                    ['text' => '✅ Simpan', 'callback_data' => 'cb:confirm_draft'],
                    $altBtn,
                ],
                [
                    ['text' => '🤖 Diskusikan dengan AI Saja', 'callback_data' => 'cb:ask_draft'],
                    ['text' => '❌ Batal', 'callback_data' => 'cb:cancel_draft'],
                ],
            ],
        ]);
        echo json_encode(['ok' => true]);
        exit;
    }

    // 3. Semua chat bebas lainnya -> langsung dijawab Tim Ahli AI (baca FULL DB MySQL + Cuaca + KB)!
    runAiQuestion($pdo, $cfg, $token, $chatId, $text, $today);
    echo json_encode(['ok' => true]);
    exit;
}

// ---------- SLASH COMMAND TAK DIKENAL: BANTU FLEKSIBEL (JANGAN KAKU) ----------
$cleanUnknown = trim(ltrim($text, '/'));
if (mb_strlen($cleanUnknown, 'UTF-8') >= 5 && strpos($cleanUnknown, ' ') !== false) {
    // Jika user mengetik "/hitung bep blok lor" atau sejenisnya, teruskan ke AI daripada menolak mentah!
    runAiQuestion($pdo, $cfg, $token, $chatId, $cleanUnknown, $today);
} else {
    replyTg(
        $token,
        $chatId,
        "❓ Perintah <code>" . esc($cmd) . "</code> belum dikenali.\nPerintah cepat: <code>/panel</code>, <code>/keuangan</code>, <code>/pertanian</code>, <code>/auditor</code>, <code>/bep</code>, <code>/status</code>, <code>/menu</code> — atau langsung ketik pertanyaan tanpa garis miring!",
        mainInlineMenu()
    );
}
echo json_encode(['ok' => true]);
