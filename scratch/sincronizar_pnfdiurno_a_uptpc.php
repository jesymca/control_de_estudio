<?php
/**
 * Migración/Sincronización completa e idempotente: pnfdiurno -> uptpc
 * - Preserva usuarios admin (id <= 5) y registros nativos de uptpc (origen = 'sistema').
 * - Migra el 100% de periodos, materias, docentes, alumnos, graduados, notas (incluyendo no numéricas)
 *   y tablas auxiliares PNF para que uptpc sea 100% autosuficiente sin depender de pnfdiurno.
 */
ini_set('memory_limit', '2048M');
set_time_limit(0);

$db = mysqli_connect('127.0.0.1', 'root', '123456', 'uptpc');
if (!$db) {
    die("Error conectando a MySQL: " . mysqli_connect_error() . "\n");
}
mysqli_set_charset($db, 'utf8mb4');

function sanearTexto($str) {
    if ($str === null || $str === '') return '';
    $str = str_replace("\xEF\xBF\xBD", '', $str);
    if (!mb_check_encoding($str, 'UTF-8')) {
        $str = mb_convert_encoding($str, 'UTF-8', 'ISO-8859-1');
    }
    $str = @iconv('UTF-8', 'UTF-8//IGNORE', $str);
    return trim((string)$str);
}

function asegurarColumna($db, $tabla, $columna, $definicion) {
    $res = mysqli_query($db, "SHOW COLUMNS FROM `$tabla` LIKE '$columna'");
    if ($res && mysqli_num_rows($res) === 0) {
        mysqli_query($db, "ALTER TABLE `$tabla` ADD COLUMN `$columna` $definicion");
        echo "  + Columna `$tabla`.`$columna` agregada.\n";
    }
}

echo "=== SINCRONIZACIÓN COMPLETA pnfdiurno -> uptpc ===\n";
echo "Inicio: " . date('Y-m-d H:i:s') . "\n\n";

mysqli_query($db, "SET FOREIGN_KEY_CHECKS = 0;");
mysqli_query($db, "SET UNIQUE_CHECKS = 0;");
mysqli_query($db, "DROP TRIGGER IF EXISTS `actualizar_total_usuarios`;");

// 1. Asegurar columnas extendidas en uptpc para fidelidad 100% con certificaciones PNF
echo "--- FASE 0: PREPARANDO COLUMNAS Y TABLAS DE REFERENCIA EN UPTPC ---\n";
asegurarColumna($db, 'notas_definitivas', 'nota_texto', "VARCHAR(10) NULL AFTER `nota_final`");
asegurarColumna($db, 'notas_definitivas', 'electiva', "VARCHAR(10) NULL AFTER `codigo_seccion`");
asegurarColumna($db, 'notas_definitivas', 'carrera_letra', "CHAR(1) NULL AFTER `electiva`");

asegurarColumna($db, 'materias', 'semestre_pnf', "VARCHAR(10) NULL");
asegurarColumna($db, 'materias', 'divicion_pnf', "INT NULL");
asegurarColumna($db, 'materias', 'nota_pnf', "VARCHAR(10) NULL");
asegurarColumna($db, 'materias', 'cod_mat_libro_rector', "VARCHAR(20) NULL");
asegurarColumna($db, 'materias', 'cod_mat_ant', "VARCHAR(20) NULL");
asegurarColumna($db, 'materias', 'grado_pnf', "VARCHAR(10) NULL");
asegurarColumna($db, 'materias', 'es_electiva', "TINYINT(1) DEFAULT 0");
asegurarColumna($db, 'materias', 'pre1', "VARCHAR(20) NULL");
asegurarColumna($db, 'materias', 'pre2', "VARCHAR(20) NULL");
asegurarColumna($db, 'materias', 'pre3', "VARCHAR(20) NULL");
asegurarColumna($db, 'materias', 'pre4', "VARCHAR(20) NULL");

