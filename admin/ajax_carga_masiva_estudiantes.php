<?php
/**
 * Motor de Carga Masiva Inteligente de Estudiantes (Excel .xlsx y .csv)
 * - GET ?plantilla=xlsx|csv : Descarga plantilla completa lista para Excel (33 campos del expediente)
 * - POST action=preview     : Analiza el archivo y devuelve previsualización sin escribir en BD
 * - POST action=confirm     : Ejecuta la carga confirmada (users + estudiante_carreras + estudiante_seccion)
 */
require_once __DIR__ . '/../funciones/functions.php';

if (!isLoggedIn()) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'Sesión expirada. Inicie sesión nuevamente.']);
    exit;
}

cargarPermisosUsuario();
if (!isAdmin() && !isSuperUser() && !tienePermiso('agregar_estudiante')) {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'No tiene permisos para realizar carga masiva de estudiantes.']);
    exit;
}

function _indexToColLetters(int $idx): string {
    $letters = '';
    $idx++;
    while ($idx > 0) {
        $mod = ($idx - 1) % 26;
        $letters = chr(65 + $mod) . $letters;
        $idx = intdiv($idx - $mod, 26);
    }
    return $letters;
}

// =========================================================================
// 1. DESCARGA DE PLANTILLAS COMPLETAS (.xlsx nativa o .csv)
// =========================================================================
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['plantilla'])) {
    $tipo = strtolower(trim($_GET['plantilla']));
    $headers = [
        'Cedula', 'Nombre Completo', 'Carrera', 'Seccion', 'Turno', 'Sede',
        'Modalidad', 'Tipo Ingreso', 'Asignado OPSU', 'RUSNIES',
        'Fecha Nacimiento', 'Genero', 'Embarazada', 'Estado Civil',
        'Correo', 'Telefono', 'Telefono Opcional',
        'Estado', 'Ciudad', 'Municipio', 'Parroquia', 'Direccion',
        'Tipo Vivienda', 'Tenencia Vivienda', 'Grupo Familiar', 'Personas a Cargo', 'Fuente Ingresos',
        'Etnia', 'Enfermedad', 'Discapacidad', 'Potencialidades',
        'Titulos', 'Institutos'
    ];
    $ejemplos = [
        [
            'V-30123456', 'MARIA JOSE PEREZ GOMEZ', 'INFORMATICA', '', 'Diurno', 'Puerto Cabello',
            'Nuevo Ingreso', 'OPSU', 'Si', '2025001234',
            '15/03/2005', 'Femenino', 'No', 'Soltero',
            'maria.perez@gmail.com', '04141234567', '04121234567',
            'Carabobo', 'Puerto Cabello', 'Puerto Cabello', 'Fraternidad', 'Urb. Cumboto II, Calle 4',
            'Casa', 'Propia', '4', '0', 'Apoyo familiar',
            'Ninguna', 'Ninguna', 'Ninguna', 'Programación y diseño',
            'Bachiller en Ciencias', 'Liceo Miguel Peña'
        ],
        [
            'V-29876543', 'CARLOS ANDRES RODRIGUEZ', 'TURISMO', 'G-101', 'Diurno', 'Puerto Cabello',
            'Regular', 'Población Flotante', 'No', '',
            '22/08/2004', 'Masculino', 'No', 'Soltero',
            'carlos.rod@gmail.com', '04129876543', '',
            'Carabobo', 'Puerto Cabello', 'Puerto Cabello', 'Juan José Flores', 'Sector Rancho Grande',
            'Apartamento', 'Alquilada', '3', '1', 'Trabajo formal',
            'Ninguna', 'Ninguna', 'Ninguna', 'Deportes',
            'Bachiller en Humanidades', 'U.E. San Esteban'
        ],
    ];

    if ($tipo === 'csv') {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="plantilla_estudiantes_uptpc.csv"');
        echo "\xEF\xBB\xBF"; // BOM UTF-8 para Excel
        $out = fopen('php://output', 'w');
        fputcsv($out, $headers, ';');
        foreach ($ejemplos as $row) {
            fputcsv($out, $row, ';');
        }
        fclose($out);
        exit;
    }

    if ($tipo === 'xlsx' && class_exists('ZipArchive')) {
        $tmpFile = tempnam(sys_get_temp_dir(), 'uptpc_xlsx_');
        $zip = new ZipArchive();
        if ($zip->open($tmpFile, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true) {
            $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                . '<Default Extension="xml" ContentType="application/xml"/>'
                . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                . '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                . '</Types>');

            $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
                . '</Relationships>');

            $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                . '<sheets><sheet name="Estudiantes" sheetId="1" r:id="rId1"/></sheets>'
                . '</workbook>');

            $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
                . '</Relationships>');

            $allRows = array_merge([$headers], $ejemplos);
            $sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>';
            foreach ($headers as $cIdx => $hTitle) {
                $w = max(15, min(32, mb_strlen($hTitle) + 6));
                if ($cIdx === 1 || $cIdx === 21) $w = 30; // Nombre Completo / Direccion
                $cNum = $cIdx + 1;
                $sheetXml .= '<col min="' . $cNum . '" max="' . $cNum . '" width="' . $w . '" customWidth="1"/>';
            }
            $sheetXml .= '</cols><sheetData>';

            foreach ($allRows as $rIdx => $rVals) {
                $rowNum = $rIdx + 1;
                $sheetXml .= '<row r="' . $rowNum . '">';
                foreach ($rVals as $cIdx => $val) {
                    $cellRef = _indexToColLetters($cIdx) . $rowNum;
                    $safeVal = htmlspecialchars((string)$val, ENT_XML1 | ENT_QUOTES, 'UTF-8');
                    $sheetXml .= '<c r="' . $cellRef . '" t="inlineStr"><is><t>' . $safeVal . '</t></is></c>';
                }
                $sheetXml .= '</row>';
            }
            $sheetXml .= '</sheetData></worksheet>';
            $zip->addFromString('xl/worksheets/sheet1.xml', $sheetXml);
            $zip->close();

            header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            header('Content-Disposition: attachment; filename="plantilla_estudiantes_uptpc.xlsx"');
            header('Content-Length: ' . filesize($tmpFile));
            readfile($tmpFile);
            @unlink($tmpFile);
            exit;
        }
        @unlink($tmpFile);
    }

    http_response_code(400);
    echo 'Formato de plantilla no soportado.';
    exit;
}

