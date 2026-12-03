<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function jsonResponse($payload, $status = 200) {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

set_exception_handler(function ($e) {
    jsonResponse([
        'ok' => false,
        'error' => 'Server exception: ' . $e->getMessage(),
    ], 500);
});

if (!class_exists('PDO')) {
    jsonResponse(['ok' => false, 'error' => 'Ekstensi PHP PDO belum aktif di hosting.'], 500);
}

$drivers = PDO::getAvailableDrivers();
if (!in_array('mysql', $drivers, true)) {
    jsonResponse([
        'ok' => false,
        'error' => 'Ekstensi PHP pdo_mysql belum aktif. Aktifkan pdo_mysql di cPanel -> Select PHP Version.',
    ], 500);
}

$configFile = __DIR__ . '/config.php';
if (!file_exists($configFile)) {
    jsonResponse(['ok' => false, 'error' => 'File api/config.php tidak ditemukan.'], 500);
}

$cfg = require $configFile;

// Try configured host first, then fallback between localhost <-> 127.0.0.1
$hostsToTry = [$cfg['host']];
if ($cfg['host'] === 'localhost') {
    $hostsToTry[] = '127.0.0.1';
} elseif ($cfg['host'] === '127.0.0.1') {
    $hostsToTry[] = 'localhost';
}

$pdo = null;
$lastConnectError = '';
$connectedHost = $cfg['host'];

foreach ($hostsToTry as $tryHost) {
    try {
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=%s',
            $tryHost,
            (int)($cfg['port'] ?? 3306),
            $cfg['dbname'],
            $cfg['charset'] ?? 'utf8mb4'
        );

        $pdo = new PDO($dsn, $cfg['username'], $cfg['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $connectedHost = $tryHost;
        break;
    } catch (Exception $e) {
        $lastConnectError = $e->getMessage();
    }
}

if (!$pdo) {
    jsonResponse([
        'ok' => false,
        'error' => 'Koneksi MySQL gagal (' . $cfg['dbname'] . '): ' . $lastConnectError,
    ], 500);
}

function ensureSchema($pdo) {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS sync_meta (
            id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
            last_updated BIGINT UNSIGNED NOT NULL DEFAULT 0,
            last_device VARCHAR(64) NOT NULL DEFAULT ''
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS app_settings (
            setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
            setting_value TEXT NOT NULL,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS sawah_plots (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            lokasi VARCHAR(120) NOT NULL DEFAULT 'Indramayu',
            ownership VARCHAR(16) NOT NULL DEFAULT 'milik',
            luas_bata DOUBLE NOT NULL DEFAULT 500,
            varietas VARCHAR(80) NOT NULL DEFAULT 'Inpari 32',
            tanggal_tanam VARCHAR(16) NOT NULL,
            target_panen_hst INT NOT NULL DEFAULT 110,
            sewa_amount DOUBLE NOT NULL DEFAULT 0,
            sewa_periode VARCHAR(16) NOT NULL DEFAULT 'tahun',
            musim_per_tahun INT NOT NULL DEFAULT 2,
            sim_ton_per_bau DOUBLE NOT NULL DEFAULT 5.5,
            sim_harga_gkp DOUBLE NOT NULL DEFAULT 6600,
            sort_order INT NOT NULL DEFAULT 0,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS sawah_expenses (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            plot_id VARCHAR(64) NOT NULL,
            category VARCHAR(32) NOT NULL DEFAULT 'lainnya',
            note VARCHAR(255) NOT NULL DEFAULT '',
            amount DOUBLE NOT NULL DEFAULT 0,
            exp_date VARCHAR(16) NOT NULL,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
            INDEX idx_sawah_exp_plot (plot_id),
            INDEX idx_sawah_exp_date (exp_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS finance_transactions (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            tx_type VARCHAR(16) NOT NULL DEFAULT 'expense',
            pot VARCHAR(32) NOT NULL DEFAULT 'operasional',
            note VARCHAR(255) NOT NULL DEFAULT '',
            amount DOUBLE NOT NULL DEFAULT 0,
            tx_date VARCHAR(16) NOT NULL,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
            INDEX idx_fin_date (tx_date),
            INDEX idx_fin_pot (pot)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS goals (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            title VARCHAR(160) NOT NULL,
            category VARCHAR(32) NOT NULL DEFAULT 'Finansial',
            current_val DOUBLE NOT NULL DEFAULT 0,
            target_val DOUBLE NOT NULL DEFAULT 1,
            step_val DOUBLE NOT NULL DEFAULT 1,
            unit VARCHAR(32) NOT NULL DEFAULT 'Rp',
            is_currency TINYINT(1) NOT NULL DEFAULT 1,
            sort_order INT NOT NULL DEFAULT 0,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS calendar_events (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            title VARCHAR(180) NOT NULL,
            event_date VARCHAR(16) NOT NULL,
            event_time VARCHAR(16) NOT NULL DEFAULT '',
            category VARCHAR(24) NOT NULL DEFAULT 'umum',
            note TEXT,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
            INDEX idx_cal_date (event_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS todos (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            title VARCHAR(200) NOT NULL,
            done TINYINT(1) NOT NULL DEFAULT 0,
            priority VARCHAR(16) NOT NULL DEFAULT 'normal',
            due_date VARCHAR(16) NOT NULL DEFAULT '',
            sort_order INT NOT NULL DEFAULT 0,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS memos (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            title VARCHAR(160) NOT NULL,
            content TEXT NOT NULL,
            pinned TINYINT(1) NOT NULL DEFAULT 0,
            sort_order INT NOT NULL DEFAULT 0,
            updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
}

try {
    ensureSchema($pdo);
} catch (Exception $e) {
    jsonResponse([
        'ok' => false,
        'error' => 'Gagal menyiapkan tabel MySQL: ' . $e->getMessage(),
    ], 500);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

if ($method === 'GET' && $action === 'version') {
    $stmt = $pdo->query('SELECT last_updated, last_device FROM sync_meta WHERE id = 1 LIMIT 1');
    $meta = $stmt->fetch();
    jsonResponse([
        'ok' => true,
        'empty' => !$meta,
        'lastUpdated' => $meta ? (int)$meta['last_updated'] : 0,
        'lastDevice' => $meta ? (string)$meta['last_device'] : '',
    ]);
}

if ($method === 'GET' && $action === 'health') {
    $stmt = $pdo->query('SELECT last_updated FROM sync_meta WHERE id = 1 LIMIT 1');
    $meta = $stmt->fetch();
    jsonResponse([
        'ok' => true,
        'php' => PHP_VERSION,
        'host' => $connectedHost,
        'db' => $cfg['dbname'],
        'initialized' => (bool)$meta,
        'lastUpdated' => $meta ? (int)$meta['last_updated'] : 0,
    ]);
}

if ($method === 'GET') {
    $metaStmt = $pdo->query('SELECT last_updated, last_device FROM sync_meta WHERE id = 1 LIMIT 1');
    $meta = $metaStmt->fetch();

    if (!$meta) {
        jsonResponse([
            'ok' => true,
            'empty' => true,
            'lastUpdated' => 0,
            'data' => null,
        ]);
    }

    $settings = null;
    $setStmt = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'global_settings' LIMIT 1");
    $setRow = $setStmt->fetch();
    if ($setRow) {
        $decoded = json_decode($setRow['setting_value'], true);
        if (is_array($decoded)) {
            $settings = $decoded;
        }
    }

    $plots = [];
    $plotRows = $pdo->query('SELECT * FROM sawah_plots ORDER BY sort_order ASC, id ASC')->fetchAll();
    foreach ($plotRows as $r) {
        $plots[] = [
            'id' => (string)$r['id'],
            'name' => (string)$r['name'],
            'lokasi' => (string)$r['lokasi'],
            'ownership' => (string)$r['ownership'],
            'luasBata' => (float)$r['luas_bata'],
            'varietas' => (string)$r['varietas'],
            'tanggalTanam' => (string)$r['tanggal_tanam'],
            'targetPanenHST' => (int)$r['target_panen_hst'],
            'sewaAmount' => (float)$r['sewa_amount'],
            'sewaPeriode' => (string)$r['sewa_periode'],
            'musimPerTahun' => (int)$r['musim_per_tahun'],
            'simTonPerBau' => (float)$r['sim_ton_per_bau'],
            'simHargaGKP' => (float)$r['sim_harga_gkp'],
        ];
    }

    $expenses = [];
    $expRows = $pdo->query('SELECT * FROM sawah_expenses ORDER BY exp_date DESC, id DESC')->fetchAll();
    foreach ($expRows as $r) {
        $expenses[] = [
            'id' => (string)$r['id'],
            'plotId' => (string)$r['plot_id'],
            'category' => (string)$r['category'],
            'note' => (string)$r['note'],
            'amount' => (float)$r['amount'],
            'date' => (string)$r['exp_date'],
        ];
    }

    $transactions = [];
    $txRows = $pdo->query('SELECT * FROM finance_transactions ORDER BY tx_date DESC, id DESC')->fetchAll();
    foreach ($txRows as $r) {
        $transactions[] = [
            'id' => (string)$r['id'],
            'type' => (string)$r['tx_type'],
            'pot' => (string)$r['pot'],
            'note' => (string)$r['note'],
            'amount' => (float)$r['amount'],
            'date' => (string)$r['tx_date'],
        ];
    }

    $goals = [];
    $goalRows = $pdo->query('SELECT * FROM goals ORDER BY sort_order ASC, id ASC')->fetchAll();
    foreach ($goalRows as $r) {
        $goals[] = [
            'id' => (string)$r['id'],
            'title' => (string)$r['title'],
            'category' => (string)$r['category'],
            'current' => (float)$r['current_val'],
            'target' => (float)$r['target_val'],
            'step' => (float)$r['step_val'],
            'unit' => (string)$r['unit'],
            'isCurrency' => ((int)$r['is_currency']) === 1,
        ];
    }

    $events = [];
    $evtRows = $pdo->query('SELECT * FROM calendar_events ORDER BY event_date ASC, event_time ASC, id ASC')->fetchAll();
    foreach ($evtRows as $r) {
        $events[] = [
            'id' => (string)$r['id'],
            'title' => (string)$r['title'],
            'date' => (string)$r['event_date'],
            'time' => (string)$r['event_time'],
            'category' => (string)$r['category'],
            'note' => (string)($r['note'] ?? ''),
        ];
    }

    $todos = [];
    $todoRows = $pdo->query('SELECT * FROM todos ORDER BY sort_order ASC, id ASC')->fetchAll();
    foreach ($todoRows as $r) {
        $todos[] = [
            'id' => (string)$r['id'],
            'title' => (string)$r['title'],
            'done' => ((int)$r['done']) === 1,
            'priority' => (string)$r['priority'],
            'dueDate' => (string)$r['due_date'],
        ];
    }

    $memos = [];
    $memoRows = $pdo->query('SELECT * FROM memos ORDER BY pinned DESC, sort_order ASC, id ASC')->fetchAll();
    foreach ($memoRows as $r) {
        $memos[] = [
            'id' => (string)$r['id'],
            'title' => (string)$r['title'],
            'content' => (string)$r['content'],
            'pinned' => ((int)$r['pinned']) === 1,
        ];
    }

    jsonResponse([
        'ok' => true,
        'empty' => false,
        'lastUpdated' => (int)$meta['last_updated'],
        'lastDevice' => (string)$meta['last_device'],
        'data' => [
            'settings' => $settings,
            'sawahData' => [
                'plots' => $plots,
                'expenses' => $expenses,
            ],
            'transactions' => $transactions,
            'goals' => $goals,
            'plannerData' => [
                'events' => $events,
                'todos' => $todos,
                'memos' => $memos,
            ],
        ],
    ]);
}

if ($method === 'POST') {
    $raw = file_get_contents('php://input');
    $body = json_decode($raw ?: '', true);

    if (!is_array($body)) {
        jsonResponse(['ok' => false, 'error' => 'Payload JSON tidak valid.'], 400);
    }

    $nowMs = (int)round(microtime(true) * 1000);
    $deviceId = substr((string)($body['deviceId'] ?? 'web'), 0, 64);
    $settings = $body['settings'] ?? null;
    $sawahData = $body['sawahData'] ?? null;
    $transactions = $body['transactions'] ?? null;
    $goals = $body['goals'] ?? null;
    $plannerData = $body['plannerData'] ?? null;

    try {
        $pdo->beginTransaction();

        if (is_array($settings)) {
            $stmt = $pdo->prepare("
                INSERT INTO app_settings (setting_key, setting_value, updated_at)
                VALUES ('global_settings', :val, :ts)
                ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)
            ");
            $stmt->execute([
                ':val' => json_encode($settings, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':ts' => $nowMs,
            ]);
        }

        if (is_array($sawahData) && isset($sawahData['plots']) && is_array($sawahData['plots'])) {
            $pdo->exec('DELETE FROM sawah_plots');
            $stmt = $pdo->prepare("
                INSERT INTO sawah_plots
                (id, name, lokasi, ownership, luas_bata, varietas, tanggal_tanam, target_panen_hst, sewa_amount, sewa_periode, musim_per_tahun, sim_ton_per_bau, sim_harga_gkp, sort_order, updated_at)
                VALUES
                (:id, :name, :lokasi, :ownership, :luas_bata, :varietas, :tanggal_tanam, :target_panen_hst, :sewa_amount, :sewa_periode, :musim_per_tahun, :sim_ton_per_bau, :sim_harga_gkp, :sort_order, :updated_at)
            ");
            foreach ($sawahData['plots'] as $idx => $p) {
                $stmt->execute([
                    ':id' => substr((string)($p['id'] ?? ('plot-' . $idx)), 0, 64),
                    ':name' => substr((string)($p['name'] ?? 'Petak'), 0, 120),
                    ':lokasi' => substr((string)($p['lokasi'] ?? 'Indramayu'), 0, 120),
                    ':ownership' => ($p['ownership'] ?? 'milik') === 'sewa' ? 'sewa' : 'milik',
                    ':luas_bata' => (float)($p['luasBata'] ?? 500),
                    ':varietas' => substr((string)($p['varietas'] ?? 'Inpari 32'), 0, 80),
                    ':tanggal_tanam' => substr((string)($p['tanggalTanam'] ?? date('Y-m-d')), 0, 16),
                    ':target_panen_hst' => (int)($p['targetPanenHST'] ?? 110),
                    ':sewa_amount' => (float)($p['sewaAmount'] ?? 0),
                    ':sewa_periode' => ($p['sewaPeriode'] ?? 'tahun') === 'musim' ? 'musim' : 'tahun',
                    ':musim_per_tahun' => max(1, (int)($p['musimPerTahun'] ?? 2)),
                    ':sim_ton_per_bau' => (float)($p['simTonPerBau'] ?? 5.5),
                    ':sim_harga_gkp' => (float)($p['simHargaGKP'] ?? 6600),
                    ':sort_order' => $idx,
                    ':updated_at' => $nowMs,
                ]);
            }
        }

        if (is_array($sawahData) && isset($sawahData['expenses']) && is_array($sawahData['expenses'])) {
            $pdo->exec('DELETE FROM sawah_expenses');
            $stmt = $pdo->prepare("
                INSERT INTO sawah_expenses (id, plot_id, category, note, amount, exp_date, updated_at)
                VALUES (:id, :plot_id, :category, :note, :amount, :exp_date, :updated_at)
            ");
            foreach ($sawahData['expenses'] as $idx => $e) {
                $stmt->execute([
                    ':id' => substr((string)($e['id'] ?? ('exp-' . $idx)), 0, 64),
                    ':plot_id' => substr((string)($e['plotId'] ?? ''), 0, 64),
                    ':category' => substr((string)($e['category'] ?? 'lainnya'), 0, 32),
                    ':note' => substr((string)($e['note'] ?? ''), 0, 255),
                    ':amount' => (float)($e['amount'] ?? 0),
                    ':exp_date' => substr((string)($e['date'] ?? date('Y-m-d')), 0, 16),
                    ':updated_at' => $nowMs,
                ]);
            }
        }

        if (is_array($transactions)) {
            $pdo->exec('DELETE FROM finance_transactions');
            $stmt = $pdo->prepare("
                INSERT INTO finance_transactions (id, tx_type, pot, note, amount, tx_date, updated_at)
                VALUES (:id, :tx_type, :pot, :note, :amount, :tx_date, :updated_at)
            ");
            foreach ($transactions as $idx => $t) {
                $stmt->execute([
                    ':id' => substr((string)($t['id'] ?? ('fin-' . $idx)), 0, 64),
                    ':tx_type' => ($t['type'] ?? 'expense') === 'income' ? 'income' : 'expense',
                    ':pot' => substr((string)($t['pot'] ?? 'operasional'), 0, 32),
                    ':note' => substr((string)($t['note'] ?? ''), 0, 255),
                    ':amount' => (float)($t['amount'] ?? 0),
                    ':tx_date' => substr((string)($t['date'] ?? date('Y-m-d')), 0, 16),
                    ':updated_at' => $nowMs,
                ]);
            }
        }

        if (is_array($goals)) {
            $pdo->exec('DELETE FROM goals');
            $stmt = $pdo->prepare("
                INSERT INTO goals (id, title, category, current_val, target_val, step_val, unit, is_currency, sort_order, updated_at)
                VALUES (:id, :title, :category, :current_val, :target_val, :step_val, :unit, :is_currency, :sort_order, :updated_at)
            ");
            foreach ($goals as $idx => $g) {
                $stmt->execute([
                    ':id' => substr((string)($g['id'] ?? ('goal-' . $idx)), 0, 64),
                    ':title' => substr((string)($g['title'] ?? 'Target'), 0, 160),
                    ':category' => substr((string)($g['category'] ?? 'Finansial'), 0, 32),
                    ':current_val' => (float)($g['current'] ?? 0),
                    ':target_val' => max(1, (float)($g['target'] ?? 1)),
                    ':step_val' => max(1, (float)($g['step'] ?? 1)),
                    ':unit' => substr((string)($g['unit'] ?? 'Rp'), 0, 32),
                    ':is_currency' => !empty($g['isCurrency']) ? 1 : 0,
                    ':sort_order' => $idx,
                    ':updated_at' => $nowMs,
                ]);
            }
        }

        if (is_array($plannerData)) {
            if (isset($plannerData['events']) && is_array($plannerData['events'])) {
                $pdo->exec('DELETE FROM calendar_events');
                $stmt = $pdo->prepare("
                    INSERT INTO calendar_events (id, title, event_date, event_time, category, note, updated_at)
                    VALUES (:id, :title, :event_date, :event_time, :category, :note, :updated_at)
                ");
                foreach ($plannerData['events'] as $idx => $ev) {
                    $stmt->execute([
                        ':id' => substr((string)($ev['id'] ?? ('evt-' . $idx)), 0, 64),
                        ':title' => substr((string)($ev['title'] ?? 'Agenda'), 0, 180),
                        ':event_date' => substr((string)($ev['date'] ?? date('Y-m-d')), 0, 16),
                        ':event_time' => substr((string)($ev['time'] ?? ''), 0, 16),
                        ':category' => substr((string)($ev['category'] ?? 'umum'), 0, 24),
                        ':note' => (string)($ev['note'] ?? ''),
                        ':updated_at' => $nowMs,
                    ]);
                }
            }

            if (isset($plannerData['todos']) && is_array($plannerData['todos'])) {
                $pdo->exec('DELETE FROM todos');
                $stmt = $pdo->prepare("
                    INSERT INTO todos (id, title, done, priority, due_date, sort_order, updated_at)
                    VALUES (:id, :title, :done, :priority, :due_date, :sort_order, :updated_at)
                ");
                foreach ($plannerData['todos'] as $idx => $td) {
                    $stmt->execute([
                        ':id' => substr((string)($td['id'] ?? ('todo-' . $idx)), 0, 64),
                        ':title' => substr((string)($td['title'] ?? 'Task'), 0, 200),
                        ':done' => !empty($td['done']) ? 1 : 0,
                        ':priority' => ($td['priority'] ?? 'normal') === 'high' ? 'high' : 'normal',
                        ':due_date' => substr((string)($td['dueDate'] ?? ''), 0, 16),
                        ':sort_order' => $idx,
                        ':updated_at' => $nowMs,
                    ]);
                }
            }

            if (isset($plannerData['memos']) && is_array($plannerData['memos'])) {
                $pdo->exec('DELETE FROM memos');
                $stmt = $pdo->prepare("
                    INSERT INTO memos (id, title, content, pinned, sort_order, updated_at)
                    VALUES (:id, :title, :content, :pinned, :sort_order, :updated_at)
                ");
                foreach ($plannerData['memos'] as $idx => $mm) {
                    $stmt->execute([
                        ':id' => substr((string)($mm['id'] ?? ('memo-' . $idx)), 0, 64),
                        ':title' => substr((string)($mm['title'] ?? 'Memo'), 0, 160),
                        ':content' => (string)($mm['content'] ?? ''),
                        ':pinned' => !empty($mm['pinned']) ? 1 : 0,
                        ':sort_order' => $idx,
                        ':updated_at' => $nowMs,
                    ]);
                }
            }
        }

        $metaStmt = $pdo->prepare("
            INSERT INTO sync_meta (id, last_updated, last_device)
            VALUES (1, :ts, :dev)
            ON DUPLICATE KEY UPDATE last_updated = VALUES(last_updated), last_device = VALUES(last_device)
        ");
        $metaStmt->execute([
            ':ts' => $nowMs,
            ':dev' => $deviceId,
        ]);

        $pdo->commit();
        jsonResponse([
            'ok' => true,
            'lastUpdated' => $nowMs,
        ]);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse([
            'ok' => false,
            'error' => 'Gagal menyimpan ke MySQL: ' . $e->getMessage(),
        ], 500);
    }
}

jsonResponse(['ok' => false, 'error' => 'Method tidak didukung.'], 405);
