<?php
/**
 * Asigna a cada usuario de migracion_historica su contraseña temporal = solo los números de su cédula
 * (sin V- ni E-, sin ceros iniciales sobrantes), preservando intactos los usuarios creados en el sistema (id 1..5).
 */
require_once __DIR__ . '/../funciones/conexion.php';

$workerId = isset($argv[1]) ? (int)$argv[1] : -1;
$numWorkers = isset($argv[2]) ? (int)$argv[2] : 1;

if ($workerId === -1) {
    $workers = 4;
    $procs = [];
    $t0 = microtime(true);
    for ($w = 0; $w < $workers; $w++) {
        $cmd = "php " . escapeshellarg(__FILE__) . " {$w} {$workers}";
        $procs[] = popen($cmd, 'r');
    }
    $total = 0;
    foreach ($procs as $p) {
        $out = stream_get_contents($p);
        pclose($p);
        echo trim($out) . PHP_EOL;
        if (preg_match('/updated=(\d+)/', $out, $m)) {
            $total += (int)$m[1];
        }
    }
    echo "TOTAL updated={$total} in " . round(microtime(true) - $t0, 2) . "s" . PHP_EOL;
    exit(0);
}

$res = $db->query("
    SELECT id, idusuario, username
    FROM users
    WHERE origen_registro = 'migracion_historica'
      AND (id % {$numWorkers}) = {$workerId}
");

$stmt = $db->prepare("UPDATE users SET password = ? WHERE id = ?");
$db->begin_transaction();
$count = 0;
while ($row = $res->fetch_assoc()) {
    $id = (int)$row['id'];
    $raw = trim((string)($row['idusuario'] ?: $row['username']));
    $digits = preg_replace('/[^0-9]/', '', $raw);
    $clean = ltrim($digits, '0');
    if ($clean === '') $clean = $digits;
    if ($clean === '') continue;

    $hash = password_hash($clean, PASSWORD_BCRYPT, ['cost' => 6]);
    $stmt->bind_param("si", $hash, $id);
    $stmt->execute();
    $count++;
    if ($count % 500 === 0) {
        $db->commit();
        $db->begin_transaction();
    }
}
$db->commit();
$stmt->close();
echo "Worker {$workerId}: updated={$count}" . PHP_EOL;
