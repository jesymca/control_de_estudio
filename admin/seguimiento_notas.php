<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Control y Seguimiento de Notas de Docentes - Administrador";
require_once(__DIR__ . '/../funciones/functions.php');

// Verificar autenticación y rol
cargarPermisosUsuario();
if (!isLoggedIn() || (!isAdmin() && !isSuperUser())) {
    $_SESSION['msg'] = "Debes iniciar sesión como administrador para acceder a este módulo";
    header('location: ../login.php');
    exit();
}

visita();

// Helper seguro para PHP 8+ (nunca lanza Deprecated por null)
$h = function ($val): string {
    return htmlspecialchars((string)($val ?? ''), ENT_QUOTES, 'UTF-8');
};

// 1. Catálogo de carreras activas
$lista_carreras = [];
$carreras_res = $db->query("SELECT id_carrera, nombre_carrera FROM carreras WHERE id_carrera > 0 ORDER BY nombre_carrera ASC");
if ($carreras_res) {
    while ($c = $carreras_res->fetch_assoc()) {
        $lista_carreras[] = $c;
    }
}

// 2. Períodos que tienen asignaciones (o el activo), con conteo real
$lista_periodos = [];
$periodo_activo_id = 0;
$periodos_res = $db->query("
    SELECT pa.id_periodo AS id, pa.nombre_periodo AS periodo, pa.activo,
           COUNT(ds.id_docente_seccion) AS total_asig
    FROM periodos_academicos pa
    LEFT JOIN secciones s ON s.id_periodo = pa.id_periodo
    LEFT JOIN docente_seccion ds ON ds.id_seccion = s.id_seccion
    GROUP BY pa.id_periodo, pa.nombre_periodo, pa.activo
    HAVING total_asig > 0 OR pa.activo = 1
    ORDER BY pa.activo DESC, pa.nombre_periodo DESC
");
if ($periodos_res) {
    while ($p = $periodos_res->fetch_assoc()) {
        $p['id'] = (int)$p['id'];
        $p['activo'] = (int)$p['activo'];
        $p['total_asig'] = (int)$p['total_asig'];
        if ($p['activo'] === 1 && $periodo_activo_id === 0) {
            $periodo_activo_id = $p['id'];
        }
        $lista_periodos[] = $p;
    }
}

// 3. Filtros GET (default inteligente: abrir en el período activo para carga instantánea)
$carrera_filtro = isset($_GET['id_carrera']) ? max(0, intval($_GET['id_carrera'])) : 0;
if (isset($_GET['id_periodo'])) {
    $periodo_filtro = ($_GET['id_periodo'] === 'all' || $_GET['id_periodo'] === '0') ? 0 : max(0, intval($_GET['id_periodo']));
} else {
    $periodo_filtro = $periodo_activo_id;
}
$busqueda = trim((string)($_GET['q'] ?? ''));
$estado_filtro = trim((string)($_GET['estado'] ?? 'todos'));
if (!in_array($estado_filtro, ['todos', 'subida', 'parcial', 'sin_subir'], true)) {
    $estado_filtro = 'todos';
}
$por_pagina = isset($_GET['limit']) ? intval($_GET['limit']) : 50;
if (!in_array($por_pagina, [25, 50, 100], true)) {
    $por_pagina = 50;
}
$pagina = max(1, intval($_GET['page'] ?? 1));

// 4. Construir WHERE base (sin subconsultas correlacionadas)
$where_clauses = [];
if ($carrera_filtro > 0) {
    $where_clauses[] = "s.id_carrera = {$carrera_filtro}";
}
if ($periodo_filtro > 0) {
    $where_clauses[] = "s.id_periodo = {$periodo_filtro}";
}
if ($busqueda !== '') {
    $qEsc = $db->real_escape_string($busqueda);
    $where_clauses[] = "(u.nombre LIKE '%{$qEsc}%' OR u.idusuario LIKE '%{$qEsc}%' OR m.nombre_materia LIKE '%{$qEsc}%' OR m.cod_materia LIKE '%{$qEsc}%' OR s.codigo_seccion LIKE '%{$qEsc}%' OR c.nombre_carrera LIKE '%{$qEsc}%')";
}
$where_sql = !empty($where_clauses) ? "WHERE " . implode(" AND ", $where_clauses) : "";

// 5. Consulta rápida de asignaciones filtradas (solo columnas base + joins indexados)
$sql_base = "
    SELECT
        ds.id_docente_seccion,
        ds.id_usuario AS id_docente,
        u.nombre AS nombre_docente,
        u.idusuario AS cedula_docente,
        u.email AS email_docente,
        u.cel AS cel_docente,
        s.id_seccion,
        s.codigo_seccion,
        s.turno,
        s.id_trayecto,
        s.id_periodo AS id_periodo_seccion,
        c.id_carrera,
        c.nombre_carrera,
        pa.nombre_periodo,
        t.nombre_trayecto,
        m.id_materia,
        m.cod_materia,
        m.nombre_materia
    FROM docente_seccion ds
    INNER JOIN users u ON ds.id_usuario = u.id
    INNER JOIN secciones s ON ds.id_seccion = s.id_seccion
    INNER JOIN materias m ON ds.id_materia = m.id_materia
    INNER JOIN carreras c ON s.id_carrera = c.id_carrera
    LEFT JOIN periodos_academicos pa ON s.id_periodo = pa.id_periodo
    LEFT JOIN trayectos t ON s.id_trayecto = t.id_trayecto
    {$where_sql}
    ORDER BY pa.nombre_periodo DESC, c.nombre_carrera ASC, u.nombre ASC, s.codigo_seccion ASC, m.nombre_materia ASC
";

// Si el usuario filtra por estado (o cuando hay <= 3000 filas en el filtro), evaluamos KPIs exactos con 3 queries batch en memoria
$total_sin_paginar = 0;
$resCount = $db->query("
    SELECT COUNT(*) AS c
    FROM docente_seccion ds
    INNER JOIN users u ON ds.id_usuario = u.id
    INNER JOIN secciones s ON ds.id_seccion = s.id_seccion
    INNER JOIN materias m ON ds.id_materia = m.id_materia
    INNER JOIN carreras c ON s.id_carrera = c.id_carrera
    {$where_sql}
");
if ($resCount && $rc = $resCount->fetch_assoc()) {
    $total_sin_paginar = (int)$rc['c'];
}

$modo_paginado_directo = ($estado_filtro === 'todos' && $total_sin_paginar > 2000);
$offset = ($pagina - 1) * $por_pagina;

$filas_crudas = [];
$sql_fetch = $modo_paginado_directo ? ($sql_base . " LIMIT {$por_pagina} OFFSET {$offset}") : $sql_base;
$res = $db->query($sql_fetch);
if ($res) {
    while ($row = $res->fetch_assoc()) {
        $filas_crudas[] = $row;
    }
}

// 6. Batch aggregation en 4 consultas rápidas (cero subconsultas correlacionadas)
$secIds = [];
$docIds = [];
$matIds = [];
$perIds = [];
foreach ($filas_crudas as $r) {
    $secIds[(int)$r['id_seccion']] = true;
    $docIds[(int)$r['id_docente']] = true;
    $matIds[(int)$r['id_materia']] = true;
    if (!empty($r['id_periodo_seccion'])) {
        $perIds[(int)$r['id_periodo_seccion']] = true;
    }
}

$estPorSeccion = [];
$notasTrimMap = [];
$notasDefMap = [];
$soporteMap = [];

if (!empty($secIds)) {
    $inSec = implode(',', array_keys($secIds));
    $rEs = $db->query("
        SELECT id_seccion, COUNT(DISTINCT id_usuario) AS total_est
        FROM estudiante_seccion
        WHERE id_seccion IN ({$inSec}) AND (estatus = 'activo' OR estatus IS NULL)
        GROUP BY id_seccion
    ");
    if ($rEs) {
        while ($x = $rEs->fetch_assoc()) {
            $estPorSeccion[(int)$x['id_seccion']] = (int)$x['total_est'];
        }
    }

    $inDoc = implode(',', array_keys($docIds));
    $inMat = implode(',', array_keys($matIds));

    // Notas en notas_trimestres (sistema nuevo)
    $rNt = $db->query("
        SELECT es.id_seccion, nt.id_docente, nt.id_materia,
               COUNT(DISTINCT nt.id_usuario) AS con_notas,
               COUNT(DISTINCT CASE WHEN nt.trimestre_num = 1 THEN nt.id_usuario END) AS t1,
               COUNT(DISTINCT CASE WHEN nt.trimestre_num = 2 THEN nt.id_usuario END) AS t2,
               COUNT(DISTINCT CASE WHEN nt.trimestre_num = 3 THEN nt.id_usuario END) AS t3,
               MAX(nt.fecha_registro) AS ultima_fecha
        FROM notas_trimestres nt
        INNER JOIN estudiante_seccion es ON es.id_usuario = nt.id_usuario AND es.id_seccion IN ({$inSec}) AND (es.estatus = 'activo' OR es.estatus IS NULL)
        WHERE nt.id_docente IN ({$inDoc}) AND nt.id_materia IN ({$inMat})
        GROUP BY es.id_seccion, nt.id_docente, nt.id_materia
    ");
    if ($rNt) {
        while ($x = $rNt->fetch_assoc()) {
            $k = (int)$x['id_seccion'] . '|' . (int)$x['id_docente'] . '|' . (int)$x['id_materia'];
            $notasTrimMap[$k] = $x;
        }
    }

    // Notas definitivas REALES (excluye 0 / '0' de pnfdiurno que significa inscrito pendiente por cargar)
    if (!empty($perIds)) {
        $inPer = implode(',', array_keys($perIds));
        $rNd = $db->query("
            SELECT es.id_seccion, nd.id_periodo, nd.id_docente, nd.id_materia,
                   COUNT(DISTINCT nd.id_usuario) AS con_def,
                   MAX(nd.fecha_registro) AS ultima_fecha_def
            FROM notas_definitivas nd
            INNER JOIN estudiante_seccion es
                ON es.id_usuario = nd.id_usuario
               AND es.id_seccion IN ({$inSec})
               AND (es.estatus = 'activo' OR es.estatus IS NULL)
            WHERE nd.id_periodo IN ({$inPer})
              AND nd.id_docente IN ({$inDoc})
              AND nd.id_materia IN ({$inMat})
              AND (
                  nd.nota_final > 0
                  OR (nd.nota_texto IS NOT NULL AND TRIM(nd.nota_texto) NOT IN ('', '0', '00', '0.0', '0.00'))
              )
            GROUP BY es.id_seccion, nd.id_periodo, nd.id_docente, nd.id_materia
        ");
        if ($rNd) {
            while ($x = $rNd->fetch_assoc()) {
                $k = (int)$x['id_seccion'] . '|' . (int)$x['id_periodo'] . '|' . (int)$x['id_docente'] . '|' . (int)$x['id_materia'];
                $notasDefMap[$k] = $x;
            }
        }
    }

    // Soportes adjuntos más recientes
    $rSop = $db->query("
        SELECT id_docente, id_materia, MAX(soporte) AS soporte_archivo
        FROM notas_pendientes
        WHERE id_docente IN ({$inDoc}) AND id_materia IN ({$inMat}) AND soporte IS NOT NULL AND soporte != ''
        GROUP BY id_docente, id_materia
    ");
    if ($rSop) {
        while ($x = $rSop->fetch_assoc()) {
            $k = (int)$x['id_docente'] . '|' . (int)$x['id_materia'];
            $soporteMap[$k] = $x['soporte_archivo'];
        }
    }
}

// 7. Enriquecer filas, calcular KPIs y paginar
$total_subidas = 0;
$total_parciales = 0;
$total_sin_subir = 0;
$filtradas = [];

foreach ($filas_crudas as $row) {
    $sid = (int)$row['id_seccion'];
    $did = (int)$row['id_docente'];
    $mid = (int)$row['id_materia'];
    $pid = (int)($row['id_periodo_seccion'] ?? 0);

    $tot_est = $estPorSeccion[$sid] ?? 0;
    $nt = $notasTrimMap[$sid . '|' . $did . '|' . $mid] ?? null;
    $nd = $notasDefMap[$sid . '|' . $pid . '|' . $did . '|' . $mid] ?? null;

    $con_nt = $nt ? (int)$nt['con_notas'] : 0;
    $con_nd = $nd ? (int)$nd['con_def'] : 0;
    $con_notas = max($con_nt, $con_nd);

    if ($tot_est > 0 && $con_notas >= $tot_est) {
        $estado_slug = 'subida';
        $total_subidas++;
    } elseif ($con_notas > 0) {
        $estado_slug = 'parcial';
        $total_parciales++;
    } else {
        $estado_slug = 'sin_subir';
        $total_sin_subir++;
    }

    $row['total_estudiantes'] = $tot_est;
    $row['estudiantes_con_notas'] = $con_notas;
    $row['notas_t1'] = $nt ? (int)$nt['t1'] : 0;
    $row['notas_t2'] = $nt ? (int)$nt['t2'] : 0;
    $row['notas_t3'] = $nt ? (int)$nt['t3'] : 0;
    $row['tiene_definitivas'] = $con_nd > 0;
    $row['ultima_fecha_carga'] = $nt['ultima_fecha'] ?? ($nd['ultima_fecha_def'] ?? null);
    $row['soporte_archivo'] = $soporteMap[$did . '|' . $mid] ?? null;
    $row['estado_slug'] = $estado_slug;

    if ($estado_filtro === 'todos' || $estado_slug === $estado_filtro) {
        $filtradas[] = $row;
    }
}

$total_kpi_base = $modo_paginado_directo ? count($filas_crudas) : $total_sin_paginar;
$total_asignaciones_filtradas = $modo_paginado_directo ? $total_sin_paginar : count($filtradas);
$total_paginas = max(1, (int)ceil($total_asignaciones_filtradas / $por_pagina));
if ($pagina > $total_paginas) {
    $pagina = $total_paginas;
    $offset = ($pagina - 1) * $por_pagina;
}
$asignaciones = $modo_paginado_directo ? $filtradas : array_slice($filtradas, $offset, $por_pagina);
$porcentaje_cumplimiento = $total_kpi_base > 0 ? round(($total_subidas / $total_kpi_base) * 100, 1) : 0;

// Helper para construir URLs de paginación conservando filtros
$buildUrl = function (array $overrides = []) use ($carrera_filtro, $periodo_filtro, $estado_filtro, $busqueda, $por_pagina, $pagina): string {
    $params = [
        'id_carrera' => $carrera_filtro,
        'id_periodo' => $periodo_filtro === 0 ? 'all' : $periodo_filtro,
        'estado'     => $estado_filtro,
        'q'          => $busqueda,
        'limit'      => $por_pagina,
        'page'       => $pagina,
    ];
    foreach ($overrides as $k => $v) {
        $params[$k] = $v;
    }
    return 'seguimiento_notas.php?' . http_build_query($params);
};

include("includes/head.php");
?>

<div class="container-fluid py-4 px-2 px-md-4">
    <!-- Encabezado Principal -->
    <div class="card shadow-sm border-0 mb-4" style="background: linear-gradient(135deg, #0d6efd 0%, #0b5ed7 100%); color: white; border-radius: 12px;">
        <div class="card-body p-4">
            <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center">
                <div>
                    <h2 class="h3 font-weight-bold mb-1">
                        <i class="fas fa-clipboard-check mr-2"></i> Control y Seguimiento Institucional de Notas
                    </h2>
                    <p class="mb-0 text-white-50">
                        Supervisión y auditoría del cumplimiento de carga de calificaciones en todas las carreras y programas
                    </p>
                </div>
                <div class="mt-3 mt-md-0 d-flex flex-wrap" style="gap:8px;">
                    <a href="amonestaciones_docentes.php" class="btn btn-warning font-weight-bold shadow-sm text-dark">
                        <i class="fas fa-exclamation-triangle mr-1"></i> Ver Amonestaciones
                    </a>
                    <a href="index.php" class="btn btn-outline-light font-weight-bold">
                        <i class="fas fa-arrow-left mr-1"></i> Volver al Panel
                    </a>
                </div>
            </div>
        </div>
    </div>

    <!-- Tarjetas KPI de Estado de Carga -->
    <div class="row mb-4">
        <div class="col-xl-3 col-md-6 mb-3">
            <div class="card shadow-sm h-100 py-2 border-0" style="border-left: 5px solid #4e73df !important; border-radius: 10px;">
                <div class="card-body py-3">
                    <div class="row no-gutters align-items-center">
                        <div class="col mr-2">
                            <div class="text-xs font-weight-bold text-primary text-uppercase mb-1">Total Asignaciones</div>
                            <div class="h4 mb-0 font-weight-bold text-gray-800"><?= number_format($total_sin_paginar) ?></div>
                            <div class="small text-muted mt-1"><?= $modo_paginado_directo ? 'KPIs de página actual' : 'En el filtro actual' ?></div>
                        </div>
                        <div class="col-auto">
                            <i class="fas fa-chalkboard-teacher fa-2x text-primary opacity-50"></i>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="col-xl-3 col-md-6 mb-3">
            <div class="card shadow-sm h-100 py-2 border-0" style="border-left: 5px solid #28a745 !important; border-radius: 10px;">
                <div class="card-body py-3">
                    <div class="row no-gutters align-items-center">
                        <div class="col mr-2">
                            <div class="text-xs font-weight-bold text-success text-uppercase mb-1">Notas Subidas / Completas</div>
                            <div class="h4 mb-0 font-weight-bold text-success"><?= number_format($total_subidas) ?></div>
                            <div class="small text-muted mt-1"><?= $porcentaje_cumplimiento ?>% de cumplimiento</div>
                        </div>
                        <div class="col-auto">
                            <i class="fas fa-check-circle fa-2x text-success opacity-50"></i>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="col-xl-3 col-md-6 mb-3">
            <div class="card shadow-sm h-100 py-2 border-0" style="border-left: 5px solid #ffc107 !important; border-radius: 10px;">
                <div class="card-body py-3">
                    <div class="row no-gutters align-items-center">
                        <div class="col mr-2">
                            <div class="text-xs font-weight-bold text-warning text-uppercase mb-1">Carga Parcial / En Proceso</div>
                            <div class="h4 mb-0 font-weight-bold text-warning"><?= number_format($total_parciales) ?></div>
                            <div class="small text-muted mt-1">Algunos estudiantes cargados</div>
                        </div>
                        <div class="col-auto">
                            <i class="fas fa-clock fa-2x text-warning opacity-50"></i>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="col-xl-3 col-md-6 mb-3">
            <div class="card shadow-sm h-100 py-2 border-0" style="border-left: 5px solid #dc3545 !important; border-radius: 10px;">
                <div class="card-body py-3">
                    <div class="row no-gutters align-items-center">
                        <div class="col mr-2">
                            <div class="text-xs font-weight-bold text-danger text-uppercase mb-1">Sin Subir Notas (Pendientes)</div>
                            <div class="h4 mb-0 font-weight-bold text-danger"><?= number_format($total_sin_subir) ?></div>
                            <div class="small text-muted mt-1">Requieren atención/recordatorio</div>
                        </div>
                        <div class="col-auto">
                            <i class="fas fa-exclamation-circle fa-2x text-danger opacity-50"></i>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Barra de Filtros -->
    <div class="card shadow-sm border-0 mb-4" style="border-radius: 10px;">
        <div class="card-body p-3">
            <form method="GET" action="seguimiento_notas.php" id="formFiltros">
                <input type="hidden" name="page" value="1">
                <div class="row align-items-end">
                    <div class="col-md-3 mb-2 mb-md-0">
                        <label class="small font-weight-bold text-muted mb-1"><i class="fas fa-calendar mr-1"></i> Período Académico:</label>
                        <select name="id_periodo" class="form-control form-control-sm font-weight-bold" onchange="this.form.submit();">
                            <?php foreach ($lista_periodos as $lp): ?>
                                <option value="<?= $lp['id'] ?>" <?= $periodo_filtro === $lp['id'] ? 'selected' : '' ?>>
                                    <?= $h($lp['periodo']) ?><?= $lp['activo'] ? ' ★ Activo' : '' ?> (<?= number_format($lp['total_asig']) ?>)
                                </option>
                            <?php endforeach; ?>
                            <option value="all" <?= $periodo_filtro === 0 ? 'selected' : '' ?>>-- Todos los Períodos (Histórico) --</option>
                        </select>
                    </div>

                    <div class="col-md-3 mb-2 mb-md-0">
                        <label class="small font-weight-bold text-muted mb-1"><i class="fas fa-graduation-cap mr-1"></i> Carrera / PNF:</label>
                        <select name="id_carrera" class="form-control form-control-sm" onchange="this.form.submit();">
                            <option value="0" <?= $carrera_filtro === 0 ? 'selected' : '' ?>>Todas las Carreras</option>
                            <?php foreach ($lista_carreras as $lc): ?>
                                <option value="<?= (int)$lc['id_carrera'] ?>" <?= $carrera_filtro === (int)$lc['id_carrera'] ? 'selected' : '' ?>>
                                    <?= $h($lc['nombre_carrera']) ?>
                                </option>
                            <?php endforeach; ?>
                        </select>
                    </div>

                    <div class="col-md-2 mb-2 mb-md-0">
                        <label class="small font-weight-bold text-muted mb-1"><i class="fas fa-filter mr-1"></i> Estado Carga:</label>
                        <select name="estado" class="form-control form-control-sm" onchange="this.form.submit();">
                            <option value="todos" <?= $estado_filtro === 'todos' ? 'selected' : '' ?>>Todos los Estados</option>
                            <option value="subida" <?= $estado_filtro === 'subida' ? 'selected' : '' ?>>Con Notas Subidas</option>
                            <option value="parcial" <?= $estado_filtro === 'parcial' ? 'selected' : '' ?>>Carga Parcial</option>
                            <option value="sin_subir" <?= $estado_filtro === 'sin_subir' ? 'selected' : '' ?>>Sin Notas Subidas</option>
                        </select>
                    </div>

                    <div class="col-md-3 mb-2 mb-md-0">
                        <label class="small font-weight-bold text-muted mb-1"><i class="fas fa-search mr-1"></i> Buscar:</label>
                        <div class="input-group input-group-sm">
                            <input type="text" name="q" value="<?= $h($busqueda) ?>" class="form-control" placeholder="Docente, Cédula, Materia o Sección...">
                            <div class="input-group-append">
                                <button type="submit" class="btn btn-primary"><i class="fas fa-search"></i></button>
                            </div>
                        </div>
                    </div>

                    <div class="col-md-1 mb-2 mb-md-0">
                        <a href="seguimiento_notas.php" class="btn btn-sm btn-outline-secondary btn-block" title="Volver al período activo">
                            <i class="fas fa-redo-alt"></i>
                        </a>
                    </div>
                </div>
                <input type="hidden" name="limit" value="<?= $por_pagina ?>">
            </form>
        </div>
    </div>

    <!-- Tabla Principal de Seguimiento -->
    <div class="card shadow-sm border-0 mb-4" style="border-radius: 10px; overflow: hidden;">
        <div class="card-header bg-dark text-white py-3 d-flex justify-content-between align-items-center flex-wrap" style="gap:8px;">
            <h6 class="font-weight-bold mb-0">
                <i class="fas fa-list-alt mr-2 text-warning"></i> Reporte Institucional de Asignaciones y Calificaciones
            </h6>
            <div class="d-flex align-items-center" style="gap:10px;">
                <span class="badge badge-light font-weight-bold">
                    Mostrando <?= count($asignaciones) ?> de <?= number_format($total_asignaciones_filtradas) ?> registros (Pág. <?= $pagina ?>/<?= $total_paginas ?>)
                </span>
                <select class="form-control form-control-sm" style="width:auto;" onchange="window.location.href=this.value;">
                    <?php foreach ([25, 50, 100] as $lim): ?>
                        <option value="<?= $h($buildUrl(['limit' => $lim, 'page' => 1])) ?>" <?= $por_pagina === $lim ? 'selected' : '' ?>>
                            <?= $lim ?> / pág.
                        </option>
                    <?php endforeach; ?>
                </select>
            </div>
        </div>
        <div class="card-body p-0">
            <div class="table-responsive">
                <table class="table table-hover table-striped mb-0 text-center align-middle" id="tablaSeguimiento">
                    <thead class="bg-light">
                        <tr>
                            <th style="width: 16%;" class="text-left">Carrera</th>
                            <th style="width: 22%;" class="text-left">Docente / Profesor</th>
                            <th style="width: 22%;" class="text-left">Materia</th>
                            <th style="width: 10%;">Sección / Turno</th>
                            <th style="width: 8%;">Estudiantes</th>
                            <th style="width: 11%;">Estado de Carga</th>
                            <th style="width: 5%;">Trimestres</th>
                            <th style="width: 6%;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php if (empty($asignaciones)): ?>
                            <tr>
                                <td colspan="8" class="py-5 text-muted">
                                    <i class="fas fa-info-circle fa-2x mb-2 text-muted"></i>
                                    <p class="mb-0">No se encontraron asignaciones con los filtros seleccionados.</p>
                                </td>
                            </tr>
                        <?php else: ?>
                            <?php foreach ($asignaciones as $asig):
                                $tot_est = (int)$asig['total_estudiantes'];
                                $con_not = (int)$asig['estudiantes_con_notas'];
                                $slug = $asig['estado_slug'];
                                $t1 = (int)$asig['notas_t1'];
                                $t2 = (int)$asig['notas_t2'];
                                $t3 = (int)$asig['notas_t3'];
                                $turnoTxt = trim((string)($asig['turno'] ?? ''));
                                if ($turnoTxt === '') $turnoTxt = 'Diurno';
                            ?>
                                <tr>
                                    <!-- Carrera -->
                                    <td class="text-left">
                                        <span class="badge badge-light border text-dark font-weight-bold d-block text-truncate" title="<?= $h($asig['nombre_carrera']) ?>" style="max-width: 185px; font-size: 0.78rem;">
                                            <i class="fas fa-graduation-cap text-primary mr-1"></i><?= $h($asig['nombre_carrera']) ?>
                                        </span>
                                        <small class="text-muted"><?= $h($asig['nombre_periodo']) ?></small>
                                    </td>

                                    <!-- Docente -->
                                    <td class="text-left">
                                        <div class="d-flex align-items-center">
                                            <div class="bg-light border mr-2 d-flex align-items-center justify-content-center text-primary font-weight-bold" style="width: 34px; height: 34px; border-radius: 50%; min-width: 34px;">
                                                <i class="fas fa-user"></i>
                                            </div>
                                            <div>
                                                <div class="font-weight-bold text-dark small"><?= $h($asig['nombre_docente']) ?></div>
                                                <div class="small text-muted">C.I: <?= $h($asig['cedula_docente']) ?></div>
                                                <?php if (!empty($asig['email_docente'])): ?>
                                                    <div class="small text-muted" style="font-size: 0.72rem;"><?= $h($asig['email_docente']) ?></div>
                                                <?php endif; ?>
                                            </div>
                                        </div>
                                    </td>

                                    <!-- Materia -->
                                    <td class="text-left">
                                        <div class="font-weight-bold text-primary small"><?= $h($asig['nombre_materia']) ?></div>
                                        <div class="small text-muted">Código: <?= $h($asig['cod_materia']) ?></div>
                                        <span class="badge badge-light border" style="font-size: 0.72rem;"><?= $h($asig['nombre_trayecto'] ?: 'Trayecto') ?></span>
                                    </td>

                                    <!-- Sección / Turno -->
                                    <td>
                                        <strong class="text-dark d-block"><?= $h($asig['codigo_seccion']) ?></strong>
                                        <span class="badge badge-secondary" style="font-size: 0.72rem;"><?= $h($turnoTxt) ?></span>
                                    </td>

                                    <!-- Estudiantes -->
                                    <td>
                                        <span class="badge badge-info px-2 py-1" style="font-size: 0.82rem;">
                                            <i class="fas fa-users mr-1"></i> <?= $tot_est ?>
                                        </span>
                                    </td>

                                    <!-- Estado de Carga -->
                                    <td>
                                        <?php if ($slug === 'subida'): ?>
                                            <span class="badge badge-success px-2 py-2 d-block font-weight-bold shadow-sm">
                                                <i class="fas fa-check-circle mr-1"></i> SUBIDAS (<?= $con_not ?>/<?= $tot_est ?>)
                                            </span>
                                        <?php elseif ($slug === 'parcial'): ?>
                                            <span class="badge badge-warning text-dark px-2 py-2 d-block font-weight-bold shadow-sm">
                                                <i class="fas fa-clock mr-1"></i> PARCIAL (<?= $con_not ?>/<?= $tot_est ?>)
                                            </span>
                                        <?php else: ?>
                                            <span class="badge badge-danger px-2 py-2 d-block font-weight-bold shadow-sm">
                                                <i class="fas fa-times-circle mr-1"></i> PENDIENTE (0/<?= $tot_est ?>)
                                            </span>
                                        <?php endif; ?>
                                        <?php if (!empty($asig['ultima_fecha_carga'])): ?>
                                            <div class="small text-muted mt-1" style="font-size: 0.70rem;">
                                                <?= date('d/m/Y h:i A', strtotime((string)$asig['ultima_fecha_carga'])) ?>
                                            </div>
                                        <?php endif; ?>
                                    </td>

                                    <!-- Desglose Trimestres -->
                                    <td>
                                        <?php if ($t1 === 0 && $t2 === 0 && $t3 === 0 && !empty($asig['tiene_definitivas'])): ?>
                                            <span class="badge badge-primary px-2 py-1" style="font-size: 0.72rem;" title="Calificaciones cargadas directamente como definitivas (PNF)">Definitiva</span>
                                        <?php else: ?>
                                            <div class="d-flex justify-content-center" style="gap:3px;">
                                                <span class="badge <?= $t1 > 0 ? 'badge-success' : 'badge-light border text-muted' ?>" title="Trimestre 1: <?= $t1 ?> notas">T1</span>
                                                <span class="badge <?= $t2 > 0 ? 'badge-success' : 'badge-light border text-muted' ?>" title="Trimestre 2: <?= $t2 ?> notas">T2</span>
                                                <span class="badge <?= $t3 > 0 ? 'badge-success' : 'badge-light border text-muted' ?>" title="Trimestre 3: <?= $t3 ?> notas">T3</span>
                                            </div>
                                        <?php endif; ?>
                                    </td>

                                    <!-- Acciones -->
                                    <td>
                                        <div class="d-flex justify-content-center flex-wrap" style="gap:4px;">
                                            <button type="button" class="btn btn-sm btn-info btn-ver-notas-docente py-1 px-2 font-weight-bold shadow-sm"
                                                    data-docente="<?= (int)$asig['id_docente'] ?>"
                                                    data-materia="<?= (int)$asig['id_materia'] ?>"
                                                    data-seccion="<?= (int)$asig['id_seccion'] ?>"
                                                    title="Ver Calificaciones de la Sección">
                                                <i class="fas fa-eye"></i>
                                            </button>
                                            <?php if (!empty($asig['soporte_archivo'])): ?>
                                                <a href="../soportes/<?= $h($asig['soporte_archivo']) ?>" target="_blank" class="btn btn-sm btn-danger py-1 px-2 font-weight-bold" title="Ver Soporte Adjunto">
                                                    <i class="fas fa-file-pdf"></i>
                                                </a>
                                            <?php endif; ?>
                                            <form method="POST" action="mensajeria.php" class="d-inline m-0" target="_self">
                                                <input type="hidden" name="destinatario" value="<?= (int)$asig['id_docente'] ?>">
                                                <input type="hidden" name="asunto" value="Recordatorio de Calificaciones - <?= $h($asig['nombre_materia']) ?> (Sección <?= $h($asig['codigo_seccion']) ?>)">
                                                <input type="hidden" name="mensaje_cuerpo" value="Estimado(a) profesor(a) <?= $h($asig['nombre_docente']) ?>, Control de Estudios le recuerda la carga oportuna de notas para <?= $h($asig['nombre_materia']) ?> sección <?= $h($asig['codigo_seccion']) ?>. Saludos institucionales.">
                                                <button type="submit" class="btn btn-sm btn-outline-primary py-1 px-2 font-weight-bold" title="Enviar Mensaje a <?= $h($asig['nombre_docente']) ?>">
                                                    <i class="fas fa-envelope"></i>
                                                </button>
                                            </form>
                                        </div>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <?php if ($total_paginas > 1): ?>
            <div class="card-footer bg-white d-flex justify-content-between align-items-center flex-wrap py-2">
                <small class="text-muted">
                    Página <strong><?= $pagina ?></strong> de <strong><?= $total_paginas ?></strong> (<?= number_format($total_asignaciones_filtradas) ?> registros)
                </small>
                <nav aria-label="Paginación seguimiento">
                    <ul class="pagination pagination-sm mb-0">
                        <li class="page-item <?= $pagina <= 1 ? 'disabled' : '' ?>">
                            <a class="page-link" href="<?= $h($buildUrl(['page' => max(1, $pagina - 1)])) ?>">&laquo; Anterior</a>
                        </li>
                        <?php
                        $startP = max(1, $pagina - 2);
                        $endP = min($total_paginas, $pagina + 2);
                        for ($pNum = $startP; $pNum <= $endP; $pNum++):
                        ?>
                            <li class="page-item <?= $pNum === $pagina ? 'active' : '' ?>">
                                <a class="page-link" href="<?= $h($buildUrl(['page' => $pNum])) ?>"><?= $pNum ?></a>
                            </li>
                        <?php endfor; ?>
                        <li class="page-item <?= $pagina >= $total_paginas ? 'disabled' : '' ?>">
                            <a class="page-link" href="<?= $h($buildUrl(['page' => min($total_paginas, $pagina + 1)])) ?>">Siguiente &raquo;</a>
                        </li>
                    </ul>
                </nav>
            </div>
        <?php endif; ?>
    </div>
</div>

<!-- MODAL PARA VER DETALLE DE CALIFICACIONES DE LA SECCIÓN -->
<div class="modal fade" id="modalDetalleNotasDocente" tabindex="-1" role="dialog" aria-labelledby="modalDetalleNotasDocenteLabel" aria-hidden="true">
    <div class="modal-dialog modal-xl modal-dialog-centered" role="document">
        <div class="modal-content shadow-lg border-0" style="border-radius: 12px; overflow: hidden;">
            <div class="modal-header bg-dark text-white py-3 px-4 d-flex justify-content-between align-items-center">
                <h5 class="modal-title font-weight-bold mb-0" id="modalDetalleNotasDocenteLabel">
                    <i class="fas fa-clipboard-list text-warning mr-2"></i> Detalle de Calificaciones por Estudiante
                </h5>
                <button type="button" class="close text-white" data-dismiss="modal" aria-label="Cerrar">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body p-4" id="modalDetalleNotasDocenteBody">
                <div class="text-center py-5">
                    <div class="spinner-border text-primary" role="status"></div>
                    <p class="mt-2 text-muted">Cargando calificaciones...</p>
                </div>
            </div>
            <div class="modal-footer bg-light py-2 px-4">
                <button type="button" class="btn btn-secondary font-weight-bold" data-dismiss="modal">
                    <i class="fas fa-times mr-1"></i> Cerrar
                </button>
            </div>
        </div>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function() {
    document.addEventListener('click', function(e) {
        const btn = e.target.closest('.btn-ver-notas-docente');
        if (!btn) return;
        e.preventDefault();

        const docId = btn.getAttribute('data-docente');
        const matId = btn.getAttribute('data-materia');
        const secId = btn.getAttribute('data-seccion');
        const modalBody = document.getElementById('modalDetalleNotasDocenteBody');
        modalBody.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-primary" role="status"></div><p class="mt-2 text-muted">Cargando calificaciones...</p></div>';

        if (window.jQuery && jQuery('#modalDetalleNotasDocente').modal) {
            jQuery('#modalDetalleNotasDocente').modal('show');
        }

        fetch('ajax_detalle_notas_docente.php?id_docente=' + encodeURIComponent(docId) + '&id_materia=' + encodeURIComponent(matId) + '&id_seccion=' + encodeURIComponent(secId))
            .then(function(r) { return r.text(); })
            .then(function(html) { modalBody.innerHTML = html; })
            .catch(function(err) {
                modalBody.innerHTML = '<div class="alert alert-danger">Error al cargar datos: ' + err.message + '</div>';
            });
    });
});
</script>

<?php include("includes/footer.php"); ?>
