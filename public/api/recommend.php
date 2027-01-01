<?php
/**
 * Rekomendasi lagu otomatis untuk Radio Deskboard.
 * GET ?id=VIDEO_ID&title=JUDUL&exclude=id1,id2,...
 *
 * Sumber (berurutan, tanpa API key berbayar):
 *  1. Piped (relatedStreams)         - paralel ke beberapa instance
 *  2. Invidious (recommendedVideos)  - paralel ke beberapa instance
 *  3. YouTube Data API v3            - hanya jika 'youtube_api_key' diisi di config.php
 *  4. Scrape hasil pencarian YouTube - berdasarkan judul lagu
 *
 * Opsional di config.php: 'youtube_api_key', 'piped_instances' (array), 'invidious_instances' (array)
 */
date_default_timezone_set('Asia/Jakarta');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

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

$id = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($_GET['id'] ?? ''));
if (strlen($id) !== 11) {
    out(['ok' => false, 'error' => 'Parameter id video tidak valid.'], 400);
}
$title = trim((string)($_GET['title'] ?? ''));

$exclude = [$id => true];
foreach (explode(',', (string)($_GET['exclude'] ?? '')) as $ex) {
    $ex = preg_replace('/[^A-Za-z0-9_-]/', '', $ex);
    if (strlen($ex) === 11) $exclude[$ex] = true;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function normText($s) {
    $s = mb_strtolower((string)$s, 'UTF-8');
    return preg_replace('/[^a-z0-9]+/u', '', $s);
}

function cleanTitle($t) {
    $t = preg_replace('/[\(\[\{].*?[\)\]\}]/u', ' ', (string)$t);
    $t = preg_replace('/\b(official|video|music|lyrics?|lirik|audio|mv|hd|hq|4k|full|version|remastered|live)\b/i', ' ', $t);
    $t = preg_replace('/\s*-\s*topic\b/i', ' ', $t);
    $t = preg_replace('/\s+/', ' ', trim($t));
    return mb_substr($t, 0, 90, 'UTF-8');
}

function httpGet($url, $headers = [], $timeout = 10) {
    $hdr = array_merge(['User-Agent: ' . UA], $headers);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_HTTPHEADER => $hdr,
            CURLOPT_ENCODING => '',
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ['code' => $code, 'body' => (string)$body];
    }
    $ctx = stream_context_create(['http' => ['method' => 'GET', 'header' => implode("\r\n", $hdr) . "\r\n", 'timeout' => $timeout, 'ignore_errors' => true]]);
    $body = @file_get_contents($url, false, $ctx);
    return ['code' => $body === false ? 0 : 200, 'body' => (string)$body];
}

function httpMulti($urls, $timeout = 8) {
    $res = [];
    if (!function_exists('curl_multi_init')) {
        foreach (array_slice($urls, 0, 3, true) as $k => $u) {
            $res[$k] = httpGet($u, ['Accept: application/json'], 5);
        }
        return $res;
    }
    $mh = curl_multi_init();
    $handles = [];
    foreach ($urls as $k => $u) {
        $ch = curl_init($u);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'User-Agent: ' . UA],
            CURLOPT_ENCODING => '',
        ]);
        curl_multi_add_handle($mh, $ch);
        $handles[$k] = $ch;
    }
    $running = 0;
    do {
        $st = curl_multi_exec($mh, $running);
        if ($running) curl_multi_select($mh, 1.0);
    } while ($running && $st === CURLM_OK);
    foreach ($handles as $k => $ch) {
        $res[$k] = ['code' => (int)curl_getinfo($ch, CURLINFO_HTTP_CODE), 'body' => (string)curl_multi_getcontent($ch)];
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
    }
    curl_multi_close($mh);
    return $res;
}

function durOk($sec) {
    if ($sec === null || $sec <= 0) return true;
    return $sec >= 30 && $sec <= 900;
}

function parseClock($s) {
    $parts = array_map('intval', explode(':', (string)$s));
    $sec = 0;
    foreach ($parts as $p) $sec = $sec * 60 + $p;
    return $sec;
}

$tried = [];
$candidates = [];
$source = '';

