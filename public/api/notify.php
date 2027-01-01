<?php
/**
 * Notifikasi & Auto-Backup Telegram Deskboard.
 *
 * Mode (lewat URL ?mode=...&key=PIN atau CLI: php notify.php <mode>):
 *   chatid : tampilkan chat_id (kirim /start ke bot dulu)
 *   test   : kirim pesan uji
 *   daily  : ringkasan pagi (cuaca 2 titik + rekomendasi mupuk/semprot, jadwal pemupukan HST, to-do, agenda)
 *   rain   : peringatan hujan Area Sawah / Indramayu (anti-spam 6 jam)
 *   backup : kirim file JSON backup penuh database MySQL ke Telegram
 *
 * Cron cPanel (contoh):
 *   0 6 * * *     wget -qO- "https://DOMAIN/api/notify.php?mode=daily&key=PIN" >/dev/null 2>&1
 *   *\/30 * * * *  wget -qO- "https://DOMAIN/api/notify.php?mode=rain&key=PIN" >/dev/null 2>&1
 *   0 7 * * 0     wget -qO- "https://DOMAIN/api/notify.php?mode=backup&key=PIN" >/dev/null 2>&1
 */
date_default_timezone_set('Asia/Jakarta');
$isCli = (PHP_SAPI === 'cli');
if (!$isCli) {
    header('Content-Type: text/plain; charset=utf-8');
}

function say($msg) {
    echo $msg . "\n";
}
function fail($msg, $code = 500) {
    if (PHP_SAPI !== 'cli') http_response_code($code);
    echo $msg . "\n";
    exit;
}

$cfg = require __DIR__ . '/config.php';

$pin = (string)($cfg['pin'] ?? '');
if (!$isCli && $pin !== '' && !hash_equals($pin, (string)($_GET['key'] ?? ''))) {
    fail('Forbidden', 403);
}

$mode = $isCli ? ($argv[1] ?? 'daily') : ($_GET['mode'] ?? 'daily');
$token = trim((string)($cfg['telegram_token'] ?? ''));
$chatId = trim((string)($cfg['telegram_chat_id'] ?? ''));

function httpRequest($url, $post = null) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_FOLLOWLOCATION => true]);
        if ($post !== null) {
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $post);
        }
        $res = curl_exec($ch);
        curl_close($ch);
        return $res;
    }
    $opts = ['http' => ['timeout' => 25]];
    if ($post !== null) {
        $opts['http']['method'] = 'POST';
        $opts['http']['header'] = "Content-Type: application/x-www-form-urlencoded\r\n";
        $opts['http']['content'] = http_build_query($post);
    }
    return @file_get_contents($url, false, stream_context_create($opts));
}

function tgSend($token, $chatId, $text) {
    $raw = httpRequest("https://api.telegram.org/bot{$token}/sendMessage", [
        'chat_id' => $chatId,
        'text' => $text,
        'parse_mode' => 'HTML',
        'disable_web_page_preview' => 'true',
    ]);
    $d = json_decode((string)$raw, true);
    if (!is_array($d) || empty($d['ok'])) {
        fail('Telegram gagal: ' . ($d['description'] ?? 'tidak ada respons'));
    }
}

function tgSendDocument($token, $chatId, $filename, $content, $caption = '') {
    if (!function_exists('curl_init')) {
        fail('cURL PHP dibutuhkan untuk mengirim file backup ke Telegram.');
    }
    $tmp = tempnam(sys_get_temp_dir(), 'dbk_');
    file_put_contents($tmp, $content);
    $ch = curl_init("https://api.telegram.org/bot{$token}/sendDocument");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_POSTFIELDS => [
            'chat_id' => $chatId,
            'caption' => $caption,
            'document' => new CURLFile($tmp, 'application/json', $filename),
        ],
    ]);
    $raw = curl_exec($ch);
    curl_close($ch);
    @unlink($tmp);
    $d = json_decode((string)$raw, true);
    if (!is_array($d) || empty($d['ok'])) {
        fail('Gagal kirim dokumen backup ke Telegram: ' . ($d['description'] ?? 'tidak ada respons'));
    }
}

if ($token === '') {
    fail('telegram_token belum diisi di api/config.php', 400);
}

