<?php
/**
 * Deskboard AI Cache & Smart RAG Engine (Zero-dependency PHP)
 * 1. Persistent BM25 Inverted-Index Cache untuk folder api/knowledge/ (.ai_index_cache.json)
 *    - Auto-rebuild hanya jika ada file baru/berubah/dihapus
 *    - Pemecahan chunk cerdas (~750 karakter) + stopword Indonesia + ekspansi sinonim pertanian/keuangan
 *    - Hanya mengirim potongan yang benar-benar relevan (hemat token drastis)
 * 2. Intent-Based Context Pruning + DB Snapshot Cache (hemat 50-70% token konteks)
 * 3. Q&A Answer Cache otomatis (auto-invalidasi saat data MySQL atau materi berubah)
 */

if (!defined('AI_CACHE_LOADED')) {
    define('AI_CACHE_LOADED', true);

    function aiStopwords() {
        static $sw = null;
        if ($sw !== null) return $sw;
        $list = [
            'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'dengan', 'pada', 'ini', 'itu',
            'atau', 'jika', 'kalau', 'bisa', 'apa', 'bagaimana', 'berapa', 'kenapa',
            'mengapa', 'siapa', 'kapan', 'dimana', 'mana', 'saya', 'aku', 'kamu', 'kita',
            'kami', 'mereka', 'nya', 'adalah', 'ialah', 'yaitu', 'sebagai', 'oleh',
            'dalam', 'akan', 'sudah', 'belum', 'telah', 'sedang', 'harus', 'perlu',
            'boleh', 'tidak', 'tak', 'bukan', 'juga', 'lagi', 'lebih', 'sangat', 'paling',
            'agar', 'supaya', 'karena', 'sebab', 'tapi', 'tetapi', 'namun', 'serta',
            'saat', 'ketika', 'bila', 'misal', 'seperti', 'jadi', 'buat', 'cara', 'tolong',
            'kasih', 'beri', 'coba', 'dong', 'nih', 'ya', 'yah', 'sih', 'kan', 'pun',
            'ada', 'sama', 'semua', 'setiap', 'tiap', 'para', 'hal', 'hari', 'bulan', 'tahun',
        ];
        $sw = array_fill_keys($list, true);
        return $sw;
    }

    function aiSynonyms() {
        return [
            'kresek' => ['hdb', 'hawar', 'xanthomonas', 'bakteri'],
            'hdb' => ['kresek', 'hawar', 'xanthomonas'],
            'blas' => ['blast', 'pyricularia', 'bercak', 'leher'],
            'blast' => ['blas', 'pyricularia', 'bercak'],
            'sundep' => ['penggerek', 'beluk', 'scirpophaga', 'batang'],
            'beluk' => ['sundep', 'penggerek', 'scirpophaga'],
            'wereng' => ['wbc', 'nilaparvata', 'coklat', 'hopperburn'],
            'wbc' => ['wereng', 'nilaparvata', 'coklat'],
            'pupuk' => ['urea', 'npk', 'phonska', 'sp36', 'kcl', 'bwd', 'pemupukan'],
            'urea' => ['pupuk', 'nitrogen', 'bwd'],
            'npk' => ['pupuk', 'phonska', 'majemuk'],
            'air' => ['awd', 'irigasi', 'pengairan', 'macak', 'genangan'],
            'awd' => ['air', 'irigasi', 'pipa', 'macak'],
            'gulma' => ['rumput', 'herbisida', 'matun', 'ngarambet'],
            'sewa' => ['catu', 'maro', 'mertelu', 'bagi', 'hasil', 'bep'],
            'catu' => ['sewa', 'bagi', 'hasil', '6:1'],
            'harga' => ['gkp', 'hpp', 'bulog', 'gabah', 'bep'],
            'gkp' => ['harga', 'hpp', 'bulog', 'gabah'],
            'asuransi' => ['autp', 'erdkk', 'subsidi', 'puso'],
            'autp' => ['asuransi', 'puso', 'premi'],
            'erdkk' => ['rdkk', 'subsidi', 'pupuk', 'kelompok'],
            'rdkk' => ['erdkk', 'subsidi', 'pupuk'],
            'semprot' => ['pestisida', 'fungisida', 'insektisida', 'stomata', 'tangki', 'dosis'],
            'panen' => ['combine', 'gabah', 'rendemen', 'hst', 'gkp'],
            'kuning' => ['bwd', 'nitrogen', 'klowor', 'tungro', 'kresek'],
            'klowor' => ['kuning', 'tungro', 'virus', 'wereng'],
        ];
    }

    function aiSanitizeUtf8($text) {
        $s = (string)$text;
        if (function_exists('iconv')) {
            $clean = @iconv('UTF-8', 'UTF-8//IGNORE', $s);
            if (is_string($clean)) $s = $clean;
        } elseif (function_exists('mb_convert_encoding')) {
            $s = (string)@mb_convert_encoding($s, 'UTF-8', 'UTF-8');
        }
        return (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/', ' ', $s);
    }

    function aiTokenize($text, $expandSynonyms = false) {
        $low = mb_strtolower(aiSanitizeUtf8($text), 'UTF-8');
        $raw = @preg_split('/[^a-z0-9]+/u', $low);
        if (!is_array($raw)) {
            $raw = preg_split('/[^a-z0-9]+/', $low) ?: [];
        }
        $sw = aiStopwords();
        $tokens = [];
        foreach ($raw as $w) {
            if (strlen($w) < 2) continue;
            if (isset($sw[$w])) continue;
            if (strlen($w) === 2 && !ctype_digit($w)) continue;
            $tokens[] = $w;
        }
        if ($expandSynonyms && $tokens) {
            $syn = aiSynonyms();
            $extra = [];
            foreach ($tokens as $t) {
                if (isset($syn[$t])) {
                    foreach ($syn[$t] as $s) $extra[] = $s;
                }
            }
            $tokens = array_merge($tokens, $extra);
        }
        return $tokens;
    }

    function aiKnowledgeFingerprint($kDir) {
        if (!is_dir($kDir)) return 'empty';
        $sig = [];
        foreach (scandir($kDir) as $f) {
            if ($f === '.' || $f === '..' || $f[0] === '.') continue;
            $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
            if (!in_array($ext, ['txt', 'md'], true)) continue;
            $p = $kDir . '/' . $f;
            if (is_file($p)) {
                $sig[] = $f . ':' . filemtime($p) . ':' . filesize($p);
            }
        }
        sort($sig);
        return sha1(implode('|', $sig));
    }

    function aiSplitIntoSmartChunks($file, $rawText, $maxChunkChars = 820) {
        $text = str_replace("\r\n", "\n", trim(aiSanitizeUtf8($rawText)));
        if ($text === '') return [];

        // Pecah per seksi [BAGIAN ...] atau heading markdown (# / ## / ###)
        $sections = preg_split('/(?=\[BAGIAN\s+\d+|^#{1,3}\s+)/m', $text);
        if (!$sections || count($sections) <= 1) {
            $sections = preg_split('/\n{2,}/', $text);
        }

        $chunks = [];
        $order = 0;
        foreach ($sections as $sec) {
            $sec = trim((string)$sec);
            if (strlen($sec) < 30) continue;

            // Ambil baris pertama sebagai judul seksi bila ada
            $lines = explode("\n", $sec);
            $firstLine = trim($lines[0]);
            $heading = (strlen($firstLine) <= 110 && (strpos($firstLine, '[BAGIAN') === 0 || strpos($firstLine, '#') === 0 || substr($firstLine, -1) === ':'))
                ? $firstLine
                : '';

            if (strlen($sec) <= $maxChunkChars) {
                $chunks[] = [
                    'file' => $file,
                    'order' => $order++,
                    'title' => $heading,
                    'text' => $sec,
                ];
                continue;
            }

            // Jika seksi panjang, pecah per paragraf/baris dengan mempertahankan judul seksi
            $paras = preg_split('/\n{2,}/', $sec);
            if (count($paras) <= 1) {
                $paras = explode("\n", $sec);
            }
            $buf = '';
            foreach ($paras as $para) {
                $para = trim($para);
                if ($para === '') continue;
                if ($buf !== '' && (strlen($buf) + strlen($para) + 2) > $maxChunkChars) {
                    $chunks[] = [
                        'file' => $file,
                        'order' => $order++,
                        'title' => $heading,
                        'text' => trim($buf),
                    ];
                    $buf = ($heading !== '' && strpos($para, $heading) !== 0) ? ($heading . "\n" . $para) : $para;
                } else {
                    $buf .= ($buf === '' ? '' : "\n") . $para;
                }
            }
            if (strlen(trim($buf)) >= 30) {
                $chunks[] = [
                    'file' => $file,
                    'order' => $order++,
                    'title' => $heading,
                    'text' => trim($buf),
                ];
            }
        }
        return $chunks;
    }

    function aiBuildKnowledgeIndex($kDir, $forceRebuild = false) {
        if (!is_dir($kDir)) return ['fingerprint' => 'empty', 'docCount' => 0, 'chunkCount' => 0, 'avgLen' => 1, 'df' => [], 'chunks' => []];
        $cacheFile = $kDir . '/.ai_index_cache.json';
        $fp = aiKnowledgeFingerprint($kDir);

        if (!$forceRebuild && is_file($cacheFile)) {
            $cached = json_decode((string)@file_get_contents($cacheFile), true);
            if (is_array($cached) && ($cached['fingerprint'] ?? '') === $fp && isset($cached['chunks']) && ($cached['ver'] ?? 0) === 2) {
                return $cached;
            }
        }

        $chunks = [];
        $docCount = 0;
        foreach (scandir($kDir) as $file) {
            if ($file === '.' || $file === '..' || $file[0] === '.') continue;
            $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
            if (!in_array($ext, ['txt', 'md'], true)) continue;
            $raw = (string)@file_get_contents($kDir . '/' . $file);
            if (trim($raw) === '') continue;
            $docCount++;
            $fileChunks = aiSplitIntoSmartChunks($file, $raw, 820);
            foreach ($fileChunks as $fc) {
                $toks = aiTokenize($fc['text'], false);
                $titleToks = $fc['title'] !== '' ? aiTokenize($fc['title'], false) : [];
                $tf = array_count_values($toks);
                // Beri bobot ekstra untuk kata di judul seksi
                foreach ($titleToks as $tt) {
                    $tf[$tt] = ($tf[$tt] ?? 0) + 2;
                }
                $fc['tf'] = $tf;
                $fc['len'] = max(1, count($toks));
                $chunks[] = $fc;
            }
        }

        // Hitung Document Frequency (DF) untuk BM25
        $df = [];
        $totalLen = 0;
        foreach ($chunks as $c) {
            $totalLen += $c['len'];
            foreach ($c['tf'] as $term => $_cnt) {
                $df[$term] = ($df[$term] ?? 0) + 1;
            }
        }
        $n = max(1, count($chunks));
        $index = [
            'ver' => 2,
            'fingerprint' => $fp,
            'builtAt' => date('c'),
            'docCount' => $docCount,
            'chunkCount' => count($chunks),
            'avgLen' => round($totalLen / $n, 2),
            'df' => $df,
            'chunks' => $chunks,
        ];
        $encodedIdx = json_encode($index, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_IGNORE);
        if (is_string($encodedIdx)) {
            @file_put_contents($cacheFile, $encodedIdx);
        }
        return $index;
    }

    /**
     * Versi detail: kembalikan teks materi relevan SEKALIGUS daftar sumber (nama file + judul seksi)
     * agar pengguna bisa memverifikasi referensi yang dipakai AI (anti-halusinasi).
     */
    function aiSearchKnowledgeDetailed($kDir, $queryText, $maxChars = 2200, $requireMatch = true) {
        $index = aiBuildKnowledgeIndex($kDir, false);
        $chunks = $index['chunks'] ?? [];
        if (!$chunks) return ['text' => '', 'sources' => []];

        $qTokens = array_values(array_unique(aiTokenize($queryText, true)));
        if (!$qTokens) {
            if ($requireMatch) return ['text' => '', 'sources' => []];
            $first = $chunks[0];
            $lbl = $first['file'] . (!empty($first['title']) ? ' · ' . mb_substr($first['title'], 0, 48, 'UTF-8') : '');
            return [
                'text' => "[Sumber: {$first['file']}]\n" . substr($first['text'], 0, $maxChars),
                'sources' => [$lbl],
            ];
        }

        $N = max(1, (int)$index['chunkCount']);
        $avgLen = max(1.0, (float)$index['avgLen']);
        $df = $index['df'] ?? [];
        $k1 = 1.4;
        $b = 0.65;

        $scored = [];
        foreach ($chunks as $idx => $c) {
            $score = 0.0;
            $tfMap = $c['tf'] ?? [];
            $dl = max(1, (int)($c['len'] ?? 1));
            foreach ($qTokens as $term) {
                if (!isset($tfMap[$term])) continue;
                $tf = (float)$tfMap[$term];
                $docFreq = (float)($df[$term] ?? 1);
                $idf = log(1.0 + (($N - $docFreq + 0.5) / ($docFreq + 0.5)));
                $num = $tf * ($k1 + 1.0);
                $den = $tf + $k1 * (1.0 - $b + $b * ($dl / $avgLen));
                $score += $idf * ($num / $den);
            }
            if ($score > 0.0) {
                $scored[] = ['score' => $score, 'idx' => $idx];
            }
        }

        if (!$scored) {
            if ($requireMatch) return ['text' => '', 'sources' => []];
            $first = $chunks[0];
            $lbl = $first['file'] . (!empty($first['title']) ? ' · ' . mb_substr($first['title'], 0, 48, 'UTF-8') : '');
            return [
                'text' => "[Sumber: {$first['file']}]\n" . substr($first['text'], 0, $maxChars),
                'sources' => [$lbl],
            ];
        }

        usort($scored, function ($a, $b) {
            return $b['score'] <=> $a['score'];
        });

        $out = '';
        $sources = [];
        $picked = 0;
        foreach ($scored as $row) {
            if ($picked >= 3) break;
            $c = $chunks[$row['idx']];
            // Padatkan spasi/baris kosong berlebih untuk memangkas token
            $compactText = trim((string)preg_replace('/[ \t]{2,}/', ' ', (string)preg_replace('/\n{2,}/', "\n", (string)$c['text'])));
            $piece = "[{$c['file']}]\n" . $compactText . "\n";
            if (strlen($out) + strlen($piece) > $maxChars) {
                if ($out === '') {
                    $out = substr($piece, 0, $maxChars);
                    $titleShort = !empty($c['title']) ? ' · ' . mb_substr($c['title'], 0, 48, 'UTF-8') : '';
                    $sources[] = $c['file'] . $titleShort;
                }
                break;
            }
            $out .= $piece;
            $titleShort = !empty($c['title']) ? ' · ' . mb_substr($c['title'], 0, 48, 'UTF-8') : '';
            $sources[] = $c['file'] . $titleShort;
            $picked++;
        }
        return [
            'text' => trim($out),
            'sources' => array_values(array_unique($sources)),
        ];
    }

    function aiSearchKnowledge($kDir, $queryText, $maxChars = 1400, $requireMatch = true) {
        $res = aiSearchKnowledgeDetailed($kDir, $queryText, $maxChars, $requireMatch);
        return $res['text'];
    }

    /**
     * Ubah array konteks JSON menjadi format baris pipa (|) super ringkas.
     * Menghilangkan key JSON berulang -> hemat ~40-55% token input!
     */
    function aiCompactTable($title, $rows, $fields, $maxRows = 10) {
        if (!is_array($rows) || empty($rows)) return '';
        $slice = array_slice($rows, 0, $maxRows);
        $lines = [$title . ' (' . implode('|', $fields) . '):'];
        foreach ($slice as $r) {
            if (!is_array($r)) continue;
            $vals = [];
            foreach ($fields as $f) {
                $v = $r[$f] ?? '';
                if (is_bool($v)) $v = $v ? '1' : '0';
                $v = str_replace(["\r", "\n", '|'], [' ', ' ', '/'], (string)$v);
                $vals[] = mb_substr(trim($v), 0, 48, 'UTF-8');
            }
            $lines[] = implode('|', $vals);
        }
        return implode("\n", $lines);
    }

    function aiFormatCompactContext($ctx) {
        if (!is_array($ctx) || empty($ctx)) return '';
        $parts = [];
        if (!empty($ctx['cuaca']) && is_array($ctx['cuaca'])) {
            $c = $ctx['cuaca'];
            $parts[] = 'Cuaca:' . json_encode($c, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        if ($t = aiCompactTable('Petak', $ctx['sawahPetak'] ?? [], ['nama', 'status', 'luasBata', 'varietas', 'hst', 'targetPanenHst'], 8)) $parts[] = $t;
        if ($t = aiCompactTable('Musim', $ctx['sawahPerMusim'] ?? [], ['nama', 'aktif', 'totalOperasionalRp'], 3)) $parts[] = $t;
        if ($t = aiCompactTable('BiayaSawah', $ctx['biayaSawahTerbaru'] ?? [], ['tanggal', 'petak', 'kategori', 'catatan', 'nominalRp'], 8)) $parts[] = $t;
        if ($t = aiCompactTable('Jurnal', $ctx['jurnalSawah'] ?? [], ['tanggal', 'petak', 'hst', 'jenis', 'produk', 'dosis'], 6)) $parts[] = $t;
        if ($t = aiCompactTable('Panen', $ctx['riwayatPanen'] ?? [], ['plot_name', 'harvest_date', 'kg', 'price', 'modal'], 5)) $parts[] = $t;
        if ($t = aiCompactTable('Kasbon', $ctx['kasbonSawah'] ?? [], ['person', 'total_amount', 'paid_amount', 'note'], 6)) $parts[] = $t;
        if (!empty($ctx['keuangan6Bulan']) && is_array($ctx['keuangan6Bulan'])) {
            $ml = ['KasBulan(bln|masuk|keluar):'];
            foreach (array_slice($ctx['keuangan6Bulan'], 0, 3, true) as $ym => $mv) {
                $ml[] = $ym . '|' . ($mv['masuk'] ?? 0) . '|' . ($mv['keluar'] ?? 0);
            }
            $parts[] = implode("\n", $ml);
        }
        if (!empty($ctx['saldoDompet']) && is_array($ctx['saldoDompet'])) {
            $dl = [];
            foreach ($ctx['saldoDompet'] as $k => $v) $dl[] = "{$k}:{$v}";
            if ($dl) $parts[] = 'Saldo:' . implode(',', $dl);
        }
        if ($t = aiCompactTable('Tx', $ctx['transaksiTerbaru'] ?? [], ['tx_date', 'tx_type', 'pot', 'amount', 'note'], 10)) $parts[] = $t;
        if ($t = aiCompactTable('Utang', $ctx['utangPiutang'] ?? [], ['debt_type', 'person', 'total_amount', 'paid_amount', 'due_date'], 8)) $parts[] = $t;
        if ($t = aiCompactTable('Agenda', $ctx['agenda'] ?? [], ['event_date', 'event_time', 'title'], 8)) $parts[] = $t;
        if ($t = aiCompactTable('Todo', $ctx['todos'] ?? [], ['done', 'priority', 'due_date', 'title'], 10)) $parts[] = $t;
        if ($t = aiCompactTable('Memo', $ctx['memos'] ?? [], ['title', 'content'], 4)) $parts[] = $t;
        if ($t = aiCompactTable('Target', $ctx['target'] ?? [], ['title', 'current_val', 'target_val'], 5)) $parts[] = $t;
        return implode("\n\n", $parts);
    }

    function aiIntentLabels($intent) {
        $labels = [];
        if (!empty($intent['sawah'])) $labels[] = 'DB Sawah';
        if (!empty($intent['keuangan'])) $labels[] = 'DB Keuangan';
        if (!empty($intent['tugas'])) $labels[] = 'DB Agenda & To-Do';
        if (!empty($intent['cuaca'])) $labels[] = 'Cuaca Live';
        return $labels;
    }

    /**
     * Deteksi intent pertanyaan agar hanya mengirim data DB yang relevan (hemat 50-70% token).
     */
    function aiDetectIntent($question) {
        $q = mb_strtolower((string)$question, 'UTF-8');
        $isSawah = (bool)preg_match('/\b(sawah|padi|petak|blok|lahan|hst|pupuk|urea|npk|phonska|bwd|awd|irigasi|hama|wereng|kresek|blast|blas|sundep|beluk|gulma|semprot|panen|gabah|gkp|gkg|hpp|bulog|bep|rab|modal|sewa|catu|maro|mertelu|bau|bata|varietas|inpari|ciherang|autp|rdkk|erdkk|kasbon|musim|tanam|lelea|cuaca|hujan|stok|gudang|jurnal|combine|traktor)\b/i', $q);
        $isKeuangan = (bool)preg_match('/\b(uang|keuangan|saldo|dompet|pos|operasional|tabungan|darurat|pemasukan|pengeluaran|masuk|keluar|arus kas|cashflow|transfer|utang|hutang|piutang|cicilan|tagihan|nabung|boros|hemat|rupiah|transaksi|belanja|gaji|budget|untung|rugi|laba|profit|roi|bep|rab|modal|audit|anomali|bocor|kebocoran|pembukuan|database)\b/i', $q);
        $isTugas = (bool)preg_match('/\b(tugas|todo|to-do|agenda|jadwal|kalender|memo|catatan|target|progress|prioritas|fokus|besok|minggu ini|hari ini)\b/i', $q);

        if (!$isSawah && !$isKeuangan && !$isTugas) {
            return ['sawah' => true, 'keuangan' => true, 'tugas' => true, 'cuaca' => true];
        }
        return [
            'sawah' => $isSawah,
            'keuangan' => $isKeuangan,
            'tugas' => $isTugas,
            'cuaca' => $isSawah || (bool)preg_match('/\b(cuaca|hujan|panas|angin|semprot)\b/i', $q),
        ];
    }

    /**
     * Pangkas konteks full DB menjadi super-ringkas sesuai intent pertanyaan.
     */
    function aiPruneContextForQuestion($fullContext, $question) {
        $intent = aiDetectIntent($question);
        $db = $fullContext['databaseMySQL'] ?? [];
        $out = [];
        if ($intent['cuaca'] && !empty($fullContext['cuacaLive'])) {
            $out['cuaca'] = $fullContext['cuacaLive'];
        }
        if ($intent['sawah']) {
            $out['sawahPetak'] = $db['sawahPetak'] ?? [];
            $out['sawahPerMusim'] = $db['sawahPerMusim'] ?? [];
            $out['biayaSawahTerbaru'] = array_slice($db['biayaSawahTerbaru'] ?? [], 0, 10);
            $out['jurnalSawah'] = array_slice($db['jurnalPerawatanSawah'] ?? [], 0, 8);
            $out['riwayatPanen'] = array_slice($db['riwayatPanen'] ?? [], 0, 6);
            $out['kasbonSawah'] = array_slice($db['kasbonSawah'] ?? [], 0, 8);
        }
        if ($intent['keuangan']) {
            $out['keuangan6Bulan'] = $db['keuangan6Bulan'] ?? [];
            $out['saldoDompet'] = $db['saldoPosBulanIni'] ?? [];
            $out['transaksiTerbaru'] = array_slice($db['transaksiTerbaru'] ?? [], 0, 12);
            $out['utangPiutang'] = array_slice($db['bukuUtangPiutang'] ?? [], 0, 12);
        }
        if ($intent['tugas']) {
            $out['agenda'] = array_slice($db['agenda'] ?? [], 0, 10);
            $out['todos'] = array_slice($db['todos'] ?? [], 0, 15);
            $out['memos'] = array_slice($db['memos'] ?? [], 0, 6);
            $out['target'] = $db['target'] ?? [];
        }
        return ['intent' => $intent, 'context' => $out];
    }

    /**
     * Fingerprint perubahan data MySQL dari section_versions (1 query super ringan).
     * Otomatis berubah instan setiap kali Web atau Telegram menyimpan data baru.
     */
    function aiDbDataFingerprint($pdo) {
        if (!$pdo) return 'nodb';
        try {
            $row = $pdo->query('SELECT MAX(version) AS mx, COUNT(*) AS cnt, SUM(version) AS sm FROM section_versions')->fetch();
            if ($row && !empty($row['mx'])) {
                return (string)$row['mx'] . ':' . (string)$row['cnt'] . ':' . (string)$row['sm'];
            }
            $m = $pdo->query('SELECT last_updated FROM sync_meta WHERE id = 1 LIMIT 1')->fetch();
            return (string)($m['last_updated'] ?? '0');
        } catch (Exception $e) {
            return date('Y-m-d-H');
        }
    }

    function aiNormalizeQuestionKey($question) {
        $q = mb_strtolower(trim((string)$question), 'UTF-8');
        $q = preg_replace('/[^a-z0-9]+/u', ' ', $q);
        return trim(preg_replace('/\s+/', ' ', (string)$q));
    }

    /**
     * Deteksi pertanyaan bersifat "mencari fakta" (agronomi/harga/regulasi) yang layak dicari di web
     * bila materi lokal tidak punya jawabannya. Pertanyaan murni keuangan pribadi/tugas tidak dicari.
     */
    function aiNeedsWebSearch($question) {
        $q = mb_strtolower((string)$question, 'UTF-8');
        if (mb_strlen($q, 'UTF-8') < 12) return false;
        return (bool)preg_match('/\b(hama|penyakit|wereng|sundep|beluk|blas|blast|kresek|tungro|tikus|keong|walang|gulma|varietas|inpari|ciherang|mekongga|dosis|pupuk|urea|npk|phonska|pestisida|fungisida|insektisida|herbisida|bahan aktif|ambang|hpp|bulog|harga gabah|harga beras|harga pupuk|gkp|gkg|autp|asuransi|subsidi|rdkk|erdkk|het|permentan|kementan|bpp|ppl|irigasi|awd|bwd|legowo|benih|tanam|panen|rendemen|ton\/ha|produktivitas|cuaca ekstrem|el nino|la nina|musim tanam|kur tani|kredit usaha|referensi|regulasi|aturan terbaru|standar nasional)\b/i', $q);
    }

    function aiAnswerLooksMissing($answer) {
        $a = mb_strtolower((string)$answer, 'UTF-8');
        return (bool)preg_match('/(tidak tersedia|belum tersedia|tidak memiliki akses|tidak punya akses|tidak ada di basis data|tidak ditemukan di|tidak terdapat dalam|tidak tercantum|di luar referensi|belum ada data|tidak memuat informasi|tidak dapat mengakses internet|pencarian internet langsung|tidak bisa mengakses internet|cek langsung label)/i', $a);
    }

    function aiIsTrustedDomain($domain) {
        return (bool)preg_match('/(\.go\.id|\.ac\.id|\.sch\.id|irri\.org|fao\.org|cgiar\.org|worldbank\.org|ipcc\.ch|technologyindonesia\.id|kompas\.com|tempo\.co|antaranews\.com|\.edu$)/i', (string)$domain);
    }

    function aiIsSpamDomain($domain) {
        return (bool)preg_match('/(facebook\.com|instagram\.com|tiktok\.com|twitter\.com|x\.com|youtube\.com|shopee\.|tokopedia\.|lazada\.|bukalapak\.|brainly\.|quora\.com|reddit\.com|scribd\.com|pinterest\.)/i', (string)$domain);
    }

    /**
     * Riset web via Gemini Google Search grounding, hanya menyimpan jika ada sumber terpercaya.
     * Hasil ditulis ke api/knowledge/web_<hash>.txt lalu indeks BM25 dibangun ulang.
     * Return: ['ok'=>bool,'text'=>string,'sources'=>[], 'stored'=>bool, 'error'=>string]
     */
    function aiWebResearchAndStore($cfg, $question, $kDir, $lockedModel = '') {
        $gKey = trim((string)($cfg['gemini_api_key'] ?? ''));
        if ($gKey === '' || !function_exists('curl_init')) {
            return ['ok' => false, 'error' => 'gemini_api_key / cURL tidak tersedia untuk pencarian web.'];
        }
        $models = [];
        if ($lockedModel !== '' && stripos($lockedModel, 'gemini-') === 0) $models[] = $lockedModel;
        $models = array_values(array_unique(array_merge($models, ['gemini-3.8-flash', 'gemini-4-hydrogen'])));

        $sys = 'Kamu peneliti pertanian padi Indonesia. Cari di web dan UTAMAKAN sumber terpercaya: situs pemerintah (.go.id seperti pertanian.go.id, litbang.pertanian.go.id, bbpadi, bps.go.id, bulog.co.id, bmkg.go.id), perguruan tinggi (.ac.id), lembaga riset (IRRI, FAO). ABAIKAN blog, forum, toko online, dan media sosial. '
            . 'Jawab Bahasa Indonesia, padat, berisi angka+satuan+tahun/regulasi bila ada, maksimal 170 kata, tanpa tabel markdown. Jangan menebak. Jika sumber terpercaya tidak memuat jawabannya, tulis persis: TIDAK DITEMUKAN.';
        $payload = json_encode([
            'systemInstruction' => ['parts' => [['text' => $sys]]],
            'contents' => [['role' => 'user', 'parts' => [['text' => (string)$question]]]],
            'tools' => [['google_search' => new stdClass()]],
            'generationConfig' => [
                'temperature' => 0.2,
                'maxOutputTokens' => 1000,
                'thinkingConfig' => ['thinkingLevel' => 'low'],
            ],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $lastErr = 'Pencarian web tidak menghasilkan jawaban.';
        foreach ($models as $model) {
            $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($model) . ':generateContent?key=' . rawurlencode($gKey));
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_TIMEOUT => 45,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS => $payload,
            ]);
            $raw = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            $d = json_decode((string)$raw, true);
            if ($code < 200 || $code >= 300 || !isset($d['candidates'][0]['content']['parts'])) {
                $lastErr = $model . ': ' . ($d['error']['message'] ?? "HTTP {$code}");
                continue;
            }
            $text = '';
            foreach ($d['candidates'][0]['content']['parts'] as $part) {
                if (!empty($part['text']) && is_string($part['text']) && empty($part['thought'])) $text .= $part['text'];
            }
            $text = trim(aiSanitizeUtf8($text));
            if ($text === '' || stripos($text, 'TIDAK DITEMUKAN') !== false) {
                return ['ok' => false, 'error' => 'Sumber terpercaya tidak memuat jawaban.'];
            }

            $domains = [];
            foreach (($d['candidates'][0]['groundingMetadata']['groundingChunks'] ?? []) as $gc) {
                $title = trim((string)($gc['web']['title'] ?? ''));
                if ($title !== '') $domains[] = mb_strtolower($title, 'UTF-8');
            }
            $domains = array_values(array_unique($domains));
            $trusted = array_values(array_filter($domains, 'aiIsTrustedDomain'));
            $nonSpam = array_values(array_filter($domains, function ($dm) { return !aiIsSpamDomain($dm); }));
            $pickedDomains = $trusted ?: $nonSpam;
            if (!$pickedDomains) {
                return ['ok' => false, 'error' => 'Tidak ada sumber terpercaya pada hasil pencarian web.'];
            }

            // Simpan ke knowledge (satu file per pertanyaan; maks 30 file web terbaru)
            $slug = substr(sha1(aiNormalizeQuestionKey($question)), 0, 10);
            $file = $kDir . '/web_' . $slug . '.txt';
            $title = mb_substr(trim((string)preg_replace('/\s+/', ' ', (string)$question)), 0, 90, 'UTF-8');
            $body = "# Web: {$title}\n"
                . "Sumber terpercaya: " . implode(', ', $pickedDomains) . "\n"
                . "Dicari: " . date('Y-m-d') . " (via Google Search grounding)\n\n"
                . $text . "\n";
            if (!is_dir($kDir)) @mkdir($kDir, 0755, true);
            @file_put_contents($file, $body);

            $webFiles = glob($kDir . '/web_*.txt') ?: [];
            if (count($webFiles) > 30) {
                usort($webFiles, function ($a, $b) { return filemtime($a) <=> filemtime($b); });
                foreach (array_slice($webFiles, 0, count($webFiles) - 30) as $old) @unlink($old);
            }
            aiBuildKnowledgeIndex($kDir, true);

            $labels = array_map(function ($dm) { return '🌐 ' . $dm; }, array_slice($pickedDomains, 0, 3));
            return [
                'ok' => true,
                'text' => "[web_{$slug}.txt]\n" . $text,
                'sources' => $labels,
                'stored' => true,
                'file' => basename($file),
            ];
        }
        return ['ok' => false, 'error' => $lastErr];
    }

if (!function_exists('aiFetchWeather30DaySummary')) {
    /**
     * Ambil ringkasan cuaca 30 hari terakhir langsung dari Open-Meteo (cache file 6 jam).
     * Dipakai oleh Web AI & Bot Telegram agar rekomendasi hama/penyakit selalu berbasis riwayat hujan nyata.
     */
    function aiFetchWeather30DaySummary($lat, $lon, $label = 'Indramayu', $cacheDir = '') {
        $lat = (float)$lat;
        $lon = (float)$lon;
        if (!$lat || !$lon) return null;
        if ($cacheDir === '') $cacheDir = __DIR__ . '/knowledge';
        if (!is_dir($cacheDir)) @mkdir($cacheDir, 0755, true);
        $cacheFile = $cacheDir . '/.weather_30d_' . substr(md5(sprintf('%.3f,%.3f', $lat, $lon)), 0, 8) . '.json';
        if (is_file($cacheFile) && (time() - (int)@filemtime($cacheFile)) < 21600) {
            $cached = json_decode((string)@file_get_contents($cacheFile), true);
            if (is_array($cached) && !empty($cached['hariTercatat'])) return $cached;
        }
        if (!function_exists('curl_init')) return null;
        $url = 'https://api.open-meteo.com/v1/forecast?latitude=' . rawurlencode((string)$lat)
            . '&longitude=' . rawurlencode((string)$lon)
            . '&daily=precipitation_sum,wind_speed_10m_max&timezone=Asia%2FJakarta&past_days=30&forecast_days=1';
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_FOLLOWLOCATION => true]);
        $raw = curl_exec($ch);
        curl_close($ch);
        $d = json_decode((string)$raw, true);
        $rains = $d['daily']['precipitation_sum'] ?? [];
        $winds = $d['daily']['wind_speed_10m_max'] ?? [];
        if (!is_array($rains) || count($rains) === 0) return null;
        $rainyDays = 0; $heavyDays = 0; $totalMm = 0.0; $maxWind = 0.0;
        foreach ($rains as $i => $r) {
            $rv = (float)$r;
            if ($rv >= 1.0) $rainyDays++;
            if ($rv >= 10.0) $heavyDays++;
            $totalMm += $rv;
            $wv = (float)($winds[$i] ?? 0);
            if ($wv > $maxWind) $maxWind = $wv;
        }
        $summary = [
            'lokasi' => (string)$label,
            'hariTercatat' => count($rains),
            'hariHujan' => $rainyDays,
            'hariHujanLebat' => $heavyDays,
            'totalCurahHujanMm' => round($totalMm, 1),
            'anginMaksKmJ' => round($maxWind, 1),
            'updatedAt' => date('c'),
        ];
        @file_put_contents($cacheFile, json_encode($summary, JSON_UNESCAPED_UNICODE));
        return $summary;
    }
}

    function aiQaCacheGet($pdo, $cacheKey, $ttlSeconds = 86400) {
        if (!$pdo) return null;
        try {
            $row = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'ai_qa_cache' LIMIT 1")->fetch();
            if (!$row) return null;
            $map = json_decode((string)$row['setting_value'], true);
            if (!is_array($map) || !isset($map[$cacheKey])) return null;
            $entry = $map[$cacheKey];
            if ((time() - (int)($entry['ts'] ?? 0)) > $ttlSeconds) return null;
            return $entry;
        } catch (Exception $e) {
            return null;
        }
    }

    function aiQaCacheSet($pdo, $cacheKey, $answer, $model, $sources = []) {
        if (!$pdo) return;
        try {
            $map = [];
            $row = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'ai_qa_cache' LIMIT 1")->fetch();
            if ($row) {
                $decoded = json_decode((string)$row['setting_value'], true);
                if (is_array($decoded)) $map = $decoded;
            }
            $map[$cacheKey] = [
                'answer' => $answer,
                'model' => $model,
                'sources' => is_array($sources) ? $sources : [],
                'ts' => time(),
            ];
            // Simpan maks 60 entri terbaru agar DB tetap ramping & cache hit tinggi
            uasort($map, function ($a, $b) {
                return ((int)($b['ts'] ?? 0)) <=> ((int)($a['ts'] ?? 0));
            });
            $map = array_slice($map, 0, 60, true);
            $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('ai_qa_cache', :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
            $st->execute([
                ':v' => json_encode($map, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':t' => (int)round(microtime(true) * 1000),
            ]);
        } catch (Exception $e) {
            // abaikan
        }
    }

    /**
     * Multi-turn Chat History (super hemat token: simpan maks 6 giliran, auto-expired 2 jam).
     * Channel: 'web' atau 'tg' -> disimpan di app_settings agar sinkron & persist.
     */
    function aiHistoryKey($channel) {
        return $channel === 'tg' ? 'ai_chat_hist_tg' : 'ai_chat_hist_web';
    }

    function aiLoadHistory($pdo, $channel = 'web', $maxTurns = 4, $ttlSec = 7200) {
        if (!$pdo) return ['turns' => [], 'lastInteractionId' => '', 'lastModel' => ''];
        try {
            $key = aiHistoryKey($channel);
            $st = $pdo->prepare("SELECT setting_value FROM app_settings WHERE setting_key = :k LIMIT 1");
            $st->execute([':k' => $key]);
            $row = $st->fetch();
            if (!$row) return ['turns' => [], 'lastInteractionId' => '', 'lastModel' => ''];
            $d = json_decode((string)$row['setting_value'], true);
            if (!is_array($d)) return ['turns' => [], 'lastInteractionId' => '', 'lastModel' => ''];
            if ((time() - (int)($d['ts'] ?? 0)) > $ttlSec) {
                return ['turns' => [], 'lastInteractionId' => '', 'lastModel' => ''];
            }
            $turns = is_array($d['turns'] ?? null) ? array_slice($d['turns'], -$maxTurns) : [];
            return [
                'turns' => $turns,
                'lastInteractionId' => (string)($d['lastInteractionId'] ?? ''),
                'lastModel' => (string)($d['lastModel'] ?? ''),
            ];
        } catch (Exception $e) {
            return ['turns' => [], 'lastInteractionId' => '', 'lastModel' => ''];
        }
    }

    function aiAppendHistory($pdo, $channel, $q, $a, $interactionId = '', $model = '', $maxTurns = 6) {
        if (!$pdo) return;
        try {
            $cur = aiLoadHistory($pdo, $channel, $maxTurns, 7200);
            $turns = $cur['turns'];
            $turns[] = [
                'q' => mb_substr(trim((string)preg_replace('/\s+/', ' ', (string)$q)), 0, 220, 'UTF-8'),
                'a' => mb_substr(trim((string)preg_replace('/\s+/', ' ', (string)$a)), 0, 460, 'UTF-8'),
            ];
            $turns = array_slice($turns, -$maxTurns);
            $payload = json_encode([
                'ts' => time(),
                'turns' => $turns,
                'lastInteractionId' => (string)$interactionId,
                'lastModel' => (string)$model,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $st = $pdo->prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES (:k, :v, :t) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)");
            $st->execute([
                ':k' => aiHistoryKey($channel),
                ':v' => $payload,
                ':t' => (int)round(microtime(true) * 1000),
            ]);
        } catch (Exception $e) {
            // abaikan
        }
    }

    function aiClearHistory($pdo, $channel = 'web') {
        if (!$pdo) return false;
        try {
            $st = $pdo->prepare("DELETE FROM app_settings WHERE setting_key = :k");
            $st->execute([':k' => aiHistoryKey($channel)]);
            return true;
        } catch (Exception $e) {
            return false;
        }
    }

    function aiFormatHistory($turns) {
        if (!is_array($turns) || empty($turns)) return '';
        $lines = [];
        foreach ($turns as $t) {
            if (!is_array($t)) continue;
            $q = trim((string)($t['q'] ?? ''));
            $a = trim((string)($t['a'] ?? ''));
            if ($q !== '') $lines[] = 'User: ' . $q;
            if ($a !== '') $lines[] = 'AI: ' . $a;
        }
        return implode("\n", $lines);
    }
}