header('Content-Type: application/json; charset=utf-8');

// =========================================================================
// 2. HELPERS DE LECTURA (.xlsx y .csv) Y NORMALIZACIÓN
// =========================================================================
function _normHeader(string $h): string {
    $h = trim($h);
    $h = preg_replace('/^\xEF\xBB\xBF/', '', $h);
    $h = mb_strtolower($h, 'UTF-8');
    $h = strtr($h, [
        'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ñ' => 'n',
        'Á' => 'a', 'É' => 'e', 'Í' => 'i', 'Ó' => 'o', 'Ú' => 'u', 'Ñ' => 'n',
    ]);
    $h = preg_replace('/[^a-z0-9]+/', '_', $h);
    return trim($h, '_');
}

function _colLettersToIndex(string $letters): int {
    $letters = strtoupper($letters);
    $idx = 0;
    for ($i = 0; $i < strlen($letters); $i++) {
        $idx = $idx * 26 + (ord($letters[$i]) - ord('A') + 1);
    }
    return $idx - 1;
}

function _leerXlsx(string $path): array {
    if (!class_exists('ZipArchive')) {
        throw new Exception('La extensión PHP ZipArchive no está habilitada para leer archivos .xlsx.');
    }
    $zip = new ZipArchive();
    if ($zip->open($path) !== true) {
        throw new Exception('No se pudo abrir el archivo Excel (.xlsx). Verifique que no esté dañado o protegido.');
    }

    $shared = [];
    $ssXml = $zip->getFromName('xl/sharedStrings.xml');
    if ($ssXml !== false) {
        $sx = @simplexml_load_string($ssXml);
        if ($sx) {
            foreach ($sx->si as $si) {
                $txt = '';
                if (isset($si->t)) {
                    $txt = (string)$si->t;
                } elseif (isset($si->r)) {
                    foreach ($si->r as $r) {
                        $txt .= (string)$r->t;
                    }
                }
                $shared[] = $txt;
            }
        }
    }

    $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
    if ($sheetXml === false) {
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if (preg_match('#^xl/worksheets/sheet\d+\.xml$#i', $name)) {
                $sheetXml = $zip->getFromName($name);
                break;
            }
        }
    }
    $zip->close();

    if ($sheetXml === false) {
        throw new Exception('El archivo Excel no contiene hojas de cálculo legibles.');
    }

    $sxSheet = @simplexml_load_string($sheetXml);
    if (!$sxSheet || !isset($sxSheet->sheetData)) {
        throw new Exception('No se pudo interpretar la estructura de la hoja de Excel.');
    }

    $rows = [];
    foreach ($sxSheet->sheetData->row as $row) {
        $rowArr = [];
        $maxCol = -1;
        foreach ($row->c as $c) {
            $ref = (string)$c['r'];
            $colIdx = $maxCol + 1;
            if (preg_match('/^([A-Z]+)\d+$/i', $ref, $m)) {
                $colIdx = _colLettersToIndex($m[1]);
            }
            $type = (string)$c['t'];
            $val = '';
            if ($type === 's') {
                $siIdx = (int)$c->v;
                $val = $shared[$siIdx] ?? '';
            } elseif ($type === 'inlineStr') {
                $val = isset($c->is->t) ? (string)$c->is->t : '';
            } else {
                $val = isset($c->v) ? (string)$c->v : '';
            }
            $rowArr[$colIdx] = trim($val);
            if ($colIdx > $maxCol) $maxCol = $colIdx;
        }
        if ($maxCol >= 0) {
            $dense = [];
            $hasAny = false;
            for ($i = 0; $i <= $maxCol; $i++) {
                $v = $rowArr[$i] ?? '';
                if ($v !== '') $hasAny = true;
                $dense[] = $v;
            }
            if ($hasAny) $rows[] = $dense;
        }
    }
    return $rows;
}