// ---- Cache 6 jam per video ----
$cacheFile = sys_get_temp_dir() . '/deskboard_reco_' . $id . '.json';
if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 6 * 3600) {
    $cached = json_decode((string)file_get_contents($cacheFile), true);
    if (is_array($cached) && !empty($cached['items'])) {
        $candidates = $cached['items'];
        $source = ($cached['source'] ?? 'cache') . ' (cache)';
    }
}

if (!$candidates) {
    $pipedList = (isset($cfg['piped_instances']) && is_array($cfg['piped_instances'])) ? $cfg['piped_instances'] : [
        'https://api.piped.private.coffee',
        'https://pipedapi.kavin.rocks',
        'https://pipedapi.adminforge.de',
        'https://pipedapi.leptons.xyz',
        'https://pipedapi.reallyaweso.me',
    ];
    $invList = (isset($cfg['invidious_instances']) && is_array($cfg['invidious_instances'])) ? $cfg['invidious_instances'] : [
        'https://yewtu.be',
        'https://inv.nadeko.net',
        'https://invidious.nerdvpn.de',
    ];

    $urls = [];
    foreach ($pipedList as $i => $inst) $urls['p' . $i] = rtrim($inst, '/') . '/streams/' . $id;
    foreach ($invList as $i => $inst) $urls['i' . $i] = rtrim($inst, '/') . '/api/v1/videos/' . $id . '?fields=recommendedVideos';
    $responses = httpMulti($urls, 8);

    // 1. Piped
    foreach ($pipedList as $i => $inst) {
        $r = $responses['p' . $i] ?? null;
        $d = $r ? json_decode($r['body'], true) : null;
        if (is_array($d) && !empty($d['relatedStreams'])) {
            foreach ($d['relatedStreams'] as $s) {
                if (($s['type'] ?? 'stream') !== 'stream') continue;
                if (!preg_match('/v=([A-Za-z0-9_-]{11})/', (string)($s['url'] ?? ''), $m)) continue;
                if (!durOk(isset($s['duration']) ? (int)$s['duration'] : null)) continue;
                $candidates[] = ['id' => $m[1], 'title' => (string)($s['title'] ?? '')];
            }
            if (count($candidates) >= 4) {
                $source = 'piped';
                break;
            }
            $candidates = [];
        }
    }
    if ($candidates === []) $tried[] = 'piped';

    // 2. Invidious
    if (!$candidates) {
        foreach ($invList as $i => $inst) {
            $r = $responses['i' . $i] ?? null;
            $d = $r ? json_decode($r['body'], true) : null;
            if (is_array($d) && !empty($d['recommendedVideos'])) {
                foreach ($d['recommendedVideos'] as $s) {
                    $vid = (string)($s['videoId'] ?? '');
                    if (strlen($vid) !== 11) continue;
                    if (!durOk(isset($s['lengthSeconds']) ? (int)$s['lengthSeconds'] : null)) continue;
                    $candidates[] = ['id' => $vid, 'title' => (string)($s['title'] ?? '')];
                }
                if (count($candidates) >= 4) {
                    $source = 'invidious';
                    break;
                }
                $candidates = [];
            }
        }
        if ($candidates === []) $tried[] = 'invidious';
    }

    // Ambil judul & nama artis/channel resmi dari YouTube oEmbed jika title kosong atau butuh nama artis
    $author = '';
    if (!$candidates) {
        $oe = httpGet('https://www.youtube.com/oembed?url=' . rawurlencode('https://www.youtube.com/watch?v=' . $id) . '&format=json', ['Accept: application/json'], 8);
        $oeData = json_decode($oe['body'], true);
        if (is_array($oeData)) {
            if ($title === '' && !empty($oeData['title'])) {
                $title = (string)$oeData['title'];
            }
            if (!empty($oeData['author_name'])) {
                $author = preg_replace('/\s*-\s*topic\b/i', '', (string)$oeData['author_name']);
                $author = trim($author);
            }
        }
    }

    $query = cleanTitle($title);

    // 3. YouTube Data API v3 (opsional)
    $ytKey = trim((string)($cfg['youtube_api_key'] ?? ''));
    if (!$candidates && $ytKey !== '' && ($query !== '' || $author !== '')) {
        $sq = $author !== '' ? ($author . ' ' . $query) : $query;
        $u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=20&q=' . rawurlencode($sq) . '&key=' . rawurlencode($ytKey);
        $r = httpGet($u, ['Accept: application/json'], 10);
        $d = json_decode($r['body'], true);
        if (is_array($d) && !empty($d['items'])) {
            foreach ($d['items'] as $it) {
                $vid = (string)($it['id']['videoId'] ?? '');
                if (strlen($vid) === 11) $candidates[] = ['id' => $vid, 'title' => (string)($it['snippet']['title'] ?? '')];
            }
            if ($candidates) $source = 'youtube-api';
        } else {
            $tried[] = 'youtube-api:' . ($d['error']['message'] ?? $r['code']);
        }
    }

    // 4. Scrape hasil pencarian YouTube (pakai nama artis dari oEmbed / judul lagu)
    if (!$candidates && ($query !== '' || $author !== '')) {
        $artist = $author;
        if ($artist === '' && preg_match('/^(.{2,40}?)\s+[-\x{2013}\x{2014}|:]\s+/u', $query, $am)) {
            $artist = trim($am[1]);
        }
        $queries = [];
        if ($artist !== '') {
            $queries[] = $artist;
            $queries[] = $artist . ' music';
        }
        if ($query !== '') {
            $queries[] = $query;
        }

        $seedNorm = normText($query);
        $lastCode = 0;
        foreach ($queries as $q) {
            $u = 'https://www.youtube.com/results?search_query=' . rawurlencode($q);
            $r = httpGet($u, ['Accept-Language: id-ID,id;q=0.9,en;q=0.8', 'Cookie: SOCS=CAI; CONSENT=YES+1'], 12);
            $lastCode = $r['code'];
            if (!preg_match('/var ytInitialData = (\{.+?\});<\/script>/s', $r['body'], $m)) continue;
            $data = json_decode($m[1], true);
            $found = [];
            $walk = function ($node) use (&$walk, &$found) {
                if (!is_array($node)) return;
                if (isset($node['videoRenderer']) && is_array($node['videoRenderer'])) {
                    $v = $node['videoRenderer'];
                    $vid = (string)($v['videoId'] ?? '');
                    if (strlen($vid) === 11) {
                        $t = (string)($v['title']['runs'][0]['text'] ?? '');
                        $len = isset($v['lengthText']['simpleText']) ? parseClock($v['lengthText']['simpleText']) : null;
                        $found[] = ['id' => $vid, 'title' => $t, 'dur' => $len];
                    }
                }
                foreach ($node as $child) {
                    if (is_array($child)) $walk($child);
                }
            };
            $walk($data);
            foreach ($found as $f) {
                if (!durOk($f['dur'])) continue;
                $tn = normText($f['title']);
                // hanya lewati jika judulnya hampir identik dengan lagu yang sedang diputar
                if ($seedNorm !== '' && strlen($seedNorm) >= 8 && $tn === $seedNorm) continue;
                $candidates[] = ['id' => $f['id'], 'title' => $f['title']];
            }
            if (count($candidates) >= 10) break;
        }
        if ($candidates) {
            $source = 'youtube-search';
        } else {
            $tried[] = 'youtube-search:HTTP ' . $lastCode;
        }
    }

    if ($candidates) {
        @file_put_contents($cacheFile, json_encode(['source' => $source, 'items' => $candidates], JSON_UNESCAPED_UNICODE));
    }
}

// Saring: buang yang sudah diputar & duplikat
$items = [];
$seen = [];
foreach ($candidates as $c) {
    if (isset($exclude[$c['id']]) || isset($seen[$c['id']])) continue;
    $seen[$c['id']] = true;
    $items[] = $c;
    if (count($items) >= 15) break;
}

if (!$items) {
    out(['ok' => false, 'error' => 'Tidak ada rekomendasi baru (' . implode(', ', $tried) . ')', 'tried' => $tried]);
}

out(['ok' => true, 'source' => $source, 'items' => $items]);