// ---------- chatid ----------
if ($mode === 'chatid') {
    $d = json_decode((string)httpRequest("https://api.telegram.org/bot{$token}/getUpdates"), true);
    if (!is_array($d) || empty($d['ok'])) fail('Token tidak valid / Telegram tidak merespons.');
    $seen = [];
    foreach (($d['result'] ?? []) as $u) {
        $c = $u['message']['chat'] ?? ($u['channel_post']['chat'] ?? null);
        if ($c) $seen[$c['id']] = trim(($c['first_name'] ?? '') . ' ' . ($c['title'] ?? '') . ' @' . ($c['username'] ?? ''));
    }
    if (!$seen) fail('Belum ada pesan. Kirim /start ke bot kamu lalu buka halaman ini lagi.');
    foreach ($seen as $id => $name) say("chat_id: {$id}  ({$name})");
    exit;
}

if ($chatId === '') {
    fail('telegram_chat_id belum diisi. Buka notify.php?mode=chatid&key=PIN untuk mendapatkannya.', 400);
}

if ($mode === 'test') {
    tgSend($token, $chatId, '✅ <b>Deskboard terhubung!</b> Notifikasi harian HST, hujan, & auto-backup Telegram aktif.');
    say('Pesan uji terkirim.');
    exit;
}

function connectDb($cfg) {
    $hosts = [$cfg['host']];
    if ($cfg['host'] === 'localhost') $hosts[] = '127.0.0.1';
    $err = '';
    foreach ($hosts as $h) {
        try {
            return new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $h, (int)($cfg['port'] ?? 3306), $cfg['dbname'], $cfg['charset'] ?? 'utf8mb4'), $cfg['username'], $cfg['password'], [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
        } catch (Exception $e) {
            $err = $e->getMessage();
        }
    }
    fail('Koneksi MySQL gagal: ' . $err);
}

function fetchWeather($lat, $lon) {
    $url = 'https://api.open-meteo.com/v1/forecast?latitude=' . $lat . '&longitude=' . $lon
        . '&current=temperature_2m,wind_speed_10m&hourly=precipitation_probability'
        . '&daily=precipitation_probability_max&timezone=Asia%2FJakarta&forecast_days=1';
    $d = json_decode((string)httpRequest($url), true);
    return is_array($d) ? $d : null;
}

function rainNextHours($w, $hours) {
    if (!$w || empty($w['hourly']['time'])) return null;
    $nowKey = date('Y-m-d\TH:00');
    $idx = array_search($nowKey, $w['hourly']['time'], true);
    if ($idx === false) $idx = 0;
    $max = 0;
    for ($i = $idx; $i < min($idx + $hours, count($w['hourly']['time'])); $i++) {
        $max = max($max, (int)($w['hourly']['precipitation_probability'][$i] ?? 0));
    }
    return $max;
}

function fertilizerSchedule($hst, $target) {
    // Diselaraskan dengan Panduan Terpadu Padi (Permentan 40/2007, AWD & BWD)
    if ($hst >= 5 && $hst <= 6) return ['🌱 Sulam & Herbisida Pra-Tumbuh', 'Sulam bibit mati (5-7 HST), cegah keong mas, jaga air 2-5 cm', true];
    if ($hst >= 7 && $hst <= 14) return ['🚨 PUPUK DASAR (7-14 HST)', 'Berikan seluruh P & K + sebagian N (atau NPK awal); herbisida selektif bila perlu', true];
    if ($hst >= 21 && $hst <= 35) return ['🚨 SUSULAN I & UKUR BWD (21-35 HST)', 'Ukur BWD tiap 7-10 hari (tambah Urea jika skor <=3); jalankan AWD (-15 cm); siangi gulma', true];
    if ($hst >= 36 && $hst <= 50) return ['🚨 SUSULAN II / N TERAKHIR (36-50 HST)', 'Susulan N berdasar BWD + lengkapi K; hindari kekeringan bunting; pantau HDB/blas/WBC', true];
    if ($hst >= 56 && $hst <= 65) return ['💧 Fase Matang Susu (56-65 HST)', 'Jaga genangan 5-7 cm; pantau walang sangit (AE: 2 ekor/m2) & blas leher malai', false];
    if ($hst >= $target - 12 && $hst < $target - 4) return ['☀️ Pengeringan Total (H-10 s.d. H-12)', 'Keringkan petakan total agar gabah matang seragam; tidak ada pemupukan', false];
    if ($hst >= $target - 4) return ['🌾 SIAP PANEN', 'Panen saat 90-100% gabah kuning keras (KA 22-25%; 30-40 hari pascabunga)', true];

    $milestones = [
        [7, 'Pupuk Dasar (7-14 HST)'],
        [15, 'Masa Kritis Gulma (15-45 HST)'],
        [21, 'Ukur BWD & Susulan I (21-35 HST)'],
        [36, 'Susulan II & Primordia (36-50 HST)'],
        [56, 'Berbunga & Matang Susu (56-65 HST)'],
        [$target - 12, 'Keringkan Total (H-12 Panen)'],
        [$target, 'Target Panen'],
    ];
    foreach ($milestones as $m) {
        if ($hst < $m[0]) {
            $diff = $m[0] - $hst;
            return ["Berikutnya: {$m[1]} (H-{$diff})", 'Jalankan AWD (isi ulang 3-5 cm jika pipa turun ke -15 cm)', false];
        }
    }
    return ['Pemasakan Bulir', 'Pantau pengisian gabah & hama tikus', false];
}

