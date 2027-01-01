<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const SECTIONS = ['settings', 'sawahData', 'transactions', 'debts', 'goals', 'plannerData'];

function jsonResponse($payload, $status = 200) {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

set_exception_handler(function ($e) {
    jsonResponse(['ok' => false, 'error' => 'Server exception: ' . $e->getMessage()], 500);
});

if (!class_exists('PDO') || !in_array('mysql', PDO::getAvailableDrivers(), true)) {
    jsonResponse(['ok' => false, 'error' => 'Ekstensi PHP pdo_mysql belum aktif (cPanel -> Select PHP Version).'], 500);
}

$configFile = __DIR__ . '/config.php';
if (!file_exists($configFile)) {
    jsonResponse(['ok' => false, 'error' => 'File api/config.php tidak ditemukan.'], 500);
}
$cfg = require $configFile;

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

// ---------- PIN ----------
$pinCfg = (string)($cfg['pin'] ?? '');
if ($method === 'GET' && $action === 'health') {
    jsonResponse(['ok' => true, 'php' => PHP_VERSION, 'pinRequired' => $pinCfg !== '']);
}
if ($pinCfg !== '') {
    $given = (string)($_SERVER['HTTP_X_DESKBOARD_PIN'] ?? ($_GET['pin'] ?? ''));
    if (!hash_equals($pinCfg, $given)) {
        jsonResponse(['ok' => false, 'locked' => true, 'error' => 'PIN salah atau belum diisi.'], 401);
    }
}

// ---------- DB ----------
$hostsToTry = [$cfg['host']];
if ($cfg['host'] === 'localhost') {
    $hostsToTry[] = '127.0.0.1';
} elseif ($cfg['host'] === '127.0.0.1') {
    $hostsToTry[] = 'localhost';
}
$pdo = null;
$lastConnectError = '';
foreach ($hostsToTry as $tryHost) {
    try {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $tryHost, (int)($cfg['port'] ?? 3306), $cfg['dbname'], $cfg['charset'] ?? 'utf8mb4');
        $pdo = new PDO($dsn, $cfg['username'], $cfg['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        break;
    } catch (Exception $e) {
        $lastConnectError = $e->getMessage();
    }
}
if (!$pdo) {
    jsonResponse(['ok' => false, 'error' => 'Koneksi MySQL gagal: ' . $lastConnectError], 500);
}

function ensureSchema($pdo) {
    $ct = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS sync_meta (id TINYINT UNSIGNED NOT NULL PRIMARY KEY, last_updated BIGINT UNSIGNED NOT NULL DEFAULT 0, last_device VARCHAR(64) NOT NULL DEFAULT '')" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS section_versions (section_name VARCHAR(32) NOT NULL PRIMARY KEY, version BIGINT UNSIGNED NOT NULL DEFAULT 0, last_device VARCHAR(64) NOT NULL DEFAULT '')" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS app_settings (setting_key VARCHAR(64) NOT NULL PRIMARY KEY, setting_value TEXT NOT NULL, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0)" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS sawah_seasons (id VARCHAR(64) NOT NULL PRIMARY KEY, name VARCHAR(120) NOT NULL, start_date VARCHAR(16) NOT NULL DEFAULT '', note VARCHAR(255) NOT NULL DEFAULT '', is_active TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0)" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS sawah_plots (id VARCHAR(64) NOT NULL PRIMARY KEY, name VARCHAR(120) NOT NULL, lokasi VARCHAR(120) NOT NULL DEFAULT 'Indramayu', ownership VARCHAR(16) NOT NULL DEFAULT 'milik', luas_bata DOUBLE NOT NULL DEFAULT 500, varietas VARCHAR(80) NOT NULL DEFAULT 'Inpari 32', tanggal_tanam VARCHAR(16) NOT NULL, target_panen_hst INT NOT NULL DEFAULT 110, sewa_amount DOUBLE NOT NULL DEFAULT 0, sewa_periode VARCHAR(16) NOT NULL DEFAULT 'tahun', musim_per_tahun INT NOT NULL DEFAULT 2, sim_ton_per_bau DOUBLE NOT NULL DEFAULT 5.5, sim_harga_gkp DOUBLE NOT NULL DEFAULT 6600, sort_order INT NOT NULL DEFAULT 0, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0)" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS sawah_expenses (id VARCHAR(64) NOT NULL PRIMARY KEY, season_id VARCHAR(64) NOT NULL DEFAULT '', plot_id VARCHAR(64) NOT NULL, category VARCHAR(64) NOT NULL DEFAULT 'lainnya', note VARCHAR(255) NOT NULL DEFAULT '', amount DOUBLE NOT NULL DEFAULT 0, exp_date VARCHAR(16) NOT NULL, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_sawah_exp_plot (plot_id), INDEX idx_sawah_exp_date (exp_date))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS sawah_harvests (id VARCHAR(64) NOT NULL PRIMARY KEY, season_id VARCHAR(64) NOT NULL DEFAULT '', plot_id VARCHAR(64) NOT NULL, plot_name VARCHAR(120) NOT NULL DEFAULT '', harvest_date VARCHAR(16) NOT NULL, kg DOUBLE NOT NULL DEFAULT 0, price DOUBLE NOT NULL DEFAULT 0, modal DOUBLE NOT NULL DEFAULT 0, luas_bata DOUBLE NOT NULL DEFAULT 0, note VARCHAR(255) NOT NULL DEFAULT '', updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_hv_plot (plot_id), INDEX idx_hv_date (harvest_date))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS sawah_logs (id VARCHAR(64) NOT NULL PRIMARY KEY, season_id VARCHAR(64) NOT NULL DEFAULT '', plot_id VARCHAR(64) NOT NULL, log_date VARCHAR(16) NOT NULL, hst INT NOT NULL DEFAULT 0, log_type VARCHAR(32) NOT NULL DEFAULT 'semprot', product VARCHAR(140) NOT NULL DEFAULT '', dose VARCHAR(100) NOT NULL DEFAULT '', note VARCHAR(255) NOT NULL DEFAULT '', updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_log_plot (plot_id), INDEX idx_log_date (log_date))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS sawah_kasbon (id VARCHAR(64) NOT NULL PRIMARY KEY, season_id VARCHAR(64) NOT NULL DEFAULT '', person VARCHAR(120) NOT NULL, category VARCHAR(32) NOT NULL DEFAULT 'buruh', total_amount DOUBLE NOT NULL DEFAULT 0, paid_amount DOUBLE NOT NULL DEFAULT 0, note VARCHAR(255) NOT NULL DEFAULT '', kasbon_date VARCHAR(16) NOT NULL DEFAULT '', updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_kasbon_season (season_id))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS finance_transactions (id VARCHAR(64) NOT NULL PRIMARY KEY, tx_type VARCHAR(16) NOT NULL DEFAULT 'expense', pot VARCHAR(32) NOT NULL DEFAULT 'operasional', note VARCHAR(255) NOT NULL DEFAULT '', amount DOUBLE NOT NULL DEFAULT 0, tx_date VARCHAR(16) NOT NULL, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_fin_date (tx_date), INDEX idx_fin_pot (pot))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS finance_debts (id VARCHAR(64) NOT NULL PRIMARY KEY, debt_type VARCHAR(16) NOT NULL DEFAULT 'utang', person VARCHAR(120) NOT NULL, total_amount DOUBLE NOT NULL DEFAULT 0, paid_amount DOUBLE NOT NULL DEFAULT 0, due_date VARCHAR(16) NOT NULL DEFAULT '', note VARCHAR(255) NOT NULL DEFAULT '', debt_date VARCHAR(16) NOT NULL DEFAULT '', updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_debt_type (debt_type))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS goals (id VARCHAR(64) NOT NULL PRIMARY KEY, title VARCHAR(160) NOT NULL, category VARCHAR(32) NOT NULL DEFAULT 'Finansial', current_val DOUBLE NOT NULL DEFAULT 0, target_val DOUBLE NOT NULL DEFAULT 1, step_val DOUBLE NOT NULL DEFAULT 1, unit VARCHAR(32) NOT NULL DEFAULT 'Rp', is_currency TINYINT(1) NOT NULL DEFAULT 1, sort_order INT NOT NULL DEFAULT 0, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0)" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS calendar_events (id VARCHAR(64) NOT NULL PRIMARY KEY, title VARCHAR(180) NOT NULL, event_date VARCHAR(16) NOT NULL, event_time VARCHAR(16) NOT NULL DEFAULT '', category VARCHAR(24) NOT NULL DEFAULT 'umum', note TEXT, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_cal_date (event_date))" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS todos (id VARCHAR(64) NOT NULL PRIMARY KEY, title VARCHAR(200) NOT NULL, done TINYINT(1) NOT NULL DEFAULT 0, priority VARCHAR(16) NOT NULL DEFAULT 'normal', due_date VARCHAR(16) NOT NULL DEFAULT '', repeat_days INT NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0)" . $ct);
    $pdo->exec("CREATE TABLE IF NOT EXISTS memos (id VARCHAR(64) NOT NULL PRIMARY KEY, title VARCHAR(160) NOT NULL, content TEXT NOT NULL, pinned TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0, updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0)" . $ct);

    // Migrasi: kolom repeat_days & season_id untuk tabel lama
    $cols = $pdo->query("SHOW COLUMNS FROM todos LIKE 'repeat_days'")->fetchAll();
    if (!$cols) {
        $pdo->exec('ALTER TABLE todos ADD COLUMN repeat_days INT NOT NULL DEFAULT 0');
    }
    $expSeasonCol = $pdo->query("SHOW COLUMNS FROM sawah_expenses LIKE 'season_id'")->fetchAll();
    if (!$expSeasonCol) {
        $pdo->exec("ALTER TABLE sawah_expenses ADD COLUMN season_id VARCHAR(64) NOT NULL DEFAULT '' AFTER id");
    }
    $pdo->exec("ALTER TABLE sawah_expenses MODIFY COLUMN category VARCHAR(64) NOT NULL DEFAULT 'lainnya'");
    $hvSeasonCol = $pdo->query("SHOW COLUMNS FROM sawah_harvests LIKE 'season_id'")->fetchAll();
    if (!$hvSeasonCol) {
        $pdo->exec("ALTER TABLE sawah_harvests ADD COLUMN season_id VARCHAR(64) NOT NULL DEFAULT '' AFTER id");
    }
    // Migrasi v8: presisi akuntansi DECIMAL(15,2) untuk kolom nominal rupiah
    $decimalAlters = [
        "ALTER TABLE sawah_expenses MODIFY COLUMN amount DECIMAL(15,2) NOT NULL DEFAULT 0",
        "ALTER TABLE sawah_harvests MODIFY COLUMN modal DECIMAL(15,2) NOT NULL DEFAULT 0",
        "ALTER TABLE sawah_kasbon MODIFY COLUMN total_amount DECIMAL(15,2) NOT NULL DEFAULT 0, MODIFY COLUMN paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0",
        "ALTER TABLE finance_transactions MODIFY COLUMN amount DECIMAL(15,2) NOT NULL DEFAULT 0",
        "ALTER TABLE finance_debts MODIFY COLUMN total_amount DECIMAL(15,2) NOT NULL DEFAULT 0, MODIFY COLUMN paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0",
    ];
    foreach ($decimalAlters as $sql) {
        try { $pdo->exec($sql); } catch (Exception $e) {}
    }
}

$marker = __DIR__ . '/.schema_ok_v8';
if (!file_exists($marker)) {
    try {
        ensureSchema($pdo);
        @file_put_contents($marker, '1');
    } catch (Exception $e) {
        jsonResponse(['ok' => false, 'error' => 'Gagal menyiapkan tabel MySQL: ' . $e->getMessage()], 500);
    }
}

function getVersions($pdo) {
    $map = [];
    foreach ($pdo->query('SELECT section_name, version FROM section_versions')->fetchAll() as $r) {
        $map[$r['section_name']] = (int)$r['version'];
    }
    if (!$map) {
        // Upgrade dari versi lama (satu versi global)
        $m = $pdo->query('SELECT last_updated FROM sync_meta WHERE id = 1 LIMIT 1')->fetch();
        if ($m) {
            $st = $pdo->prepare("INSERT INTO section_versions (section_name, version, last_device) VALUES (:s, :v, 'legacy') ON DUPLICATE KEY UPDATE version = VALUES(version)");
            foreach (SECTIONS as $s) {
                $st->execute([':s' => $s, ':v' => (int)$m['last_updated']]);
                $map[$s] = (int)$m['last_updated'];
            }
        }
    }
    return $map;
}

function loadSection($pdo, $name) {
    if ($name === 'settings') {
        $row = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'global_settings' LIMIT 1")->fetch();
        if ($row) {
            $d = json_decode($row['setting_value'], true);
            if (is_array($d)) return $d;
        }
        return null;
    }
    if ($name === 'sawahData') {
        $seasons = [];
        $activeSeasonId = '';
        foreach ($pdo->query('SELECT * FROM sawah_seasons ORDER BY sort_order ASC, id ASC')->fetchAll() as $r) {
            $seasons[] = [
                'id' => (string)$r['id'], 'name' => (string)$r['name'],
                'startDate' => (string)$r['start_date'], 'note' => (string)$r['note'],
            ];
            if (((int)$r['is_active']) === 1) $activeSeasonId = (string)$r['id'];
        }
        if (!$activeSeasonId && count($seasons) > 0) {
            $activeSeasonId = $seasons[0]['id'];
        }
        $plots = [];
        foreach ($pdo->query('SELECT * FROM sawah_plots ORDER BY sort_order ASC, id ASC')->fetchAll() as $r) {
            $plots[] = [
                'id' => (string)$r['id'], 'name' => (string)$r['name'], 'lokasi' => (string)$r['lokasi'],
                'ownership' => (string)$r['ownership'], 'luasBata' => (float)$r['luas_bata'],
                'varietas' => (string)$r['varietas'], 'tanggalTanam' => (string)$r['tanggal_tanam'],
                'targetPanenHST' => (int)$r['target_panen_hst'], 'sewaAmount' => (float)$r['sewa_amount'],
                'sewaPeriode' => (string)$r['sewa_periode'], 'musimPerTahun' => (int)$r['musim_per_tahun'],
                'simTonPerBau' => (float)$r['sim_ton_per_bau'], 'simHargaGKP' => (float)$r['sim_harga_gkp'],
            ];
        }
        $expenses = [];
        foreach ($pdo->query('SELECT * FROM sawah_expenses ORDER BY exp_date DESC, id DESC')->fetchAll() as $r) {
            $expenses[] = [
                'id' => (string)$r['id'], 'seasonId' => (string)($r['season_id'] ?? ''),
                'plotId' => (string)$r['plot_id'], 'category' => (string)$r['category'],
                'note' => (string)$r['note'], 'amount' => (float)$r['amount'], 'date' => (string)$r['exp_date'],
            ];
        }
        $harvests = [];
        foreach ($pdo->query('SELECT * FROM sawah_harvests ORDER BY harvest_date DESC, id DESC')->fetchAll() as $r) {
            $harvests[] = [
                'id' => (string)$r['id'], 'seasonId' => (string)($r['season_id'] ?? ''),
                'plotId' => (string)$r['plot_id'], 'plotName' => (string)$r['plot_name'],
                'date' => (string)$r['harvest_date'], 'kg' => (float)$r['kg'], 'price' => (float)$r['price'],
                'modal' => (float)$r['modal'], 'luasBata' => (float)$r['luas_bata'], 'note' => (string)$r['note'],
            ];
        }
        $logs = [];
        foreach ($pdo->query('SELECT * FROM sawah_logs ORDER BY log_date DESC, id DESC')->fetchAll() as $r) {
            $logs[] = [
                'id' => (string)$r['id'], 'seasonId' => (string)($r['season_id'] ?? ''),
                'plotId' => (string)$r['plot_id'], 'date' => (string)$r['log_date'],
                'hst' => (int)$r['hst'], 'type' => (string)$r['log_type'],
                'product' => (string)$r['product'], 'dose' => (string)$r['dose'],
                'note' => (string)$r['note'],
            ];
        }
        $kasbon = [];
        foreach ($pdo->query('SELECT * FROM sawah_kasbon ORDER BY kasbon_date DESC, id DESC')->fetchAll() as $r) {
            $kasbon[] = [
                'id' => (string)$r['id'], 'seasonId' => (string)($r['season_id'] ?? ''),
                'person' => (string)$r['person'], 'category' => (string)$r['category'],
                'totalAmount' => (float)$r['total_amount'], 'paidAmount' => (float)$r['paid_amount'],
                'note' => (string)$r['note'], 'date' => (string)$r['kasbon_date'],
            ];
        }
        $extras = ['sopChecks' => [], 'seasonMeta' => []];
        $exRow = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'sawah_extras' LIMIT 1")->fetch();
        if ($exRow) {
            $exDec = json_decode($exRow['setting_value'], true);
            if (is_array($exDec)) {
                $extras['sopChecks'] = is_array($exDec['sopChecks'] ?? null) ? $exDec['sopChecks'] : [];
                $extras['seasonMeta'] = is_array($exDec['seasonMeta'] ?? null) ? $exDec['seasonMeta'] : [];
            }
        }
        return [
            'activeSeasonId' => $activeSeasonId,
            'seasons' => $seasons,
            'plots' => $plots,
            'expenses' => $expenses,
            'harvests' => $harvests,
            'logs' => $logs,
            'kasbon' => $kasbon,
            'sopChecks' => $extras['sopChecks'],
            'seasonMeta' => $extras['seasonMeta'],
        ];
    }
    if ($name === 'transactions') {
        $out = [];
        foreach ($pdo->query('SELECT * FROM finance_transactions ORDER BY tx_date DESC, id DESC')->fetchAll() as $r) {
            $out[] = [
                'id' => (string)$r['id'], 'type' => (string)$r['tx_type'], 'pot' => (string)$r['pot'],
                'note' => (string)$r['note'], 'amount' => (float)$r['amount'], 'date' => (string)$r['tx_date'],
            ];
        }
        return $out;
    }
    if ($name === 'debts') {
        $out = [];
        foreach ($pdo->query('SELECT * FROM finance_debts ORDER BY debt_date DESC, id DESC')->fetchAll() as $r) {
            $out[] = [
                'id' => (string)$r['id'],
                'type' => (string)$r['debt_type'],
                'person' => (string)$r['person'],
                'totalAmount' => (float)$r['total_amount'],
                'paidAmount' => (float)$r['paid_amount'],
                'dueDate' => (string)$r['due_date'],
                'note' => (string)$r['note'],
                'date' => (string)$r['debt_date'],
            ];
        }
        return $out;
    }
    if ($name === 'goals') {
        $out = [];
        foreach ($pdo->query('SELECT * FROM goals ORDER BY sort_order ASC, id ASC')->fetchAll() as $r) {
            $out[] = [
                'id' => (string)$r['id'], 'title' => (string)$r['title'], 'category' => (string)$r['category'],
                'current' => (float)$r['current_val'], 'target' => (float)$r['target_val'], 'step' => (float)$r['step_val'],
                'unit' => (string)$r['unit'], 'isCurrency' => ((int)$r['is_currency']) === 1,
            ];
        }
        return $out;
    }
    if ($name === 'plannerData') {
        $events = [];
        foreach ($pdo->query('SELECT * FROM calendar_events ORDER BY event_date ASC, event_time ASC, id ASC')->fetchAll() as $r) {
            $events[] = [
                'id' => (string)$r['id'], 'title' => (string)$r['title'], 'date' => (string)$r['event_date'],
                'time' => (string)$r['event_time'], 'category' => (string)$r['category'], 'note' => (string)($r['note'] ?? ''),
            ];
        }
        $todos = [];
        foreach ($pdo->query('SELECT * FROM todos ORDER BY sort_order ASC, id ASC')->fetchAll() as $r) {
            $todos[] = [
                'id' => (string)$r['id'], 'title' => (string)$r['title'], 'done' => ((int)$r['done']) === 1,
                'priority' => (string)$r['priority'], 'dueDate' => (string)$r['due_date'], 'repeatDays' => (int)$r['repeat_days'],
            ];
        }
        $memos = [];
        foreach ($pdo->query('SELECT * FROM memos ORDER BY pinned DESC, sort_order ASC, id ASC')->fetchAll() as $r) {
            $memos[] = [
                'id' => (string)$r['id'], 'title' => (string)$r['title'], 'content' => (string)$r['content'],
                'pinned' => ((int)$r['pinned']) === 1,
            ];
        }
        return ['events' => $events, 'todos' => $todos, 'memos' => $memos];
    }
    return null;
}

function saveSection($pdo, $name, $data, $now) {
    if ($name === 'settings' && is_array($data)) {
        $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('global_settings', :val, :ts) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
        $st->execute([':val' => json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), ':ts' => $now]);
        return;
    }
    if ($name === 'sawahData' && is_array($data)) {
        if (isset($data['seasons']) && is_array($data['seasons'])) {
            $pdo->exec('DELETE FROM sawah_seasons');
            $activeId = (string)($data['activeSeasonId'] ?? '');
            $st = $pdo->prepare('INSERT INTO sawah_seasons (id, name, start_date, note, is_active, sort_order, updated_at) VALUES (:id, :name, :start_date, :note, :is_active, :sort_order, :updated_at)');
            foreach ($data['seasons'] as $i => $s) {
                $sid = substr((string)($s['id'] ?? ('mt-' . $i)), 0, 64);
                $st->execute([
                    ':id' => $sid,
                    ':name' => substr((string)($s['name'] ?? 'Musim Tanam'), 0, 120),
                    ':start_date' => substr((string)($s['startDate'] ?? ''), 0, 16),
                    ':note' => substr((string)($s['note'] ?? ''), 0, 255),
                    ':is_active' => ($sid === $activeId) ? 1 : 0,
                    ':sort_order' => $i,
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['plots']) && is_array($data['plots'])) {
            $pdo->exec('DELETE FROM sawah_plots');
            $st = $pdo->prepare('INSERT INTO sawah_plots (id, name, lokasi, ownership, luas_bata, varietas, tanggal_tanam, target_panen_hst, sewa_amount, sewa_periode, musim_per_tahun, sim_ton_per_bau, sim_harga_gkp, sort_order, updated_at) VALUES (:id, :name, :lokasi, :ownership, :luas_bata, :varietas, :tanggal_tanam, :target_panen_hst, :sewa_amount, :sewa_periode, :musim_per_tahun, :sim_ton_per_bau, :sim_harga_gkp, :sort_order, :updated_at)');
            foreach ($data['plots'] as $i => $p) {
                $st->execute([
                    ':id' => substr((string)($p['id'] ?? ('plot-' . $i)), 0, 64),
                    ':name' => substr((string)($p['name'] ?? 'Petak'), 0, 120),
                    ':lokasi' => substr((string)($p['lokasi'] ?? 'Indramayu'), 0, 120),
                    ':ownership' => (($p['ownership'] ?? 'milik') === 'sewa') ? 'sewa' : 'milik',
                    ':luas_bata' => (float)($p['luasBata'] ?? 500),
                    ':varietas' => substr((string)($p['varietas'] ?? 'Inpari 32'), 0, 80),
                    ':tanggal_tanam' => substr((string)($p['tanggalTanam'] ?? date('Y-m-d')), 0, 16),
                    ':target_panen_hst' => (int)($p['targetPanenHST'] ?? 110),
                    ':sewa_amount' => (float)($p['sewaAmount'] ?? 0),
                    ':sewa_periode' => (($p['sewaPeriode'] ?? 'tahun') === 'musim') ? 'musim' : 'tahun',
                    ':musim_per_tahun' => max(1, (int)($p['musimPerTahun'] ?? 2)),
                    ':sim_ton_per_bau' => (float)($p['simTonPerBau'] ?? 5.5),
                    ':sim_harga_gkp' => (float)($p['simHargaGKP'] ?? 6600),
                    ':sort_order' => $i,
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['expenses']) && is_array($data['expenses'])) {
            $pdo->exec('DELETE FROM sawah_expenses');
            $st = $pdo->prepare('INSERT INTO sawah_expenses (id, season_id, plot_id, category, note, amount, exp_date, updated_at) VALUES (:id, :season_id, :plot_id, :category, :note, :amount, :exp_date, :updated_at)');
            foreach ($data['expenses'] as $i => $e) {
                $st->execute([
                    ':id' => substr((string)($e['id'] ?? ('exp-' . $i)), 0, 64),
                    ':season_id' => substr((string)($e['seasonId'] ?? ''), 0, 64),
                    ':plot_id' => substr((string)($e['plotId'] ?? ''), 0, 64),
                    ':category' => substr((string)($e['category'] ?? 'lainnya'), 0, 64),
                    ':note' => substr((string)($e['note'] ?? ''), 0, 255),
                    ':amount' => (float)($e['amount'] ?? 0),
                    ':exp_date' => substr((string)($e['date'] ?? date('Y-m-d')), 0, 16),
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['harvests']) && is_array($data['harvests'])) {
            $pdo->exec('DELETE FROM sawah_harvests');
            $st = $pdo->prepare('INSERT INTO sawah_harvests (id, season_id, plot_id, plot_name, harvest_date, kg, price, modal, luas_bata, note, updated_at) VALUES (:id, :season_id, :plot_id, :plot_name, :harvest_date, :kg, :price, :modal, :luas_bata, :note, :updated_at)');
            foreach ($data['harvests'] as $i => $h) {
                $st->execute([
                    ':id' => substr((string)($h['id'] ?? ('hv-' . $i)), 0, 64),
                    ':season_id' => substr((string)($h['seasonId'] ?? ''), 0, 64),
                    ':plot_id' => substr((string)($h['plotId'] ?? ''), 0, 64),
                    ':plot_name' => substr((string)($h['plotName'] ?? ''), 0, 120),
                    ':harvest_date' => substr((string)($h['date'] ?? date('Y-m-d')), 0, 16),
                    ':kg' => (float)($h['kg'] ?? 0),
                    ':price' => (float)($h['price'] ?? 0),
                    ':modal' => (float)($h['modal'] ?? 0),
                    ':luas_bata' => (float)($h['luasBata'] ?? 0),
                    ':note' => substr((string)($h['note'] ?? ''), 0, 255),
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['logs']) && is_array($data['logs'])) {
            $pdo->exec('DELETE FROM sawah_logs');
            $st = $pdo->prepare('INSERT INTO sawah_logs (id, season_id, plot_id, log_date, hst, log_type, product, dose, note, updated_at) VALUES (:id, :season_id, :plot_id, :log_date, :hst, :log_type, :product, :dose, :note, :updated_at)');
            foreach ($data['logs'] as $i => $l) {
                $st->execute([
                    ':id' => substr((string)($l['id'] ?? ('log-' . $i)), 0, 64),
                    ':season_id' => substr((string)($l['seasonId'] ?? ''), 0, 64),
                    ':plot_id' => substr((string)($l['plotId'] ?? ''), 0, 64),
                    ':log_date' => substr((string)($l['date'] ?? date('Y-m-d')), 0, 16),
                    ':hst' => (int)($l['hst'] ?? 0),
                    ':log_type' => substr((string)($l['type'] ?? 'semprot'), 0, 32),
                    ':product' => substr((string)($l['product'] ?? ''), 0, 140),
                    ':dose' => substr((string)($l['dose'] ?? ''), 0, 100),
                    ':note' => substr((string)($l['note'] ?? ''), 0, 255),
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['kasbon']) && is_array($data['kasbon'])) {
            $pdo->exec('DELETE FROM sawah_kasbon');
            $st = $pdo->prepare('INSERT INTO sawah_kasbon (id, season_id, person, category, total_amount, paid_amount, note, kasbon_date, updated_at) VALUES (:id, :season_id, :person, :category, :total_amount, :paid_amount, :note, :kasbon_date, :updated_at)');
            foreach ($data['kasbon'] as $i => $k) {
                $st->execute([
                    ':id' => substr((string)($k['id'] ?? ('kb-' . $i)), 0, 64),
                    ':season_id' => substr((string)($k['seasonId'] ?? ''), 0, 64),
                    ':person' => substr((string)($k['person'] ?? 'Penerima'), 0, 120),
                    ':category' => substr((string)($k['category'] ?? 'buruh'), 0, 32),
                    ':total_amount' => (float)($k['totalAmount'] ?? 0),
                    ':paid_amount' => (float)($k['paidAmount'] ?? 0),
                    ':note' => substr((string)($k['note'] ?? ''), 0, 255),
                    ':kasbon_date' => substr((string)($k['date'] ?? date('Y-m-d')), 0, 16),
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['sopChecks']) || isset($data['seasonMeta'])) {
            $exPayload = json_encode([
                'sopChecks' => is_array($data['sopChecks'] ?? null) ? $data['sopChecks'] : [],
                'seasonMeta' => is_array($data['seasonMeta'] ?? null) ? $data['seasonMeta'] : [],
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $stEx = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('sawah_extras', :val, :ts) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
            $stEx->execute([':val' => $exPayload, ':ts' => $now]);
        }
        return;
    }
    if ($name === 'transactions' && is_array($data)) {
        $pdo->exec('DELETE FROM finance_transactions');
        $st = $pdo->prepare('INSERT INTO finance_transactions (id, tx_type, pot, note, amount, tx_date, updated_at) VALUES (:id, :tx_type, :pot, :note, :amount, :tx_date, :updated_at)');
        foreach ($data as $i => $t) {
            $rawType = (string)($t['type'] ?? 'expense');
            $safeType = in_array($rawType, ['income', 'expense', 'transfer_in', 'transfer_out'], true) ? $rawType : 'expense';
            $st->execute([
                ':id' => substr((string)($t['id'] ?? ('fin-' . $i)), 0, 64),
                ':tx_type' => $safeType,
                ':pot' => substr((string)($t['pot'] ?? 'operasional'), 0, 32),
                ':note' => substr((string)($t['note'] ?? ''), 0, 255),
                ':amount' => (float)($t['amount'] ?? 0),
                ':tx_date' => substr((string)($t['date'] ?? date('Y-m-d')), 0, 16),
                ':updated_at' => $now,
            ]);
        }
        return;
    }
    if ($name === 'debts' && is_array($data)) {
        $pdo->exec('DELETE FROM finance_debts');
        $st = $pdo->prepare('INSERT INTO finance_debts (id, debt_type, person, total_amount, paid_amount, due_date, note, debt_date, updated_at) VALUES (:id, :debt_type, :person, :total_amount, :paid_amount, :due_date, :note, :debt_date, :updated_at)');
        foreach ($data as $i => $d) {
            $st->execute([
                ':id' => substr((string)($d['id'] ?? ('debt-' . $i)), 0, 64),
                ':debt_type' => (($d['type'] ?? 'utang') === 'piutang') ? 'piutang' : 'utang',
                ':person' => substr((string)($d['person'] ?? 'Pihak'), 0, 120),
                ':total_amount' => (float)($d['totalAmount'] ?? 0),
                ':paid_amount' => (float)($d['paidAmount'] ?? 0),
                ':due_date' => substr((string)($d['dueDate'] ?? ''), 0, 16),
                ':note' => substr((string)($d['note'] ?? ''), 0, 255),
                ':debt_date' => substr((string)($d['date'] ?? date('Y-m-d')), 0, 16),
                ':updated_at' => $now,
            ]);
        }
        return;
    }
    if ($name === 'goals' && is_array($data)) {
        $pdo->exec('DELETE FROM goals');
        $st = $pdo->prepare('INSERT INTO goals (id, title, category, current_val, target_val, step_val, unit, is_currency, sort_order, updated_at) VALUES (:id, :title, :category, :current_val, :target_val, :step_val, :unit, :is_currency, :sort_order, :updated_at)');
        foreach ($data as $i => $g) {
            $st->execute([
                ':id' => substr((string)($g['id'] ?? ('goal-' . $i)), 0, 64),
                ':title' => substr((string)($g['title'] ?? 'Target'), 0, 160),
                ':category' => substr((string)($g['category'] ?? 'Finansial'), 0, 32),
                ':current_val' => (float)($g['current'] ?? 0),
                ':target_val' => max(1, (float)($g['target'] ?? 1)),
                ':step_val' => max(1, (float)($g['step'] ?? 1)),
                ':unit' => substr((string)($g['unit'] ?? 'Rp'), 0, 32),
                ':is_currency' => !empty($g['isCurrency']) ? 1 : 0,
                ':sort_order' => $i,
                ':updated_at' => $now,
            ]);
        }
        return;
    }
    if ($name === 'plannerData' && is_array($data)) {
        if (isset($data['events']) && is_array($data['events'])) {
            $pdo->exec('DELETE FROM calendar_events');
            $st = $pdo->prepare('INSERT INTO calendar_events (id, title, event_date, event_time, category, note, updated_at) VALUES (:id, :title, :event_date, :event_time, :category, :note, :updated_at)');
            foreach ($data['events'] as $i => $ev) {
                $st->execute([
                    ':id' => substr((string)($ev['id'] ?? ('evt-' . $i)), 0, 64),
                    ':title' => substr((string)($ev['title'] ?? 'Agenda'), 0, 180),
                    ':event_date' => substr((string)($ev['date'] ?? date('Y-m-d')), 0, 16),
                    ':event_time' => substr((string)($ev['time'] ?? ''), 0, 16),
                    ':category' => substr((string)($ev['category'] ?? 'umum'), 0, 24),
                    ':note' => (string)($ev['note'] ?? ''),
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['todos']) && is_array($data['todos'])) {
            $pdo->exec('DELETE FROM todos');
            $st = $pdo->prepare('INSERT INTO todos (id, title, done, priority, due_date, repeat_days, sort_order, updated_at) VALUES (:id, :title, :done, :priority, :due_date, :repeat_days, :sort_order, :updated_at)');
            foreach ($data['todos'] as $i => $td) {
                $st->execute([
                    ':id' => substr((string)($td['id'] ?? ('todo-' . $i)), 0, 64),
                    ':title' => substr((string)($td['title'] ?? 'Task'), 0, 200),
                    ':done' => !empty($td['done']) ? 1 : 0,
                    ':priority' => (($td['priority'] ?? 'normal') === 'high') ? 'high' : 'normal',
                    ':due_date' => substr((string)($td['dueDate'] ?? ''), 0, 16),
                    ':repeat_days' => max(0, (int)($td['repeatDays'] ?? 0)),
                    ':sort_order' => $i,
                    ':updated_at' => $now,
                ]);
            }
        }
        if (isset($data['memos']) && is_array($data['memos'])) {
            $pdo->exec('DELETE FROM memos');
            $st = $pdo->prepare('INSERT INTO memos (id, title, content, pinned, sort_order, updated_at) VALUES (:id, :title, :content, :pinned, :sort_order, :updated_at)');
            foreach ($data['memos'] as $i => $mm) {
                $st->execute([
                    ':id' => substr((string)($mm['id'] ?? ('memo-' . $i)), 0, 64),
                    ':title' => substr((string)($mm['title'] ?? 'Memo'), 0, 160),
                    ':content' => (string)($mm['content'] ?? ''),
                    ':pinned' => !empty($mm['pinned']) ? 1 : 0,
                    ':sort_order' => $i,
                    ':updated_at' => $now,
                ]);
            }
        }
    }
}

// ---------- Routes ----------
if ($method === 'GET' && $action === 'version') {
    $versions = getVersions($pdo);
    jsonResponse(['ok' => true, 'empty' => !$versions, 'versions' => $versions ?: new stdClass()]);
}

if ($method === 'GET') {
    $versions = getVersions($pdo);
    if (!$versions) {
        jsonResponse(['ok' => true, 'empty' => true, 'versions' => new stdClass(), 'data' => null]);
    }
    $data = [];
    foreach (SECTIONS as $s) {
        $data[$s] = loadSection($pdo, $s);
    }
    jsonResponse(['ok' => true, 'empty' => false, 'versions' => $versions, 'data' => $data]);
}

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($body)) {
        jsonResponse(['ok' => false, 'error' => 'Payload JSON tidak valid.'], 400);
    }
    $sections = (isset($body['sections']) && is_array($body['sections'])) ? $body['sections'] : [];
    foreach (SECTIONS as $s) { // kompatibel klien lama
        if (!isset($sections[$s]) && isset($body[$s])) {
            $sections[$s] = $body[$s];
        }
    }
    $now = (int)round(microtime(true) * 1000);
    $device = substr((string)($body['deviceId'] ?? 'web'), 0, 64);
    $saved = [];

    try {
        $pdo->beginTransaction();
        $vst = $pdo->prepare('INSERT INTO section_versions (section_name, version, last_device) VALUES (:s, :v, :d) ON DUPLICATE KEY UPDATE version = VALUES(version), last_device = VALUES(last_device)');
        foreach ($sections as $name => $data) {
            if (!in_array($name, SECTIONS, true)) continue;
            saveSection($pdo, $name, $data, $now);
            $vst->execute([':s' => $name, ':v' => $now, ':d' => $device]);
            $saved[$name] = $now;
        }
        $pdo->commit();
        jsonResponse(['ok' => true, 'versions' => $saved ?: new stdClass()]);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonResponse(['ok' => false, 'error' => 'Gagal menyimpan ke MySQL: ' . $e->getMessage()], 500);
    }
}

jsonResponse(['ok' => false, 'error' => 'Method tidak didukung.'], 405);