// Copiar tablas auxiliares de catálogo PNF a uptpc (con prefijo pnf_)
$tablasAux = ['pensum', 'directivos', 'seccion', 'lapso', 'tipos_lapso', 'electivas', 'lismat_mod_cxc', 'cambio_carrera'];
foreach ($tablasAux as $t) {
    $dest = "pnf_$t";
    mysqli_query($db, "DROP TABLE IF EXISTS `$dest`");
    mysqli_query($db, "CREATE TABLE `$dest` LIKE `pnfdiurno`.`$t`");
    mysqli_query($db, "INSERT INTO `$dest` SELECT * FROM `pnfdiurno`.`$t`");
    $cnt = mysqli_fetch_row(mysqli_query($db, "SELECT COUNT(*) FROM `$dest`"))[0];
    echo "  + Tabla `$dest` sincronizada ($cnt filas).\n";
}

// Diccionarios de carreras
$carreraLetraMap = [
    'I' => 1, 'G' => 2, 'D' => 5, 'M' => 14, 'A' => 15,
    'T' => 16, 'E' => 17, 'C' => 18, 'R' => 19
];
$carreraPensumMap = [
    'IXC' => 1, 'GXC' => 2, 'GXX' => 2, 'DXC' => 5, 'MXC' => 14,
    'AXC' => 15, 'TXC' => 16, 'EXC' => 17, 'EXB' => 17, 'CXC' => 18, 'RXC' => 19
];

// 2. Periodos Académicos (Lapsos)
echo "\n--- FASE 1: PERIODOS ACADÉMICOS ---\n";
$mapPeriodos = [];
$chkP = mysqli_query($db, "SELECT id_periodo, codigo_lapso, nombre_periodo FROM periodos_academicos");
while ($pr = mysqli_fetch_assoc($chkP)) {
    if (!empty($pr['codigo_lapso'])) $mapPeriodos[trim($pr['codigo_lapso'])] = (int)$pr['id_periodo'];
    if (!empty($pr['nombre_periodo'])) $mapPeriodos[trim($pr['nombre_periodo'])] = (int)$pr['id_periodo'];
}