function esc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

$pdo = connectDb($cfg);

// ---------- backup (auto-backup JSON ke Telegram) ----------
if ($mode === 'backup') {
    $safeQuery = function ($sql) use ($pdo) {
        try {
            return $pdo->query($sql)->fetchAll();
        } catch (Exception $e) {
            return [];
        }
    };

    $setRow = $safeQuery("SELECT setting_value FROM app_settings WHERE setting_key = 'global_settings' LIMIT 1");
    $settings = $setRow ? json_decode($setRow[0]['setting_value'], true) : null;

    $seasons = [];
    $activeSeasonId = '';
    foreach ($safeQuery('SELECT * FROM sawah_seasons ORDER BY sort_order ASC') as $r) {
        $seasons[] = ['id' => $r['id'], 'name' => $r['name'], 'startDate' => $r['start_date'], 'note' => $r['note']];
        if ((int)$r['is_active'] === 1) $activeSeasonId = $r['id'];
    }
    $plots = array_map(function ($r) {
        return [
            'id' => $r['id'], 'name' => $r['name'], 'lokasi' => $r['lokasi'], 'ownership' => $r['ownership'],
            'luasBata' => (float)$r['luas_bata'], 'varietas' => $r['varietas'], 'tanggalTanam' => $r['tanggal_tanam'],
            'targetPanenHST' => (int)$r['target_panen_hst'], 'sewaAmount' => (float)$r['sewa_amount'],
            'sewaPeriode' => $r['sewa_periode'], 'musimPerTahun' => (int)$r['musim_per_tahun'],
            'simTonPerBau' => (float)$r['sim_ton_per_bau'], 'simHargaGKP' => (float)$r['sim_harga_gkp'],
        ];
    }, $safeQuery('SELECT * FROM sawah_plots ORDER BY sort_order ASC'));

    $expenses = array_map(function ($r) {
        return [
            'id' => $r['id'], 'seasonId' => $r['season_id'] ?? '', 'plotId' => $r['plot_id'],
            'category' => $r['category'], 'note' => $r['note'], 'amount' => (float)$r['amount'], 'date' => $r['exp_date'],
        ];
    }, $safeQuery('SELECT * FROM sawah_expenses ORDER BY exp_date DESC'));

    $harvests = array_map(function ($r) {
        return [
            'id' => $r['id'], 'seasonId' => $r['season_id'] ?? '', 'plotId' => $r['plot_id'],
            'plotName' => $r['plot_name'], 'date' => $r['harvest_date'], 'kg' => (float)$r['kg'],
            'price' => (float)$r['price'], 'modal' => (float)$r['modal'], 'luasBata' => (float)$r['luas_bata'], 'note' => $r['note'],
        ];
    }, $safeQuery('SELECT * FROM sawah_harvests ORDER BY harvest_date DESC'));

    $logs = array_map(function ($r) {
        return [
            'id' => $r['id'], 'seasonId' => $r['season_id'] ?? '', 'plotId' => $r['plot_id'],
            'date' => $r['log_date'], 'hst' => (int)$r['hst'], 'type' => $r['log_type'],
            'product' => $r['product'], 'dose' => $r['dose'], 'note' => $r['note'],
        ];
    }, $safeQuery('SELECT * FROM sawah_logs ORDER BY log_date DESC'));

    $transactions = array_map(function ($r) {
        return [
            'id' => $r['id'], 'type' => $r['tx_type'], 'pot' => $r['pot'],
            'note' => $r['note'], 'amount' => (float)$r['amount'], 'date' => $r['tx_date'],
        ];
    }, $safeQuery('SELECT * FROM finance_transactions ORDER BY tx_date DESC'));

    $debts = array_map(function ($r) {
        return [
            'id' => $r['id'], 'type' => $r['debt_type'], 'person' => $r['person'],
            'totalAmount' => (float)$r['total_amount'], 'paidAmount' => (float)$r['paid_amount'],
            'dueDate' => $r['due_date'], 'note' => $r['note'], 'date' => $r['debt_date'],
        ];
    }, $safeQuery('SELECT * FROM finance_debts ORDER BY debt_date DESC'));

    $kasbon = array_map(function ($r) {
        return [
            'id' => $r['id'], 'seasonId' => $r['season_id'] ?? '', 'person' => $r['person'],
            'category' => $r['category'], 'totalAmount' => (float)$r['total_amount'],
            'paidAmount' => (float)$r['paid_amount'], 'note' => $r['note'], 'date' => $r['kasbon_date'],
        ];
    }, $safeQuery('SELECT * FROM sawah_kasbon ORDER BY kasbon_date DESC'));

    $goals = array_map(function ($r) {
        return [
            'id' => $r['id'], 'title' => $r['title'], 'category' => $r['category'],
            'current' => (float)$r['current_val'], 'target' => (float)$r['target_val'],
            'step' => (float)$r['step_val'], 'unit' => $r['unit'], 'isCurrency' => ((int)$r['is_currency']) === 1,
        ];
    }, $safeQuery('SELECT * FROM goals ORDER BY sort_order ASC'));

    $events = array_map(function ($r) {
        return [
            'id' => $r['id'], 'title' => $r['title'], 'date' => $r['event_date'],
            'time' => $r['event_time'], 'category' => $r['category'], 'note' => $r['note'] ?? '',
        ];
    }, $safeQuery('SELECT * FROM calendar_events ORDER BY event_date ASC'));

    $todos = array_map(function ($r) {
        return [
            'id' => $r['id'], 'title' => $r['title'], 'done' => ((int)$r['done']) === 1,
            'priority' => $r['priority'], 'dueDate' => $r['due_date'], 'repeatDays' => (int)($r['repeat_days'] ?? 0),
        ];
    }, $safeQuery('SELECT * FROM todos ORDER BY sort_order ASC'));

    $memos = array_map(function ($r) {
        return [
            'id' => $r['id'], 'title' => $r['title'], 'content' => $r['content'], 'pinned' => ((int)$r['pinned']) === 1,
        ];
    }, $safeQuery('SELECT * FROM memos ORDER BY pinned DESC, sort_order ASC'));

    $payload = [
        'version' => 3,
        'exportedAt' => date('c'),
        'settings' => $settings,
        'sawahData' => [
            'activeSeasonId' => $activeSeasonId,
            'seasons' => $seasons,
            'plots' => $plots,
            'expenses' => $expenses,
            'harvests' => $harvests,
            'logs' => $logs,
            'kasbon' => $kasbon,
        ],
        'transactions' => $transactions,
        'debts' => $debts,
        'goals' => $goals,
        'plannerData' => [
            'events' => $events,
            'todos' => $todos,
            'memos' => $memos,
        ],
    ];

    $filename = 'deskboard-backup-' . date('Y-m-d') . '.json';
    $json = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    tgSendDocument($token, $chatId, $filename, $json, '💾 Auto-Backup Deskboard (' . date('d M Y H:i') . ' WIB)');
    say('Backup JSON terkirim ke Telegram: ' . $filename);
    exit;
}