function _leerCsv(string $path): array {
    $raw = file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        throw new Exception('El archivo CSV está vacío.');
    }
    if (!mb_check_encoding($raw, 'UTF-8')) {
        $raw = mb_convert_encoding($raw, 'UTF-8', 'Windows-1252,ISO-8859-1');
    }
    $raw = preg_replace('/^\xEF\xBB\xBF/', '', $raw);

    $firstLine = strtok($raw, "\r\n");
    $counts = [
        ';'  => substr_count($firstLine, ';'),
        ','  => substr_count($firstLine, ','),
        "\t" => substr_count($firstLine, "\t"),
    ];
    arsort($counts);
    $delim = key($counts);
    if ($counts[$delim] === 0) $delim = ',';

    $tmp = fopen('php://temp', 'r+');
    fwrite($tmp, $raw);
    rewind($tmp);

    $rows = [];
    while (($data = fgetcsv($tmp, 0, $delim)) !== false) {
        $cleaned = array_map(function ($v) { return trim((string)$v); }, $data);
        if (implode('', $cleaned) !== '') {
            $rows[] = $cleaned;
        }
    }
    fclose($tmp);
    return $rows;
}

function _parseFechaNac(?string $val): ?string {
    $val = trim((string)$val);
    if ($val === '' || $val === '0000-00-00') return null;

    if (is_numeric($val) && (float)$val > 10000 && (float)$val < 70000) {
        $unix = ((int)round((float)$val) - 25569) * 86400;
        if ($unix > -2208988800 && $unix < time()) {
            return gmdate('Y-m-d', $unix);
        }
    }

    if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $val, $m)) {
        if (checkdate((int)$m[2], (int)$m[1], (int)$m[3])) {
            return sprintf('%04d-%02d-%02d', (int)$m[3], (int)$m[2], (int)$m[1]);
        }
    }
    if (preg_match('/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/', $val, $m)) {
        if (checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
            return sprintf('%04d-%02d-%02d', (int)$m[1], (int)$m[2], (int)$m[3]);
        }
    }
    return null;
}

function _normalizarCedula(string $raw): array {
    $raw = strtoupper(trim($raw));
    $raw = str_replace(['.', ' '], '', $raw);
    $pref = 'V';
    if (preg_match('/^([VE])\-?(\d{5,10})$/', $raw, $m)) {
        $pref = $m[1];
        $num = $m[2];
    } elseif (preg_match('/^(\d{5,10})$/', $raw, $m)) {
        $num = $m[1];
    } else {
        return ['valida' => false, 'formato' => $raw, 'digits' => ''];
    }
    return ['valida' => true, 'formato' => $pref . '-' . $num, 'sin_guion' => $pref . $num, 'digits' => $num];
}

function _normalizarGenero(string $g): string {
    $g = mb_strtolower(trim($g), 'UTF-8');
    if (in_array($g, ['f', 'femenino', 'mujer', 'fem'], true)) return 'Femenino';
    if (in_array($g, ['m', 'masculino', 'hombre', 'masc'], true)) return 'Masculino';
    return '';
}

function _normalizarTurno(string $t): string {
    $t = mb_strtolower(trim($t), 'UTF-8');
    if (strpos($t, 'noc') !== false) return 'Nocturno';
    if (strpos($t, 'fin') !== false || strpos($t, 'sab') !== false) return 'Fin de Semana';
    if (strpos($t, 'vesp') !== false || strpos($t, 'tard') !== false) return 'Vespertino';
    return 'Diurno';
}

function _normalizarSiNo(string $v): string {
    $v = mb_strtolower(trim($v), 'UTF-8');
    return in_array($v, ['si', 'sí', '1', 'true', 's', 'yes'], true) ? 'Si' : 'No';
}

function _normalizarBoolInt(string $v): int {
    return _normalizarSiNo($v) === 'Si' ? 1 : 0;
}

// =========================================================================
// 3. PROCESAR PREVIEW O CONFIRM
// =========================================================================
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método no permitido.']);
    exit;
}

$action = $_POST['action'] ?? '';

$carrerasList = [];
$resCar = $db->query("SELECT id_carrera, nombre_carrera, cod_carrera, cod_pensum, letra_carrera FROM carreras WHERE id_carrera > 0 AND activa = 1");
if ($resCar) {
    while ($c = $resCar->fetch_assoc()) {
        $carrerasList[(int)$c['id_carrera']] = $c;
    }
}

$periodoActivo = null;
$resPer = $db->query("SELECT id_periodo, nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1");
if ($resPer && $pRow = $resPer->fetch_assoc()) {
    $periodoActivo = $pRow;
}
$idPeriodoActivo = (int)($periodoActivo['id_periodo'] ?? 0);

