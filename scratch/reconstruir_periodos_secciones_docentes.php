<?php
/**
 * Reconstruye periodos_academicos, secciones, estudiante_seccion y docente_seccion en uptpc
 * usando ÚNICAMENTE los datos reales de pnfdiurno (eliminando registros de prueba).
 * Re-mapea notas_definitivas.id_periodo para mantener 100% integridad referencial.
 */
ini_set('memory_limit', '2048M');
set_time_limit(0);

$db = mysqli_connect('127.0.0.1', 'root', '123456', 'uptpc');
if (!$db) die("Error MySQL: " . mysqli_connect_error() . "\n");
mysqli_set_charset($db, 'utf8mb4');

mysqli_query($db, "SET FOREIGN_KEY_CHECKS = 0;");
mysqli_query($db, "SET UNIQUE_CHECKS = 0;");

echo "=== RECONSTRUYENDO PERIODOS, SECCIONES, ESTUDIANTE_SECCION Y DOCENTE_SECCION ===\n";

// 1. Mapear id_periodo antiguo -> nombre/lapso antes de limpiar
$oldPerMap = [];
$resOldP = mysqli_query($db, "SELECT id_periodo, COALESCE(NULLIF(codigo_lapso,''), nombre_periodo) AS lap FROM periodos_academicos");
while ($r = mysqli_fetch_assoc($resOldP)) {
    $oldPerMap[(int)$r['id_periodo']] = trim($r['lap']);
}