// Ambil titik cuaca custom dari MySQL app_settings (fallback Kuningan & Indramayu)
$weatherLocs = [
    ['name' => 'Kuningan', 'lat' => -6.9766, 'lon' => 108.4831],
    ['name' => 'Indramayu', 'lat' => -6.3276, 'lon' => 108.3249],
];
try {
    $setRow = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'global_settings' LIMIT 1")->fetch();
    if ($setRow) {
        $decoded = json_decode($setRow['setting_value'], true);
        if (isset($decoded['weatherLocations']) && is_array($decoded['weatherLocations']) && count($decoded['weatherLocations']) >= 2) {
            $weatherLocs = [
                [
                    'name' => (string)($decoded['weatherLocations'][0]['name'] ?? 'Lokasi 1'),
                    'lat' => (float)($decoded['weatherLocations'][0]['lat'] ?? -6.9766),
                    'lon' => (float)($decoded['weatherLocations'][0]['lon'] ?? 108.4831),
                ],
                [
                    'name' => (string)($decoded['weatherLocations'][1]['name'] ?? 'Area Sawah'),
                    'lat' => (float)($decoded['weatherLocations'][1]['lat'] ?? -6.3276),
                    'lon' => (float)($decoded['weatherLocations'][1]['lon'] ?? 108.3249),
                ],
            ];
        }
    }
} catch (Exception $e) {
    // pakai default
}