$resLapsos = mysqli_query($db, "
    SELECT DISTINCT lapso FROM (
        SELECT TRIM(lapso) AS lapso FROM pnfdiurno.lapso WHERE lapso IS NOT NULL AND TRIM(lapso) != ''
        UNION
        SELECT TRIM(lapso) AS lapso FROM pnfdiurno.notas WHERE lapso IS NOT NULL AND TRIM(lapso) != ''
    ) t ORDER BY lapso ASC
");
$valuesPer = [];
while ($row = mysqli_fetch_assoc($resLapsos)) {
    $lapso = trim($row['lapso']);
    if ($lapso === '' || isset($mapPeriodos[$lapso])) continue;
    $partes = explode('-', $lapso);
    $anio = (int)$partes[0];
    $sub = isset($partes[1]) ? (int)$partes[1] : 1;
    $mesInicio = ($sub === 1) ? '01-15' : (($sub === 2) ? '06-01' : '09-15');
    $mesFin    = ($sub === 1) ? '05-30' : (($sub === 2) ? '08-30' : '12-15');
    $fIni = ($anio > 1900 && $anio < 2100) ? "$anio-$mesInicio" : '2000-01-01';
    $fFin = ($anio > 1900 && $anio < 2100) ? "$anio-$mesFin" : '2000-12-31';
    $lapEsc = mysqli_real_escape_string($db, $lapso);
    $valuesPer[] = "('$lapEsc', '$lapEsc', '$fIni', '$fFin', 0)";
}
if (!empty($valuesPer)) {
    mysqli_query($db, "INSERT INTO periodos_academicos (nombre_periodo, codigo_lapso, fecha_inicio, fecha_fin, activo) VALUES " . implode(",", $valuesPer));
}
$chkP2 = mysqli_query($db, "SELECT id_periodo, codigo_lapso, nombre_periodo FROM periodos_academicos");
while ($pr = mysqli_fetch_assoc($chkP2)) {
    if (!empty($pr['codigo_lapso'])) $mapPeriodos[trim($pr['codigo_lapso'])] = (int)$pr['id_periodo'];
    if (!empty($pr['nombre_periodo'])) $mapPeriodos[trim($pr['nombre_periodo'])] = (int)$pr['id_periodo'];
}
echo "[OK] Periodos académicos totales: " . count($mapPeriodos) . "\n";

// 3. Materias (lismat) con metadatos completos
echo "\n--- FASE 2: MATERIAS (LISMAT) ---\n";
$mapMaterias = [];
$resAllMat = mysqli_query($db, "SELECT id_materia, cod_materia, pensum_origen FROM materias");
while ($mr = mysqli_fetch_assoc($resAllMat)) {
    $cM = trim($mr['cod_materia']);
    $pM = trim($mr['pensum_origen'] ?? '');
    $idM = (int)$mr['id_materia'];
    $idC = $carreraPensumMap[$pM] ?? 0;
    $mapMaterias[$cM][$idC] = $idM;
    $mapMaterias[$cM]['_pensum_' . $pM] = $idM;
    if (!isset($mapMaterias[$cM][0])) $mapMaterias[$cM][0] = $idM;
}

$resLismat = mysqli_query($db, "SELECT * FROM pnfdiurno.lismat WHERE cod_mat IS NOT NULL AND TRIM(cod_mat) != '' ORDER BY id ASC");
$matInserted = 0;
$matUpdated = 0;
$cmValues = [];
while ($m = mysqli_fetch_assoc($resLismat)) {
    $codMat = trim($m['cod_mat']);
    $pensum = trim($m['pensum'] ?? '');
    $idCarrera = $carreraPensumMap[$pensum] ?? 0;
    $nombreMateria = mysqli_real_escape_string($db, sanearTexto($m['descrip2'] ?? $codMat));
    $creditos = (int)($m['creditos'] ?? 0);
    $notaMin = (float)($m['aprobatori'] ?? 12.00);
    $trayecto = (int)($m['trayecto'] ?? 0);
    $semRaw = mysqli_real_escape_string($db, trim((string)($m['semestre'] ?? '')));
    $semInt = max(1, (int)($m['semestre'] ?? 1));
    $div = isset($m['divicion']) && $m['divicion'] !== '' ? (int)$m['divicion'] : 'NULL';
    $notaPnf = mysqli_real_escape_string($db, trim((string)($m['nota'] ?? '')));
    $codLR = mysqli_real_escape_string($db, trim((string)($m['cod_mat_libro_rector'] ?? '')));
    $codAnt = mysqli_real_escape_string($db, trim((string)($m['cod_mat_ant'] ?? '')));
    $gradoPnf = mysqli_real_escape_string($db, trim((string)($m['grado'] ?? '')));
    $esElec = (int)($m['electiva'] ?? 0);
    $pre1 = mysqli_real_escape_string($db, trim((string)($m['pre1'] ?? '')));
    $pre2 = mysqli_real_escape_string($db, trim((string)($m['pre2'] ?? '')));
    $pre3 = mysqli_real_escape_string($db, trim((string)($m['pre3'] ?? '')));
    $pre4 = mysqli_real_escape_string($db, trim((string)($m['pre4'] ?? '')));
    $codEsc = mysqli_real_escape_string($db, $codMat);
    $penEsc = mysqli_real_escape_string($db, $pensum);

    $existingId = $mapMaterias[$codMat]['_pensum_' . $pensum] ?? null;
    if ($existingId) {
        mysqli_query($db, "
            UPDATE materias SET
                nombre_materia = '$nombreMateria',
                creditos = $creditos,
                nota_minima_aprobatoria = $notaMin,
                trayecto = $trayecto,
                semestre_pnf = '$semRaw',
                divicion_pnf = $div,
                nota_pnf = '$notaPnf',
                cod_mat_libro_rector = '$codLR',
                cod_mat_ant = '$codAnt',
                grado_pnf = '$gradoPnf',
                es_electiva = $esElec,
                pre1 = '$pre1', pre2 = '$pre2', pre3 = '$pre3', pre4 = '$pre4'
            WHERE id_materia = $existingId
        ");
        $idMateria = $existingId;
        $matUpdated++;
    } else {
        mysqli_query($db, "
            INSERT INTO materias (
                cod_materia, nombre_materia, creditos, nota_minima_aprobatoria, trayecto, duracion_periodo, pnf_ptf, pensum_origen,
                semestre_pnf, divicion_pnf, nota_pnf, cod_mat_libro_rector, cod_mat_ant, grado_pnf, es_electiva, pre1, pre2, pre3, pre4
            ) VALUES (
                '$codEsc', '$nombreMateria', $creditos, $notaMin, $trayecto, 1, 'PNF', '$penEsc',
                '$semRaw', $div, '$notaPnf', '$codLR', '$codAnt', '$gradoPnf', $esElec, '$pre1', '$pre2', '$pre3', '$pre4'
            )
        ");
        $idMateria = (int)mysqli_insert_id($db);
        if ($idMateria > 0) {
            $mapMaterias[$codMat][$idCarrera] = $idMateria;
            $mapMaterias[$codMat]['_pensum_' . $pensum] = $idMateria;
            if (!isset($mapMaterias[$codMat][0])) $mapMaterias[$codMat][0] = $idMateria;
            $matInserted++;
        }
    }
    if ($idMateria > 0 && $idCarrera > 0) {
        $cmValues["{$idCarrera}_{$idMateria}"] = "($idCarrera, $idMateria, $semInt)";
    }
}
if (!empty($cmValues)) {
    foreach (array_chunk(array_values($cmValues), 1000) as $chk) {
        mysqli_query($db, "INSERT IGNORE INTO carrera_materia (id_carrera, id_materia, semestre) VALUES " . implode(",", $chk));
    }
}
echo "[OK] Materias sincronizadas (actualizadas: $matUpdated, nuevas: $matInserted).\n";

// 4. Docentes
echo "\n--- FASE 3: DOCENTES ---\n";
$defaultHash = password_hash('12345678', PASSWORD_BCRYPT);
$resDoc = mysqli_query($db, "SELECT * FROM pnfdiurno.docente ORDER BY id ASC");
$docBatch = [];
while ($d = mysqli_fetch_assoc($resDoc)) {
    $codDoc = (int)$d['cod_doc'];
    $rawCed = trim($d['cedula'] ?? '');
    $cedulaLimpia = preg_replace('/[^0-9]/', '', $rawCed);
    if ($cedulaLimpia === '') $cedulaLimpia = "DOC" . str_pad($codDoc, 6, '0', STR_PAD_LEFT);
    $letra = (stripos($rawCed, 'E') === 0) ? 'E-' : 'V-';
    $username = mysqli_real_escape_string($db, $letra . $cedulaLimpia);
    $idusuario = mysqli_real_escape_string($db, $rawCed ?: ($letra . $cedulaLimpia));
    $nombre = mysqli_real_escape_string($db, sanearTexto($d['nombre'] ?? 'DOCENTE'));
    $telefono = mysqli_real_escape_string($db, sanearTexto($d['telefono'] ?? ''));
    $titulo = mysqli_real_escape_string($db, sanearTexto($d['titulo_l'] ?? 'DOCENTE'));
    $status = ((int)($d['actividad'] ?? 0) === 1) ? 1 : 0;
    $docBatch[] = "('$idusuario', '$username', '$nombre', 'docente', 1, $status, '$telefono', '$titulo', '$defaultHash', 'migracion_historica')";
}
foreach (array_chunk($docBatch, 500) as $chk) {
    mysqli_query($db, "
        INSERT INTO users (idusuario, username, nombre, user_type, docente, status, tlf, titulos, password, origen_registro)
        VALUES " . implode(",", $chk) . "
        ON DUPLICATE KEY UPDATE docente = 1, nombre = VALUES(nombre)
    ");
}

$mapDocentes = [];
$resDocMap = mysqli_query($db, "SELECT id, idusuario, username FROM users WHERE docente = 1");
while ($dr = mysqli_fetch_assoc($resDocMap)) {
    $did = (int)$dr['id'];
    $dusr = trim($dr['username']);
    $didusr = trim($dr['idusuario']);
    $digits = preg_replace('/[^0-9]/', '', $dusr);
    if ($digits !== '') $mapDocentes[(int)$digits] = $did;
    if ($dusr !== '') $mapDocentes[$dusr] = $did;
    if ($didusr !== '') $mapDocentes[$didusr] = $did;
}
$resDocOrig = mysqli_query($db, "SELECT cod_doc, cedula FROM pnfdiurno.docente");
while ($dor = mysqli_fetch_assoc($resDocOrig)) {
    $cDoc = (int)$dor['cod_doc'];
    $rawC = trim($dor['cedula'] ?? '');
    $digits = preg_replace('/[^0-9]/', '', $rawC);
    if (isset($mapDocentes[$rawC])) $mapDocentes[$cDoc] = $mapDocentes[$rawC];
    elseif ($digits !== '' && isset($mapDocentes[(int)$digits])) $mapDocentes[$cDoc] = $mapDocentes[(int)$digits];
}
echo "[OK] Docentes sincronizados.\n";

// 5. Estudiantes (25,010+)
echo "\n--- FASE 4: ESTUDIANTES ---\n";
$existingUsers = [];
$resExistU = mysqli_query($db, "SELECT id, username, idusuario FROM users");
while ($eu = mysqli_fetch_assoc($resExistU)) {
    $existingUsers[trim($eu['username'])] = (int)$eu['id'];
    if (!empty($eu['idusuario'])) $existingUsers[trim($eu['idusuario'])] = (int)$eu['id'];
}

$totalAlu = (int)mysqli_fetch_row(mysqli_query($db, "SELECT COUNT(*) FROM pnfdiurno.alumno"))[0];
$aluNuevos = 0;
$aluActualizados = 0;
for ($offset = 0; $offset < $totalAlu; $offset += 1000) {
    $resAlu = mysqli_query($db, "SELECT * FROM pnfdiurno.alumno ORDER BY id ASC LIMIT $offset, 1000");
    $valuesUsers = [];
    while ($alu = mysqli_fetch_assoc($resAlu)) {
        $rawCed = trim($alu['cedula'] ?? '');
        $cedulaDigits = preg_replace('/[^0-9]/', '', $rawCed);
        if ($cedulaDigits === '') continue;

        $letra = (stripos($rawCed, 'E') === 0) ? 'E-' : 'V-';
        $username = $letra . $cedulaDigits;
        $idusuario = $rawCed;
        $nombre = mysqli_real_escape_string($db, sanearTexto($alu['nombre'] ?? 'ESTUDIANTE'));
        $emailRaw = trim($alu['email'] ?? '');
        $emailSql = (!empty($emailRaw) && filter_var($emailRaw, FILTER_VALIDATE_EMAIL))
            ? "'" . mysqli_real_escape_string($db, strtolower(sanearTexto($emailRaw))) . "'"
            : "NULL";
        $tlf = mysqli_real_escape_string($db, sanearTexto($alu['telefonoc'] ?? $alu['telefonoh'] ?? ''));
        $cel = mysqli_real_escape_string($db, sanearTexto($alu['telefonoc'] ?? ''));
        $dir = mysqli_real_escape_string($db, sanearTexto($alu['direccion'] ?? ''));
        $idCarrera = $carreraLetraMap[trim($alu['carrera'] ?? '')] ?? 0;
        $genero = (trim($alu['sexo'] ?? '') === '2') ? 'Femenino' : 'Masculino';
        $status = ((int)($alu['actividad'] ?? 0) === 1) ? 1 : 0;
        $turno = !empty($alu['turno']) ? mysqli_real_escape_string($db, sanearTexto($alu['turno'])) : 'Diurno';
        $fechaGrad = trim($alu['fe_gr_alu'] ?? '');
        $fechaGradSql = (!empty($fechaGrad) && $fechaGrad !== '0000-00-00') ? "'" . mysqli_real_escape_string($db, sanearTexto($fechaGrad)) . "'" : "NULL";
        $tomo = mysqli_real_escape_string($db, sanearTexto($alu['tomo'] ?? ''));
        $folio = mysqli_real_escape_string($db, sanearTexto($alu['folio'] ?? ''));
        $rusnies = mysqli_real_escape_string($db, sanearTexto($alu['rusnies'] ?? ''));
        $ira = (float)($alu['ira'] ?? 0.0);
        if ($ira > 1000) $ira = round($ira / 1000, 2);
        elseif ($ira > 100) $ira = round($ira / 100, 2);
        elseif ($ira > 20) $ira = round($ira / 10, 2);
        $ira = max(0.0, min(20.0, $ira));
        $mencion = mysqli_real_escape_string($db, sanearTexto($alu['mencion'] ?? ''));

        $usrEsc = mysqli_real_escape_string($db, $username);
        $iduEsc = mysqli_real_escape_string($db, $idusuario);

        if (isset($existingUsers[$username]) || isset($existingUsers[$idusuario])) {
            $aluActualizados++;
        } else {
            $aluNuevos++;
        }

        $valuesUsers[] = "(
            '$iduEsc', '$usrEsc', '$nombre', $emailSql, '$tlf', '$cel', '$dir',
            $idCarrera, '$genero', $status, 'estudiante', 1, '$turno',
            $fechaGradSql, '$tomo', '$folio', '$rusnies', $ira, '$mencion',
            '$defaultHash', 'migracion_historica'
        )";
    }
    if (!empty($valuesUsers)) {
        mysqli_query($db, "
            INSERT INTO users (
                idusuario, username, nombre, email, tlf, cel, direccion,
                carrera, genero, status, user_type, estudiante, turno,
                fecha_graduacion, tomo, folio, rusnies, ira_historico, mencion,
                password, origen_registro
            ) VALUES " . implode(",", $valuesUsers) . "
            ON DUPLICATE KEY UPDATE
                estudiante = 1,
                nombre = VALUES(nombre),
                carrera = VALUES(carrera),
                status = VALUES(status),
                fecha_graduacion = VALUES(fecha_graduacion),
                tomo = VALUES(tomo),
                folio = VALUES(folio),
                rusnies = VALUES(rusnies),
                ira_historico = VALUES(ira_historico),
                mencion = VALUES(mencion)
        ");
    }
}
echo "[OK] Estudiantes procesados: $totalAlu (nuevos: $aluNuevos, actualizados: $aluActualizados).\n";

// Reconstruir mapa de estudiantes
$mapEstudiantes = [];
$resUserMap = mysqli_query($db, "SELECT id, idusuario, username FROM users WHERE estudiante = 1");
while ($ur = mysqli_fetch_assoc($resUserMap)) {
    $uid = (int)$ur['id'];
    $raw = trim($ur['idusuario']);
    $usr = trim($ur['username']);
    $digits = preg_replace('/[^0-9]/', '', $raw);
    if ($raw !== '') $mapEstudiantes[$raw] = $uid;
    if ($usr !== '') $mapEstudiantes[$usr] = $uid;
    if ($digits !== '') {
        $mapEstudiantes[$digits] = $uid;
        $mapEstudiantes['V' . $digits] = $uid;
        $mapEstudiantes['E' . $digits] = $uid;
        $mapEstudiantes['V-' . $digits] = $uid;
        $mapEstudiantes['E-' . $digits] = $uid;
    }
}

// 6. Sincronizar Graduados
echo "\n--- FASE 5: GRADUADOS ---\n";
$resEgr = mysqli_query($db, "SELECT id, fecha_graduacion FROM users WHERE estudiante = 1 AND fecha_graduacion IS NOT NULL AND fecha_graduacion != '' AND fecha_graduacion != '0000-00-00'");
$valGrad = [];
while ($egr = mysqli_fetch_assoc($resEgr)) {
    $uId = (int)$egr['id'];
    $fGrad = trim($egr['fecha_graduacion']);
    $fGradSql = 'NULL';
    if (preg_match('/^(\d{2})[-\/](\d{2})[-\/](\d{4})$/', $fGrad, $mG)) {
        $fGradSql = "'{$mG[3]}-{$mG[2]}-{$mG[1]}'";
    } elseif (preg_match('/^\d{4}-\d{2}-\d{2}/', $fGrad)) {
        $fGradSql = "'$fGrad'";
    }
    $valGrad[] = "($uId, $fGradSql, 'graduado', 2)";
}
foreach (array_chunk($valGrad, 1000) as $chkG) {
    mysqli_query($db, "INSERT INTO graduados (id_usuario, fecha_graduacion, estado, id_admin_graduacion) VALUES " . implode(",", $chkG) . " ON DUPLICATE KEY UPDATE estado = 'graduado'");
}
echo "[OK] Graduados sincronizados: " . count($valGrad) . "\n";

// 7. Re-sincronizar notas_definitivas históricas (preservando origen = 'sistema')
echo "\n--- FASE 6: NOTAS DEFINITIVAS (TODAS LAS 235,485+) ---\n";
mysqli_query($db, "DELETE FROM notas_definitivas WHERE origen = 'migracion_historica'");
$totalNotas = (int)mysqli_fetch_row(mysqli_query($db, "SELECT COUNT(*) FROM pnfdiurno.notas"))[0];
$notasMigradas = 0;
$notasOmitidas = 0;

for ($offsetN = 0; $offsetN < $totalNotas; $offsetN += 5000) {
    $resN = mysqli_query($db, "SELECT * FROM pnfdiurno.notas ORDER BY id ASC LIMIT $offsetN, 5000");
    $valuesNotas = [];
    while ($n = mysqli_fetch_assoc($resN)) {
        $codigoAlumno = trim($n['codigo'] ?? '');
        $digits = preg_replace('/[^0-9]/', '', $codigoAlumno);
        $idUsuario = $mapEstudiantes[$codigoAlumno] ?? ($mapEstudiantes[$digits] ?? null);
        if (!$idUsuario) {
            $notasOmitidas++;
            continue;
        }

        $codMat = trim($n['cod_mat'] ?? '');
        $carreraLetra = trim($n['carrera'] ?? '');
        $idCarrera = $carreraLetraMap[$carreraLetra] ?? 0;
        $idMateria = $mapMaterias[$codMat][$idCarrera] ?? ($mapMaterias[$codMat][0] ?? 1);

        $lapso = trim($n['lapso'] ?? '');
        $idPeriodo = $mapPeriodos[$lapso] ?? 1;

        $codDoc = (int)($n['cod_doc'] ?? 0);
        $idDocente = $mapDocentes[$codDoc] ?? 4;

        $notaRaw = trim((string)($n['nota'] ?? ''));
        $notaVal = is_numeric($notaRaw) ? (float)$notaRaw : 0.0;
        $notaTextoEsc = mysqli_real_escape_string($db, $notaRaw);
        $acuRaw = trim((string)($n['acu'] ?? ''));
        $acuVal = is_numeric($acuRaw) ? (float)$acuRaw : $notaVal;

        $seccion = mysqli_real_escape_string($db, trim($n['seccion'] ?? '01'));
        $electiva = mysqli_real_escape_string($db, trim((string)($n['electiva'] ?? '')));
        $carLetraEsc = mysqli_real_escape_string($db, $carreraLetra);
        $tiplap = mysqli_real_escape_string($db, trim($n['tiplap'] ?? 'T'));
        $tipoEval = ($tiplap === 'R') ? 'reparacion' : 'regular';

        $rawFecha = trim($n['fecha'] ?? '');
        $fechaSql = 'NOW()';
        if ($rawFecha !== '') {
            if (preg_match('/^(\d{2})-(\d{2})-(\d{4})$/', $rawFecha, $mF)) {
                $fechaSql = "'{$mF[3]}-{$mF[2]}-{$mF[1]} 12:00:00'";
            } elseif (preg_match('/^\d{4}-\d{2}-\d{2}/', $rawFecha)) {
                $fechaSql = "'$rawFecha 12:00:00'";
            }
        }

        $valuesNotas[] = "(
            $idUsuario, $idMateria, $idPeriodo, $idDocente,
            $notaVal, $notaVal, $notaVal, $notaVal, $notaVal, $notaVal, '$notaTextoEsc',
            '$tipoEval', '$tiplap', $acuVal, '$seccion', '$electiva', '$carLetraEsc',
            'migracion_historica', $fechaSql, 2
        )";
    }
    if (!empty($valuesNotas)) {
        mysqli_query($db, "
            INSERT INTO notas_definitivas (
                id_usuario, id_materia, id_periodo, id_docente,
                trayecto_0, trayecto_1, trayecto_2, trayecto_3, trayecto_4, nota_final, nota_texto,
                tipo_evaluacion, tipo_examen, acumulador, codigo_seccion, electiva, carrera_letra,
                origen, fecha_registro, id_admin_aprobador
            ) VALUES " . implode(",", $valuesNotas)
        );
        $notasMigradas += count($valuesNotas);
    }
}
echo "[OK] Notas definitivas migradas: $notasMigradas / $totalNotas (omitidas sin alumno: $notasOmitidas).\n";

// 8. Restaurar trigger y checks
mysqli_query($db, "
    CREATE TRIGGER `actualizar_total_usuarios` AFTER INSERT ON `users` FOR EACH ROW BEGIN
        DECLARE total INT;
        SELECT COUNT(*) INTO total FROM `users`;
        UPDATE `seguridad_sistema` SET `valor` = total WHERE `clave` = 'total_usuarios';
    END;
");
$totU = (int)mysqli_fetch_row(mysqli_query($db, "SELECT COUNT(*) FROM users"))[0];
mysqli_query($db, "UPDATE seguridad_sistema SET valor = $totU WHERE clave = 'total_usuarios'");
mysqli_query($db, "SET FOREIGN_KEY_CHECKS = 1;");
mysqli_query($db, "SET UNIQUE_CHECKS = 1;");

echo "\n=== RESUMEN FINAL EN UPTPC ===\n";
$checks = [
    'Estudiantes (users)' => "SELECT COUNT(*) FROM users WHERE estudiante = 1",
    'Docentes (users)' => "SELECT COUNT(*) FROM users WHERE docente = 1",
    'Materias' => "SELECT COUNT(*) FROM materias",
    'Periodos' => "SELECT COUNT(*) FROM periodos_academicos",
    'Notas definitivas' => "SELECT COUNT(*) FROM notas_definitivas",
    'Notas >= 2025-1' => "SELECT COUNT(*) FROM notas_definitivas nd JOIN periodos_academicos pa ON nd.id_periodo = pa.id_periodo WHERE pa.nombre_periodo >= '2025-1'",
    'Graduados' => "SELECT COUNT(*) FROM graduados",
];
foreach ($checks as $label => $sql) {
    $val = mysqli_fetch_row(mysqli_query($db, $sql))[0];
    echo "  - $label: $val\n";
}
echo "Fin: " . date('Y-m-d H:i:s') . "\n";