$seccionesActivas = [];
if ($idPeriodoActivo > 0) {
    $resSec = $db->query("
        SELECT s.id_seccion, s.codigo_seccion, s.id_carrera, s.id_trayecto, s.capacidad_maxima,
               (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS inscritos
        FROM secciones s
        WHERE s.id_periodo = {$idPeriodoActivo}
        ORDER BY s.id_carrera ASC, s.id_trayecto ASC, s.codigo_seccion ASC
    ");
    if ($resSec) {
        while ($s = $resSec->fetch_assoc()) {
            $s['id_seccion'] = (int)$s['id_seccion'];
            $s['id_carrera'] = (int)$s['id_carrera'];
            $s['capacidad_maxima'] = max(1, (int)$s['capacidad_maxima']);
            $s['inscritos'] = (int)$s['inscritos'];
            $seccionesActivas[$s['id_seccion']] = $s;
        }
    }
}

$resolverCarrera = function (string $txt, int $defaultId) use ($carrerasList): int {
    $txt = trim($txt);
    if ($txt === '') return $defaultId;
    if (ctype_digit($txt) && isset($carrerasList[(int)$txt])) return (int)$txt;
    $norm = mb_strtoupper(strtr($txt, ['á'=>'A','é'=>'E','í'=>'I','ó'=>'O','ú'=>'U','Á'=>'A','É'=>'E','Í'=>'I','Ó'=>'O','Ú'=>'U']), 'UTF-8');
    foreach ($carrerasList as $id => $c) {
        $nom = mb_strtoupper(strtr($c['nombre_carrera'], ['á'=>'A','é'=>'E','í'=>'I','ó'=>'O','ú'=>'U','Á'=>'A','É'=>'E','Í'=>'I','Ó'=>'O','Ú'=>'U']), 'UTF-8');
        if ($norm === $nom || $norm === strtoupper((string)$c['cod_carrera']) || $norm === strtoupper((string)$c['cod_pensum']) || $norm === strtoupper((string)$c['letra_carrera'])) {
            return $id;
        }
    }
    foreach ($carrerasList as $id => $c) {
        $nom = mb_strtoupper(strtr($c['nombre_carrera'], ['á'=>'A','é'=>'E','í'=>'I','ó'=>'O','ú'=>'U','Á'=>'A','É'=>'E','Í'=>'I','Ó'=>'O','Ú'=>'U']), 'UTF-8');
        if (strpos($nom, $norm) !== false || strpos($norm, str_replace(['PNF EN ', 'PTF EN '], '', $nom)) !== false) {
            return $id;
        }
    }
    return $defaultId;
};

// =========================================================================
// ACCIÓN: PREVIEW
// =========================================================================
if ($action === 'preview') {
    try {
        if (!isset($_FILES['archivo']) || $_FILES['archivo']['error'] !== UPLOAD_ERR_OK) {
            throw new Exception('Debe seleccionar un archivo Excel (.xlsx) o CSV (.csv) válido.');
        }

        $origName = $_FILES['archivo']['name'];
        $tmpPath = $_FILES['archivo']['tmp_name'];
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));

        if ($ext === 'xlsx') {
            $rawRows = _leerXlsx($tmpPath);
        } elseif ($ext === 'csv' || $ext === 'txt') {
            $rawRows = _leerCsv($tmpPath);
        } else {
            throw new Exception('Formato no soportado (.' . htmlspecialchars($ext) . '). Use Excel (.xlsx) o CSV (.csv).');
        }

        if (count($rawRows) < 2) {
            throw new Exception('El archivo debe contener al menos una fila de encabezados y una fila de datos.');
        }

        $headerRow = array_shift($rawRows);
        $aliasMap = [
            'cedula'            => ['cedula', 'idusuario', 'ci', 'documento', 'dni'],
            'nombre'            => ['nombre', 'nombre_completo', 'nombres_y_apellidos', 'estudiante', 'alumno'],
            'nombres'           => ['nombres', 'primer_nombre'],
            'apellidos'         => ['apellidos', 'apellido'],
            'carrera'           => ['carrera', 'pnf', 'programa', 'id_carrera', 'pensum'],
            'seccion'           => ['seccion', 'codigo_seccion', 'aula'],
            'turno'             => ['turno', 'horario'],
            'sede'              => ['sede', 'extension', 'nucleo'],
            'modalidad'         => ['modalidad', 'inscrito_por'],
            'tipo_ingreso'      => ['tipo_ingreso', 'tipo_de_ingreso'],
            'asignado_opsu'     => ['asignado_opsu', 'opsu'],
            'rusnies'           => ['rusnies', 'codigo_rusnies', 'sni'],
            'fecha_nac'         => ['fecha_nacimiento', 'fecha_nac', 'nacimiento', 'f_nac', 'fechanac'],
            'genero'            => ['genero', 'sexo'],
            'embarazada'        => ['embarazada', 'embarazo'],
            'edo_civil'         => ['estado_civil', 'edo_civil'],
            'email'             => ['correo', 'email', 'correo_electronico', 'mail'],
            'telefono'          => ['telefono', 'tlf', 'cel', 'celular', 'movil'],
            'num_telf_opc'      => ['telefono_opcional', 'num_telf_opc', 'telefono_2', 'tlf_opc'],
            'estado'            => ['estado', 'entidad'],
            'ciudad'            => ['ciudad'],
            'municipio'         => ['municipio'],
            'parroquia'         => ['parroquia'],
            'direccion'         => ['direccion', 'domicilio'],
            'tipo_vivienda'     => ['tipo_vivienda', 'vivienda'],
            'tenencia_vivienda' => ['tenencia_vivienda', 'tenencia'],
            'grupo_familiar'    => ['grupo_familiar'],
            'acargo_usted'      => ['personas_a_cargo', 'acargo_usted', 'a_cargo'],
            'fuente_ingresos'   => ['fuente_ingresos', 'ingresos'],
            'etnia'             => ['etnia'],
            'enfermedad'        => ['enfermedad', 'enfermedades'],
            'discapacidad'      => ['discapacidad', 'discapacida'],
            'potencialidades'   => ['potencialidades', 'habilidades'],
            'titulos'           => ['titulos', 'titulo', 'titulo_bachiller'],
            'institutos'        => ['institutos', 'instituto', 'liceo', 'plantel'],
        ];

        $colMap = [];
        foreach ($headerRow as $idx => $h) {
            $nh = _normHeader((string)$h);
            foreach ($aliasMap as $field => $aliases) {
                if (in_array($nh, $aliases, true) && !isset($colMap[$field])) {
                    $colMap[$field] = $idx;
                    break;
                }
            }
        }

        if (!isset($colMap['cedula'])) {
            throw new Exception('No se encontró la columna obligatoria "Cedula" (o "idusuario") en los encabezados del archivo.');
        }
        if (!isset($colMap['nombre']) && !isset($colMap['nombres'])) {
            throw new Exception('No se encontró la columna obligatoria "Nombre Completo" (o "Nombre") en los encabezados del archivo.');
        }

        $modoSeccion = $_POST['modo_seccion'] ?? 'inteligente';
        $idSeccionFija = (int)($_POST['id_seccion_fija'] ?? 0);
        $idCarreraDefecto = (int)($_POST['id_carrera_defecto'] ?? 0);

        if ($modoSeccion === 'unica' && $idSeccionFija > 0 && isset($seccionesActivas[$idSeccionFija]) && $idCarreraDefecto === 0) {
            $idCarreraDefecto = $seccionesActivas[$idSeccionFija]['id_carrera'];
        }

        $cuposSimulados = [];
        $secPorCodigo = [];
        foreach ($seccionesActivas as $sid => $s) {
            $cuposSimulados[$sid] = $s['inscritos'];
            $secPorCodigo[strtoupper(trim($s['codigo_seccion']))] = $sid;
        }

        $valOf = function (array $r, string $key) use ($colMap): string {
            return isset($colMap[$key]) ? trim((string)($r[$colMap[$key]] ?? '')) : '';
        };

        $cedulasBuscar = [];
        $parsedTemp = [];
        $hoy = new DateTime();

        foreach ($rawRows as $i => $r) {
            $filaNum = $i + 2;
            $cedInfo = _normalizarCedula($valOf($r, 'cedula'));

            if (isset($colMap['nombre'])) {
                $nombre = $valOf($r, 'nombre');
            } else {
                $nombre = trim($valOf($r, 'nombres') . ' ' . $valOf($r, 'apellidos'));
            }

            if ($cedInfo['valida']) {
                $cedulasBuscar[$cedInfo['formato']] = true;
                $cedulasBuscar[$cedInfo['sin_guion']] = true;
                $cedulasBuscar[$cedInfo['digits']] = true;
            }

            $parsedTemp[] = [
                'fila'              => $filaNum,
                'cedInfo'           => $cedInfo,
                'nombre'            => $nombre,
                'carrera_txt'       => $valOf($r, 'carrera'),
                'seccion_txt'       => strtoupper($valOf($r, 'seccion')),
                'turno'             => _normalizarTurno($valOf($r, 'turno')),
                'sede'              => $valOf($r, 'sede'),
                'modalidad'         => $valOf($r, 'modalidad'),
                'tipo_ingreso'      => $valOf($r, 'tipo_ingreso'),
                'asignado_opsu'     => _normalizarSiNo($valOf($r, 'asignado_opsu')),
                'rusnies'           => $valOf($r, 'rusnies'),
                'fecha_nac'         => _parseFechaNac($valOf($r, 'fecha_nac')),
                'genero'            => _normalizarGenero($valOf($r, 'genero')),
                'embarazada'        => _normalizarBoolInt($valOf($r, 'embarazada')),
                'edo_civil'         => $valOf($r, 'edo_civil'),
                'email'             => $valOf($r, 'email'),
                'telefono'          => $valOf($r, 'telefono'),
                'num_telf_opc'      => $valOf($r, 'num_telf_opc'),
                'estado'            => $valOf($r, 'estado'),
                'ciudad'            => $valOf($r, 'ciudad'),
                'municipio'         => $valOf($r, 'municipio'),
                'parroquia'         => $valOf($r, 'parroquia'),
                'direccion'         => $valOf($r, 'direccion'),
                'tipo_vivienda'     => $valOf($r, 'tipo_vivienda'),
                'tenencia_vivienda' => $valOf($r, 'tenencia_vivienda'),
                'grupo_familiar'    => $valOf($r, 'grupo_familiar'),
                'acargo_usted'      => $valOf($r, 'acargo_usted'),
                'fuente_ingresos'   => $valOf($r, 'fuente_ingresos'),
                'etnia'             => $valOf($r, 'etnia'),
                'enfermedad'        => $valOf($r, 'enfermedad'),
                'discapacidad'      => $valOf($r, 'discapacidad'),
                'potencialidades'   => $valOf($r, 'potencialidades'),
                'titulos'           => $valOf($r, 'titulos'),
                'institutos'        => $valOf($r, 'institutos'),
            ];
        }

        $existentesMap = [];
        if (!empty($cedulasBuscar)) {
            $escaped = array_map(function ($v) use ($db) {
                return "'" . $db->real_escape_string($v) . "'";
            }, array_keys($cedulasBuscar));
            $inSql = implode(',', $escaped);
            $resEx = $db->query("SELECT id, idusuario, username, nombre, carrera, status FROM users WHERE idusuario IN ({$inSql}) OR username IN ({$inSql})");
            if ($resEx) {
                while ($u = $resEx->fetch_assoc()) {
                    $d1 = preg_replace('/[^0-9]/', '', (string)$u['idusuario']);
                    $d2 = preg_replace('/[^0-9]/', '', (string)$u['username']);
                    if ($d1 !== '') $existentesMap[$d1] = $u;
                    if ($d2 !== '') $existentesMap[$d2] = $u;
                }
            }
        }

        $previewRows = [];
        $stats = ['total' => 0, 'nuevos' => 0, 'existentes' => 0, 'errores' => 0, 'con_seccion' => 0];
        $vistasEnArchivo = [];

        foreach ($parsedTemp as $item) {
            $stats['total']++;
            $errores = [];
            $cedInfo = $item['cedInfo'];

            if (!$cedInfo['valida']) {
                $errores[] = 'Cédula inválida (' . $cedInfo['formato'] . ')';
            } elseif (isset($vistasEnArchivo[$cedInfo['digits']])) {
                $errores[] = 'Cédula duplicada en el archivo (fila ' . $vistasEnArchivo[$cedInfo['digits']] . ')';
            } else {
                $vistasEnArchivo[$cedInfo['digits']] = $item['fila'];
            }

            if ($item['nombre'] === '' || mb_strlen($item['nombre']) < 3) {
                $errores[] = 'Nombre vacío o muy corto';
            }

            $idCarrera = $resolverCarrera($item['carrera_txt'], $idCarreraDefecto);
            $existeUser = $cedInfo['valida'] ? ($existentesMap[$cedInfo['digits']] ?? null) : null;
            if ($idCarrera === 0 && $existeUser && (int)$existeUser['carrera'] > 0) {
                $idCarrera = (int)$existeUser['carrera'];
            }
            if ($idCarrera === 0) {
                $errores[] = 'Sin carrera (indíquela en el archivo o seleccione Carrera por defecto)';
            }

            $idSeccionDest = 0;
            $codigoSeccionDest = 'Sin asignar';
            $motivoSeccion = '';

            if (empty($errores) && $modoSeccion !== 'ninguna') {
                if ($modoSeccion === 'unica' && $idSeccionFija > 0 && isset($seccionesActivas[$idSeccionFija])) {
                    $idSeccionDest = $idSeccionFija;
                    $codigoSeccionDest = $seccionesActivas[$idSeccionFija]['codigo_seccion'];
                    $motivoSeccion = 'Sección fija';
                    $cuposSimulados[$idSeccionDest]++;
                } elseif ($modoSeccion === 'inteligente') {
                    if ($item['seccion_txt'] !== '' && isset($secPorCodigo[$item['seccion_txt']])) {
                        $idSeccionDest = $secPorCodigo[$item['seccion_txt']];
                        $codigoSeccionDest = $seccionesActivas[$idSeccionDest]['codigo_seccion'];
                        $motivoSeccion = 'Del archivo';
                        $cuposSimulados[$idSeccionDest]++;
                    } elseif ($item['seccion_txt'] !== '') {
                        $codigoSeccionDest = $item['seccion_txt'] . ' (se creará)';
                        $motivoSeccion = 'Código en archivo';
                    } else {
                        foreach ($seccionesActivas as $sid => $s) {
                            if ($s['id_carrera'] === $idCarrera && ($cuposSimulados[$sid] ?? 0) < $s['capacidad_maxima']) {
                                $idSeccionDest = $sid;
                                $codigoSeccionDest = $s['codigo_seccion'];
                                $motivoSeccion = 'Auto (con cupo)';
                                $cuposSimulados[$sid]++;
                                break;
                            }
                        }
                        if ($idSeccionDest === 0) {
                            $codigoSeccionDest = 'Sin sección con cupo';
                            $motivoSeccion = 'Solo registro';
                        }
                    }
                }
            }

            $edadCalc = null;
            $fechaNacFmt = '';
            if (!empty($item['fecha_nac'])) {
                try {
                    $dt = new DateTime($item['fecha_nac']);
                    $fechaNacFmt = $dt->format('d/m/Y');
                    $edadCalc = $dt->diff($hoy)->y;
                } catch (Exception $e) {}
            }

            $estadoFila = !empty($errores) ? 'error' : ($existeUser ? 'existente' : 'nuevo');
            if ($estadoFila === 'error') $stats['errores']++;
            elseif ($estadoFila === 'existente') $stats['existentes']++;
            else $stats['nuevos']++;

            if ($estadoFila !== 'error' && ($idSeccionDest > 0 || ($modoSeccion === 'inteligente' && $item['seccion_txt'] !== ''))) {
                $stats['con_seccion']++;
            }

            $previewRows[] = [
                'fila'                 => $item['fila'],
                'estado'               => $estadoFila,
                'errores'              => $errores,
                'id_usuario_existente' => $existeUser ? (int)$existeUser['id'] : 0,
                'cedula'               => $cedInfo['formato'],
                'digits'               => $cedInfo['digits'],
                'nombre'               => mb_strtoupper($item['nombre'], 'UTF-8'),
                'id_carrera'           => $idCarrera,
                'nombre_carrera'       => $carrerasList[$idCarrera]['nombre_carrera'] ?? 'No definida',
                'id_seccion'           => $idSeccionDest,
                'codigo_seccion'       => $codigoSeccionDest,
                'seccion_solicitada'   => $item['seccion_txt'],
                'motivo_seccion'       => $motivoSeccion,
                'turno'                => $item['turno'],
                'sede'                 => $item['sede'],
                'modalidad'            => $item['modalidad'],
                'tipo_ingreso'         => $item['tipo_ingreso'],
                'asignado_opsu'        => $item['asignado_opsu'],
                'rusnies'              => $item['rusnies'],
                'fecha_nac'            => $item['fecha_nac'],
                'fecha_nac_fmt'        => $fechaNacFmt,
                'edad'                 => $edadCalc,
                'genero'               => $item['genero'],
                'embarazada'           => $item['embarazada'],
                'edo_civil'            => $item['edo_civil'],
                'email'                => $item['email'] !== '' ? $item['email'] : ($cedInfo['valida'] ? strtolower($cedInfo['digits']) . '@uptpc.edu.ve' : ''),
                'telefono'             => $item['telefono'],
                'num_telf_opc'         => $item['num_telf_opc'],
                'estado_geo'           => $item['estado'],
                'ciudad'               => $item['ciudad'],
                'municipio'            => $item['municipio'],
                'parroquia'            => $item['parroquia'],
                'direccion'            => $item['direccion'],
                'tipo_vivienda'        => $item['tipo_vivienda'],
                'tenencia_vivienda'    => $item['tenencia_vivienda'],
                'grupo_familiar'       => $item['grupo_familiar'],
                'acargo_usted'         => $item['acargo_usted'],
                'fuente_ingresos'      => $item['fuente_ingresos'],
                'etnia'                => $item['etnia'],
                'enfermedad'           => $item['enfermedad'],
                'discapacidad'         => $item['discapacidad'],
                'potencialidades'      => $item['potencialidades'],
                'titulos'              => $item['titulos'],
                'institutos'           => $item['institutos'],
            ];
        }

        $_SESSION['carga_masiva_preview'] = [
            'archivo' => $origName,
            'id_periodo' => $idPeriodoActivo,
            'modo_seccion' => $modoSeccion,
            'rows' => $previewRows,
            'ts' => time(),
        ];

        echo json_encode([
            'ok' => true,
            'archivo' => $origName,
            'columnas_detectadas' => array_keys($colMap),
            'periodo_activo' => $periodoActivo['nombre_periodo'] ?? 'Ninguno',
            'stats' => $stats,
            'rows' => $previewRows,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

// =========================================================================
// ACCIÓN: CONFIRM
// =========================================================================
if ($action === 'confirm') {
    $pack = $_SESSION['carga_masiva_preview'] ?? null;
    if (!$pack || empty($pack['rows'])) {
        echo json_encode(['ok' => false, 'error' => 'No hay una previsualización pendiente. Suba y previsualice el archivo primero.']);
        exit;
    }

    $adminId = (int)($_SESSION['user']['id'] ?? 2);
    $idPeriodo = (int)($pack['id_periodo'] ?? $idPeriodoActivo);
    $creados = 0;
    $actualizados = 0;
    $asignadosSeccion = 0;
    $seccionesCreadas = 0;
    $omitidos = 0;
    $idsReactivar = [];

    $secCodCache = [];
    foreach ($seccionesActivas as $sid => $s) {
        $secCodCache[strtoupper(trim($s['codigo_seccion'])) . '|' . $s['id_carrera']] = $sid;
    }

    $db->begin_transaction();
    try {
        $stmtInsUser = $db->prepare("
            INSERT INTO users (
                idusuario, username, nombre, email, tlf, cel, num_telf_opc, password,
                carrera, turno, sede, inscrito_por, tipo_ingreso, asignado_opsu, rusnies,
                genero, embarazada, edo_civil, fecha_nac,
                estado, ciudad, municipio, parroquia, direccion,
                tipo_vivienda, tenencia_vivienda, grupo_familiar, acargo_usted, fuente_ingresos,
                etnia, enfermedad, discapacidad, potencialidades, titulos, institutos,
                fecha_ingreso, estudiante, status, user_type
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                CURDATE(), 1, 1, 'estudiante'
            )
        ");

        $stmtUpdUser = $db->prepare("
            UPDATE users
            SET status = 1,
                carrera = IF(carrera IS NULL OR carrera = 0, ?, carrera),
                fecha_nac = COALESCE(fecha_nac, ?),
                genero = IF(genero IS NULL OR genero = '', ?, genero),
                tlf = IF(tlf IS NULL OR tlf = '', ?, tlf),
                sede = IF((sede IS NULL OR sede = '') AND ? != '', ?, sede),
                estado = IF((estado IS NULL OR estado = '') AND ? != '', ?, estado),
                ciudad = IF((ciudad IS NULL OR ciudad = '') AND ? != '', ?, ciudad),
                direccion = IF((direccion IS NULL OR direccion = '') AND ? != '', ?, direccion)
            WHERE id = ?
        ");

        $stmtEc = $db->prepare("
            INSERT IGNORE INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso)
            VALUES (?, ?, 'cursando', 1, CURDATE())
        ");
        $stmtSec = $db->prepare("
            INSERT IGNORE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus)
            VALUES (?, ?, CURDATE(), 'activo')
        ");
        $stmtNewSec = $db->prepare("
            INSERT INTO secciones (codigo_seccion, id_carrera, id_trayecto, id_periodo, capacidad_maxima, capacidad_minima, estatus, status, created_by)
            VALUES (?, ?, 1, ?, 40, 10, 'activa', 'Aprobada', ?)
        ");

        foreach ($pack['rows'] as $row) {
            if ($row['estado'] === 'error') {
                $omitidos++;
                continue;
            }

            $userId = (int)$row['id_usuario_existente'];
            $idCarrera = (int)$row['id_carrera'];
            $fechaNac = $row['fecha_nac'] ?: null;
            $genero = $row['genero'] ?: '';
            $tlf = $row['telefono'] ?: '';
            $sede = $row['sede'] ?: '';
            $edoGeo = $row['estado_geo'] ?: '';
            $ciudad = $row['ciudad'] ?: '';
            $dir = $row['direccion'] ?: '';

            if ($userId > 0) {
                $stmtUpdUser->bind_param(
                    "isssssssssssi",
                    $idCarrera, $fechaNac, $genero, $tlf,
                    $sede, $sede, $edoGeo, $edoGeo, $ciudad, $ciudad, $dir, $dir,
                    $userId
                );
                $stmtUpdUser->execute();
                $actualizados++;
                $idsReactivar[] = $userId;
            } else {
                $hash = password_hash($row['digits'], PASSWORD_BCRYPT);
                $ced = $row['cedula'];
                $nom = $row['nombre'];
                $email = $row['email'];
                $tlfOpc = $row['num_telf_opc'] ?: '';
                $turno = $row['turno'] ?: 'Diurno';
                $mod = $row['modalidad'] ?: 'Nuevo Ingreso';
                $tipoIng = $row['tipo_ingreso'] ?: '';
                $opsu = $row['asignado_opsu'] ?: 'No';
                $rusnies = $row['rusnies'] ?: '';
                $emb = (int)($row['embarazada'] ?? 0);
                $edoCiv = $row['edo_civil'] ?: '';
                $mun = $row['municipio'] ?: '';
                $parr = $row['parroquia'] ?: '';
                $tipoViv = $row['tipo_vivienda'] ?: 'No especificado';
                $tenViv = $row['tenencia_vivienda'] ?: 'No especificado';
                $grpFam = $row['grupo_familiar'] ?: 'No especificado';
                $aCargo = $row['acargo_usted'] ?: 'No especificado';
                $fIng = $row['fuente_ingresos'] ?: 'No especificado';
                $etnia = $row['etnia'] ?: 'Ninguna';
                $enf = $row['enfermedad'] ?: 'No especificado';
                $disc = $row['discapacidad'] ?: 'No especificado';
                $pot = $row['potencialidades'] ?: 'Ninguna';
                $tit = $row['titulos'] ?: 'No especificado';
                $inst = $row['institutos'] ?: 'No especificado';

                $stmtInsUser->bind_param(
                    "ssssssssisssssssissssssssssssssssss",
                    $ced, $ced, $nom, $email, $tlf, $tlf, $tlfOpc, $hash,
                    $idCarrera, $turno, $sede, $mod, $tipoIng, $opsu, $rusnies,
                    $genero, $emb, $edoCiv, $fechaNac,
                    $edoGeo, $ciudad, $mun, $parr, $dir,
                    $tipoViv, $tenViv, $grpFam, $aCargo, $fIng,
                    $etnia, $enf, $disc, $pot, $tit, $inst
                );
                if (!$stmtInsUser->execute()) {
                    $omitidos++;
                    continue;
                }
                $userId = (int)$stmtInsUser->insert_id;
                $creados++;
            }

            if ($userId > 0 && $idCarrera > 0) {
                $stmtEc->bind_param("ii", $userId, $idCarrera);
                $stmtEc->execute();
            }

            $idSeccion = (int)$row['id_seccion'];
            if ($idSeccion === 0 && !empty($row['seccion_solicitada']) && $idPeriodo > 0 && $idCarrera > 0) {
                $key = strtoupper($row['seccion_solicitada']) . '|' . $idCarrera;
                if (isset($secCodCache[$key])) {
                    $idSeccion = $secCodCache[$key];
                } else {
                    $codNew = $row['seccion_solicitada'];
                    $stmtNewSec->bind_param("siii", $codNew, $idCarrera, $idPeriodo, $adminId);
                    if ($stmtNewSec->execute()) {
                        $idSeccion = (int)$stmtNewSec->insert_id;
                        $secCodCache[$key] = $idSeccion;
                        $seccionesCreadas++;
                    }
                }
            }

            if ($userId > 0 && $idSeccion > 0) {
                $stmtSec->bind_param("ii", $userId, $idSeccion);
                $stmtSec->execute();
                if ($stmtSec->affected_rows > 0) {
                    $asignadosSeccion++;
                }
            }
        }

        if (!empty($idsReactivar) && function_exists('reactivarEstudiantesPorIds')) {
            reactivarEstudiantesPorIds($db, $idsReactivar);
        }

        $db->commit();
        unset($_SESSION['carga_masiva_preview']);

        if (function_exists('registrarAuditoria')) {
            registrarAuditoria('INSERT', 'users', null, null, [
                'archivo' => $pack['archivo'],
                'creados' => $creados,
                'actualizados' => $actualizados,
                'asignados_seccion' => $asignadosSeccion,
                'secciones_creadas' => $seccionesCreadas,
                'omitidos' => $omitidos,
            ], 'Estudiantes', 'Carga masiva inteligente de estudiantes (' . $pack['archivo'] . ')');
        }

        echo json_encode([
            'ok' => true,
            'creados' => $creados,
            'actualizados' => $actualizados,
            'asignados_seccion' => $asignadosSeccion,
            'secciones_creadas' => $seccionesCreadas,
            'omitidos' => $omitidos,
        ], JSON_UNESCAPED_UNICODE);
    } catch (Exception $e) {
        $db->rollback();
        echo json_encode(['ok' => false, 'error' => 'Error al guardar lote: ' . $e->getMessage()], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

echo json_encode(['ok' => false, 'error' => 'Acción no reconocida.']);