// ---------- weekly (Laporan Audit Mingguan AI Otomatis ke Telegram) ----------
if ($mode === 'weekly') {
    $since = date('Y-m-d', strtotime('-7 days'));
    $txs = $pdo->query("SELECT tx_type, pot, note, amount, tx_date FROM finance_transactions WHERE tx_date >= " . $pdo->quote($since) . ' ORDER BY tx_date DESC')->fetchAll();
    $exps = $pdo->query("SELECT category, note, amount, exp_date FROM sawah_expenses WHERE exp_date >= " . $pdo->quote($since) . ' ORDER BY exp_date DESC')->fetchAll();
    $plots = $pdo->query('SELECT name, luas_bata, varietas, tanggal_tanam, target_panen_hst FROM sawah_plots ORDER BY sort_order ASC')->fetchAll();
    $debts = [];
    try {
        $debts = $pdo->query('SELECT debt_type, person, total_amount, paid_amount, due_date FROM finance_debts WHERE total_amount > paid_amount LIMIT 15')->fetchAll();
    } catch (Exception $e) {}

    $inc7 = 0; $exp7 = 0;
    foreach ($txs as $t) {
        if ($t['tx_type'] === 'income') $inc7 += (float)$t['amount'];
        elseif ($t['tx_type'] === 'expense') $exp7 += (float)$t['amount'];
    }
    $sawah7 = 0;
    foreach ($exps as $e) $sawah7 += (float)$e['amount'];

    $aiKey = trim((string)($cfg['groq_api_key'] ?? $cfg['ai_api_key'] ?? $cfg['gemini_api_key'] ?? ''));
    $aiAudit = '';
    if ($aiKey !== '' && substr($aiKey, 0, 4) === 'gsk_' && function_exists('curl_init')) {
        $locked = '';
        try {
            $lr = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'ai_locked_model' LIMIT 1")->fetch();
            if ($lr) $locked = trim((string)$lr['setting_value']);
        } catch (Exception $e) {}
        $model = $locked !== '' ? $locked : 'llama-3.3-70b-versatile';
        $payload = json_encode([
            'model' => $model,
            'messages' => [
                ['role' => 'system', 'content' => 'Buat audit mingguan singkat Bahasa Indonesia (maks 5 poin bullet, tanpa tabel markdown, format rupiah Rp1.000.000): evaluasi arus kas 7 hari, biaya sawah, utang/piutang, dan 2 rekomendasi aksi minggu depan.'],
                ['role' => 'user', 'content' => json_encode(['periode' => "{$since} s/d " . date('Y-m-d'), 'masuk7Hari' => $inc7, 'keluar7Hari' => $exp7, 'biayaSawah7Hari' => $sawah7, 'transaksi' => array_slice($txs, 0, 15), 'biayaSawah' => array_slice($exps, 0, 10), 'petak' => $plots, 'utangPiutang' => $debts], JSON_UNESCAPED_UNICODE)],
            ],
            'temperature' => 0.4,
            'max_tokens' => 600,
        ]);
        $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_TIMEOUT => 25,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $aiKey],
            CURLOPT_POSTFIELDS => $payload,
        ]);
        $d = json_decode((string)curl_exec($ch), true);
        curl_close($ch);
        if (!empty($d['choices'][0]['message']['content'])) {
            $aiAudit = "\n\n🤖 <b>Analisa AI:</b>\n" . esc(str_replace('**', '', trim((string)$d['choices'][0]['message']['content'])));
        }
    }

    $msg = "📊 <b>LAPORAN AUDIT MINGGUAN DESKBOARD</b>\n"
        . "<i>{$since} s/d " . date('Y-m-d') . "</i>\n"
        . "──────────────\n"
        . "🟢 Pemasukan 7 hari: <b>Rp" . number_format($inc7, 0, ',', '.') . "</b>\n"
        . "🔴 Pengeluaran 7 hari: <b>Rp" . number_format($exp7, 0, ',', '.') . "</b>\n"
        . "🌾 Biaya Sawah 7 hari: <b>Rp" . number_format($sawah7, 0, ',', '.') . "</b>"
        . $aiAudit;

    tgSend($token, $chatId, $msg);
    say('Laporan audit mingguan terkirim.');
    exit;
}