// 2. Obtener SOLO los lapsos reales de pnfdiurno en orden cronológico
$resLapsos = mysqli_query($db, "
    SELECT DISTINCT lapso FROM (
        SELECT TRIM(lapso) AS lapso FROM pnf_lapso WHERE lapso IS NOT NULL AND TRIM(lapso) != ''
        UNION
        SELECT TRIM(lapso) AS lapso FROM pnfdiurno.notas WHERE lapso IS NOT NULL AND TRIM(lapso) != ''
    ) t
    WHERE lapso REGEXP '^[0-9]{4}-[0-9]+$'
    ORDER BY lapso ASC
");
$lapsosReales = [];
while ($r = mysqli_fetch_assoc($resLapsos)) {
    $lapsosReales[] = $r['lapso'];
}

// Reconstruir periodos_academicos con IDs continuos 1..N
mysqli_query($db, "TRUNCATE TABLE periodos_academicos");
$newPerMap = [];
$ultimoActivo = in_array('2026-2', $lapsosReales, true) ? '2026-2' : end($lapsosReales);

$valsP = [];
foreach ($lapsosReales as $lap) {
    $parts = explode('-', $lap);
    $anio = (int)$parts[0];
    $sub = (int)($parts[1] ?? 1);
    $mIni = ($sub === 1) ? '01-15' : (($sub === 2) ? '06-01' : '09-15');
    $mFin = ($sub === 1) ? '05-30' : (($sub === 2) ? '08-30' : '12-15');
    $fIni = "$anio-$mIni";
    $fFin = "$anio-$mFin";
    $activo = ($lap === $ultimoActivo) ? 1 : 0;
    $lapEsc = mysqli_real_escape_string($db, $lap);
    $valsP[] = "('$lapEsc', '$lapEsc', '$fIni', '$fFin', $activo)";
}
mysqli_query($db, "INSERT INTO periodos_academicos (nombre_periodo, codigo_lapso, fecha_inicio, fecha_fin, activo) VALUES " . implode(",", $valsP));

$resNewP = mysqli_query($db, "SELECT id_periodo, codigo_lapso FROM periodos_academicos ORDER BY id_periodo ASC");
$maxIdPeriodo = 0;
while ($r = mysqli_fetch_assoc($resNewP)) {
    $idP = (int)$r['id_periodo'];
    $newPerMap[trim($r['codigo_lapso'])] = $idP;
    if ($idP > $maxIdPeriodo) $maxIdPeriodo = $idP;
}
$nextAuto = $maxIdPeriodo + 1;
mysqli_query($db, "ALTER TABLE periodos_academicos AUTO_INCREMENT = $nextAuto");
echo "[OK] periodos_academicos reconstruida: " . count($newPerMap) . " periodos reales (IDs 1..$maxIdPeriodo, siguiente AUTO_INCREMENT=$nextAuto, activo=$ultimoActivo).\n";

// 3. Re-mapear notas_definitivas.id_periodo al nuevo id_periodo
$caseWhen = [];
foreach ($oldPerMap as $oldId => $lapStr) {
    if (isset($newPerMap[$lapStr])) {
        $newId = $newPerMap[$lapStr];
        $caseWhen[] = "WHEN $oldId THEN $newId";
    }
}
if (!empty($caseWhen)) {
    $sqlRemap = "UPDATE notas_definitivas SET id_periodo = CASE id_periodo " . implode(" ", $caseWhen) . " ELSE id_periodo END";
    mysqli_query($db, $sqlRemap);
    echo "[OK] notas_definitivas.id_periodo re-mapeado (" . mysqli_affected_rows($db) . " filas actualizadas).\n";
}

// 4. Diccionarios de apoyo para secciones, estudiantes y docentes
$carreraLetraMap = [
    'I' => 1, 'G' => 2, 'D' => 5, 'M' => 14, 'A' => 15,
    'T' => 16, 'E' => 17, 'C' => 18, 'R' => 19
];
$carreraPensumMap = [
    'IXC' => 1, 'GXC' => 2, 'GXX' => 2, 'DXC' => 5, 'MXC' => 14,
    'AXC' => 15, 'TXC' => 16, 'EXC' => 17, 'EXB' => 17, 'CXC' => 18, 'RXC' => 19
];

$mapEstudiantes = [];
$resU = mysqli_query($db, "SELECT id, idusuario, username FROM users WHERE estudiante = 1");
while ($ur = mysqli_fetch_assoc($resU)) {
    $uid = (int)$ur['id'];
    $raw = trim($ur['idusuario']);
    $digits = preg_replace('/[^0-9]/', '', $raw);
    if ($raw !== '') $mapEstudiantes[$raw] = $uid;
    if ($digits !== '') {
        $mapEstudiantes[$digits] = $uid;
        $mapEstudiantes['V' . $digits] = $uid;
        $mapEstudiantes['E' . $digits] = $uid;
        $mapEstudiantes['V-' . $digits] = $uid;
        $mapEstudiantes['E-' . $digits] = $uid;
    }
}

$mapDocentes = [];
$resD = mysqli_query($db, "SELECT id, idusuario, username FROM users WHERE docente = 1");
while ($dr = mysqli_fetch_assoc($resD)) {
    $did = (int)$dr['id'];
    $raw = trim($dr['idusuario']);
    $digits = preg_replace('/[^0-9]/', '', $raw);
    if ($raw !== '') $mapDocentes[$raw] = $did;
    if ($digits !== '') $mapDocentes[(int)$digits] = $did;
}
$resDO = mysqli_query($db, "SELECT cod_doc, cedula FROM pnfdiurno.docente");
while ($dor = mysqli_fetch_assoc($resDO)) {
    $cDoc = (int)$dor['cod_doc'];
    $raw = trim($dor['cedula'] ?? '');
    $digits = preg_replace('/[^0-9]/', '', $raw);
    if (isset($mapDocentes[$raw])) $mapDocentes[$cDoc] = $mapDocentes[$raw];
    elseif ($digits !== '' && isset($mapDocentes[(int)$digits])) $mapDocentes[$cDoc] = $mapDocentes[(int)$digits];
}

$mapMaterias = [];
$matTrayecto = [];
$resM = mysqli_query($db, "SELECT id_materia, cod_materia, pensum_origen, trayecto FROM materias");
while ($mr = mysqli_fetch_assoc($resM)) {
    $idM = (int)$mr['id_materia'];
    $cM = trim($mr['cod_materia']);
    $pM = trim($mr['pensum_origen'] ?? '');
    $idC = $carreraPensumMap[$pM] ?? 0;
    $mapMaterias[$cM][$idC] = $idM;
    if (!isset($mapMaterias[$cM][0])) $mapMaterias[$cM][0] = $idM;
    $matTrayecto[$idM] = max(0, min(4, (int)$mr['trayecto']));
}

// 5. Vaciar secciones de prueba y crear las secciones REALES de pnfdiurno
mysqli_query($db, "TRUNCATE TABLE estudiante_seccion");
mysqli_query($db, "TRUNCATE TABLE docente_seccion");
mysqli_query($db, "TRUNCATE TABLE secciones");

$resSecReal = mysqli_query($db, "
    SELECT
        TRIM(n.lapso) AS lapso,
        TRIM(n.carrera) AS carrera,
        TRIM(n.seccion) AS seccion,
        COUNT(DISTINCT n.codigo) AS num_est,
        MIN(COALESCE(l.trayecto, 0)) AS min_tray
    FROM pnfdiurno.notas n
    LEFT JOIN pnfdiurno.lismat l ON n.cod_mat = l.cod_mat
    WHERE n.lapso IS NOT NULL AND TRIM(n.lapso) != ''
      AND n.carrera IS NOT NULL AND TRIM(n.carrera) != ''
      AND n.seccion IS NOT NULL AND TRIM(n.seccion) != ''
    GROUP BY TRIM(n.lapso), TRIM(n.carrera), TRIM(n.seccion)
    ORDER BY TRIM(n.lapso) ASC, TRIM(n.carrera) ASC, TRIM(n.seccion) ASC
");

$secMap = []; // "lapso|carrera|seccion" => id_seccion
$secVals = [];
$secKeys = [];
while ($sr = mysqli_fetch_assoc($resSecReal)) {
    $lap = $sr['lapso'];
    $carL = $sr['carrera'];
    $codSec = $sr['seccion'];
    $idPer = $newPerMap[$lap] ?? 0;
    $idCar = $carreraLetraMap[$carL] ?? 0;
    if ($idPer <= 0 || $idCar <= 0) continue;

    // trayectos.id_trayecto: 1=Inicial(0), 2=T1, 3=T2, 4=T3, 5=T4
    $idTray = max(1, min(5, ((int)$sr['min_tray']) + 1));
    $capMax = max(35, (int)$sr['num_est'] + 5);
    $estatus = ($lap >= '2026-1') ? 'activa' : 'inactiva';
    $codEsc = mysqli_real_escape_string($db, $codSec);

    $secKeys[] = "$lap|$carL|$codSec";
    $secVals[] = "('$codEsc', $idCar, $idTray, $idPer, $capMax, 10, '$estatus', 'Aprobada', 2)";
}

foreach (array_chunk($secVals, 500) as $chk) {
    mysqli_query($db, "
        INSERT INTO secciones (codigo_seccion, id_carrera, id_trayecto, id_periodo, capacidad_maxima, capacidad_minima, estatus, status, created_by)
        VALUES " . implode(",", $chk)
    );
}

// Releer secMap exacto
$resSecIds = mysqli_query($db, "
    SELECT s.id_seccion, p.codigo_lapso, c.letra_carrera, s.codigo_seccion
    FROM secciones s
    INNER JOIN periodos_academicos p ON s.id_periodo = p.id_periodo
    INNER JOIN carreras c ON s.id_carrera = c.id_carrera
");
while ($r = mysqli_fetch_assoc($resSecIds)) {
    $secMap[trim($r['codigo_lapso']) . '|' . trim($r['letra_carrera']) . '|' . trim($r['codigo_seccion'])] = (int)$r['id_seccion'];
}
echo "[OK] secciones pobladas con nomenclatura real de pnfdiurno: " . count($secMap) . " secciones.\n";

// 6. Poblar estudiante_seccion con los estudiantes reales de cada sección
$resES = mysqli_query($db, "
    SELECT DISTINCT TRIM(lapso) AS lapso, TRIM(carrera) AS carrera, TRIM(seccion) AS seccion, TRIM(codigo) AS codigo
    FROM pnfdiurno.notas
    WHERE seccion != '' AND carrera != '' AND lapso != '' AND codigo != ''
");
$esVals = [];
$esTotal = 0;
while ($r = mysqli_fetch_assoc($resES)) {
    $idSec = $secMap[$r['lapso'] . '|' . $r['carrera'] . '|' . $r['seccion']] ?? 0;
    if ($idSec <= 0) continue;
    $codAlu = $r['codigo'];
    $digits = preg_replace('/[^0-9]/', '', $codAlu);
    $idUsr = $mapEstudiantes[$codAlu] ?? ($mapEstudiantes[$digits] ?? 0);
    if ($idUsr <= 0) continue;

    $estatusEs = ($r['lapso'] >= '2026-1') ? 'activo' : 'aprobado';
    $anio = (int)substr($r['lapso'], 0, 4);
    $fIns = ($anio >= 1970 && $anio <= 2030) ? "$anio-01-15" : '2025-01-15';
    $esVals[] = "($idUsr, $idSec, '$fIns', '$estatusEs')";
    if (count($esVals) >= 3000) {
        mysqli_query($db, "INSERT IGNORE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus) VALUES " . implode(",", $esVals));
        $esTotal += count($esVals);
        $esVals = [];
    }
}
if (!empty($esVals)) {
    mysqli_query($db, "INSERT IGNORE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus) VALUES " . implode(",", $esVals));
    $esTotal += count($esVals);
}
echo "[OK] estudiante_seccion poblada: $esTotal asignaciones estudiante-sección.\n";

// 7. Poblar docente_seccion con los docentes reales asignados a cada sección y materia
$resDS = mysqli_query($db, "
    SELECT DISTINCT TRIM(lapso) AS lapso, TRIM(carrera) AS carrera, TRIM(seccion) AS seccion, TRIM(cod_mat) AS cod_mat, cod_doc
    FROM pnfdiurno.notas
    WHERE cod_doc > 0 AND seccion != '' AND carrera != '' AND lapso != '' AND cod_mat != ''
");
$dsVals = [];
$dsSeen = [];
$dsTotal = 0;
while ($r = mysqli_fetch_assoc($resDS)) {
    $idSec = $secMap[$r['lapso'] . '|' . $r['carrera'] . '|' . $r['seccion']] ?? 0;
    if ($idSec <= 0) continue;
    $idDoc = $mapDocentes[(int)$r['cod_doc']] ?? 0;
    if ($idDoc <= 0) continue;
    $idCar = $carreraLetraMap[$r['carrera']] ?? 0;
    $idMat = $mapMaterias[$r['cod_mat']][$idCar] ?? ($mapMaterias[$r['cod_mat']][0] ?? 0);
    if ($idMat <= 0) continue;

    $k = "$idDoc|$idSec|$idMat";
    if (isset($dsSeen[$k])) continue;
    $dsSeen[$k] = true;

    $estDs = ($r['lapso'] >= '2026-1') ? 1 : 0;
    $dsVals[] = "($idDoc, $idSec, $idMat, $estDs)";
    if (count($dsVals) >= 2000) {
        mysqli_query($db, "INSERT IGNORE INTO docente_seccion (id_usuario, id_seccion, id_materia, estatus) VALUES " . implode(",", $dsVals));
        $dsTotal += count($dsVals);
        $dsVals = [];
    }
}
if (!empty($dsVals)) {
    mysqli_query($db, "INSERT IGNORE INTO docente_seccion (id_usuario, id_seccion, id_materia, estatus) VALUES " . implode(",", $dsVals));
    $dsTotal += count($dsVals);
}
echo "[OK] docente_seccion poblada: $dsTotal asignaciones docente-sección-materia.\n";

mysqli_query($db, "SET FOREIGN_KEY_CHECKS = 1;");
mysqli_query($db, "SET UNIQUE_CHECKS = 1;");

echo "\n=== VERIFICACIÓN FINAL ===\n";
foreach ([
    'periodos_academicos' => "SELECT COUNT(*) FROM periodos_academicos",
    'secciones (total)' => "SELECT COUNT(*) FROM secciones",
    'secciones (activas >= 2026-1)' => "SELECT COUNT(*) FROM secciones WHERE estatus = 'activa'",
    'estudiante_seccion' => "SELECT COUNT(*) FROM estudiante_seccion",
    'docente_seccion (total)' => "SELECT COUNT(*) FROM docente_seccion",
    'docente_seccion (activas >= 2026-1)' => "SELECT COUNT(*) FROM docente_seccion WHERE estatus = 1",
] as $lbl => $sql) {
    $v = mysqli_fetch_row(mysqli_query($db, $sql))[0];
    echo "  - $lbl: $v\n";
}