// ---------- rain ----------
if ($mode === 'rain') {
    $threshold = (int)($cfg['rain_threshold'] ?? 60);
    $sawahLoc = $weatherLocs[1];
    $w = fetchWeather($sawahLoc['lat'], $sawahLoc['lon']);
    $max3 = rainNextHours($w, 3);
    if ($max3 === null) fail('Gagal mengambil cuaca Open-Meteo.');
    if ($max3 < $threshold) {
        say("Aman ({$sawahLoc['name']}): peluang hujan 3 jam ke depan {$max3}% (< {$threshold}%).");
        exit;
    }
    $row = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'last_rain_alert' LIMIT 1")->fetch();
    if ($row && (time() - (int)$row['setting_value']) < 6 * 3600) {
        say('Peringatan hujan sudah dikirim < 6 jam lalu, dilewati.');
        exit;
    }
    tgSend($token, $chatId, "🌧 <b>Peringatan Hujan — " . esc($sawahLoc['name']) . "</b>\nPeluang hujan 3 jam ke depan: <b>{$max3}%</b>.\nCek pengairan petak & tunda penyemprotan/pemupukan bila perlu.");
    $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('last_rain_alert', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
    $st->execute([':v' => (string)time(), ':t' => time() * 1000]);
    say('Peringatan hujan terkirim.');
    exit;
}

// ---------- daily (Cuaca + Rekomendasi Semprot/Pupuk + Jadwal Pemupukan HST + To-Do + Agenda) ----------
$days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
$months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
$today = date('Y-m-d');
$lines = [];
$lines[] = '🌅 <b>Deskboard · ' . $days[(int)date('w')] . ', ' . date('j') . ' ' . $months[(int)date('n')] . ' ' . date('Y') . '</b>';
$lines[] = '';

$sawahRainMax = 0;
foreach ($weatherLocs as $idx => $loc) {
    $w = fetchWeather($loc['lat'], $loc['lon']);
    if ($w) {
        $temp = isset($w['current']['temperature_2m']) ? round($w['current']['temperature_2m']) . '°' : '--';
        $maxRain = (int)($w['daily']['precipitation_probability_max'][0] ?? 0);
        $rain6 = rainNextHours($w, 6) ?? $maxRain;
        if ($idx === 1) $sawahRainMax = $maxRain;
        $tag = ($idx === 1) ? ' (Sawah)' : '';
        $lines[] = '🌦 <b>' . esc($loc['name']) . $tag . '</b> ' . $temp . " · hujan 6 jam: {$rain6}% · maks hari ini {$maxRain}%";
    }
}

$lines[] = $sawahRainMax >= 50
    ? '⛔ <b>Status Semprot:</b> <i>Tunda — peluang hujan tinggi (' . $sawahRainMax . '%) di area sawah.</i>'
    : '✅ <b>Status Semprot:</b> <i>Aman di jendela stomata pagi (fajar–09:00) atau sore (15:30–17:00 WIB, suhu ≤30°C).</i>';

$plots = $pdo->query('SELECT * FROM sawah_plots ORDER BY sort_order ASC')->fetchAll();
if ($plots) {
    $lines[] = '';
    $lines[] = '🌾 <b>Jadwal Pemupukan &amp; HST Sawah</b>';
    foreach ($plots as $p) {
        $start = new DateTime($p['tanggal_tanam']);
        $diff = (new DateTime($today))->diff($start);
        $hst = $diff->invert ? $diff->days : 0;
        $target = (int)$p['target_panen_hst'];
        $sched = fertilizerSchedule($hst, $target);
        $left = max(0, $target - $hst);
        $lines[] = '• <b>' . esc($p['name']) . '</b> — <b>' . $hst . ' HST</b> (panen ±H-' . $left . ')';
        $lines[] = '  ' . esc($sched[0]) . ' — ' . esc($sched[1]);
    }
}

$todos = $pdo->query("SELECT * FROM todos WHERE done = 0 AND due_date <> '' AND due_date <= " . $pdo->quote($today) . ' ORDER BY due_date ASC')->fetchAll();
if ($todos) {
    $lines[] = '';
    $lines[] = '✅ <b>To-Do jatuh tempo</b>';
    foreach (array_slice($todos, 0, 8) as $t) {
        $late = $t['due_date'] < $today ? ' (terlambat)' : '';
        $lines[] = '• ' . esc($t['title']) . $late;
    }
}

$stmt = $pdo->prepare('SELECT * FROM calendar_events WHERE event_date = :d ORDER BY event_time ASC');
$stmt->execute([':d' => $today]);
$events = $stmt->fetchAll();
if ($events) {
    $lines[] = '';
    $lines[] = '📅 <b>Agenda hari ini</b>';
    foreach ($events as $e) {
        $lines[] = '• ' . ($e['event_time'] ? $e['event_time'] . ' ' : '') . esc($e['title']);
    }
}

// Alert Jatuh Tempo Buku Utang / Piutang (H-3 s.d. lewat tempo) & Sisa Kasbon Sawah
try {
    $dueLimit = date('Y-m-d', strtotime('+3 days'));
    $dueDebts = $pdo->query("SELECT * FROM finance_debts WHERE total_amount > paid_amount AND due_date <> '' AND due_date <= " . $pdo->quote($dueLimit) . ' ORDER BY due_date ASC LIMIT 8')->fetchAll();
    if ($dueDebts) {
        $lines[] = '';
        $lines[] = '📒 <b>Jatuh Tempo Utang / Piutang (≤ H-3)</b>';
        foreach ($dueDebts as $db) {
            $rem = max(0, (float)$db['total_amount'] - (float)$db['paid_amount']);
            $ico = ($db['debt_type'] === 'piutang') ? '🟢 Piutang' : '🔴 Utang';
            $late = ($db['due_date'] < $today) ? ' ⚠️ LEWAT' : ($db['due_date'] === $today ? ' 🔔 HARI INI' : ' (' . $db['due_date'] . ')');
            $lines[] = "• {$ico} <b>" . esc($db['person']) . '</b> — Rp' . number_format($rem, 0, ',', '.') . $late;
        }
    }
} catch (Exception $e) {
    // tabel belum ada
}

try {
    $kasbonRows = $pdo->query('SELECT person, total_amount, paid_amount FROM sawah_kasbon WHERE total_amount > paid_amount LIMIT 6')->fetchAll();
    if ($kasbonRows) {
        $totKb = 0;
        foreach ($kasbonRows as $kb) $totKb += max(0, (float)$kb['total_amount'] - (float)$kb['paid_amount']);
        $lines[] = '';
        $lines[] = '🤝 <b>DP/Kasbon Sawah Belum Lunas:</b> Rp' . number_format($totKb, 0, ',', '.') . ' (' . count($kasbonRows) . ' item)';
    }
} catch (Exception $e) {
    // abaikan
}

tgSend($token, $chatId, implode("\n", $lines));
say('Ringkasan harian terkirim.');
