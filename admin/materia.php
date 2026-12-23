<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Gestión de Asignaturas";
include('../funciones/functions.php');

// Verificar permisos
$permiso_agregar = isset($_SESSION['user']['agregar_materia']) && $_SESSION['user']['agregar_materia'] == 1;
$permiso_editar = isset($_SESSION['user']['editar_materia']) && $_SESSION['user']['editar_materia'] == 1;

// LLAMAR A LA FUNCIÓN DE VISITA
visita();

// Función para obtener los trayectos desde la base de datos
function obtenerTrayectos($db) {
    $query = "SELECT id_trayecto, numero_trayecto, nombre_trayecto, descripcion 
              FROM trayectos 
              ORDER BY numero_trayecto";
    $result = $db->query($query);
    
    $trayectos = [];
    while ($row = $result->fetch_assoc()) {
        $trayectos[] = $row;
    }
    
    return $trayectos;
}

// Procesar formularios
if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    if (isset($_POST['guardar_materia'])) {
        $data = [
            'cod_materia' => $_POST['cod_materia'],
            'nombre_materia' => $_POST['nombre_materia'],
            'pnf_ptf' => strtoupper($_POST['pnf_ptf']),
            'duracion_periodo' => $_POST['duracion_periodo'],
            'creditos' => $_POST['creditos'],
            'activa' => isset($_POST['activa']) ? 1 : 0,
            'horas_teoricas' => $_POST['horas_teoricas'],
            'horas_practicas' => $_POST['horas_practicas'],
            'horas_laboratorio' => isset($_POST['horas_laboratorio']) ? $_POST['horas_laboratorio'] : 0,
            'horas_semanales' => isset($_POST['horas_semanales']) ? $_POST['horas_semanales'] : 0,
            'trayecto' => $_POST['trayecto'] // Este campo ahora guardará el numero_trayecto
        ];
        
        if (!empty($_POST['id_materia'])) {
            // Actualizar materia existente
            $id = $_POST['id_materia'];
            if (actualizarMateria($db, $id, $data)) {
                $_SESSION['mensaje'] = ['tipo' => 'success', 'texto' => 'Materia actualizada correctamente'];
            } else {
                $_SESSION['mensaje'] = ['tipo' => 'danger', 'texto' => 'Error al actualizar la materia'];
            }
        } else {
            // Crear nueva materia
            if (crearMateria($db, $data)) {
                $_SESSION['mensaje'] = ['tipo' => 'success', 'texto' => 'Materia creada correctamente'];
            } else {
                $_SESSION['mensaje'] = ['tipo' => 'danger', 'texto' => 'Error al crear la materia'];
            }
        }
        
        header("Location: materia.php");
        exit();
    }
    
    if (isset($_POST['deshabilitar_materia'])) {
        $id = $_POST['id_materia'];
        if (toggleMateria($db, $id)) {
            $_SESSION['mensaje'] = ['tipo' => 'success', 'texto' => 'Estado de la materia cambiado correctamente'];
        } else {
            $_SESSION['mensaje'] = ['tipo' => 'danger', 'texto' => 'Error al cambiar el estado de la materia'];
        }
        header("Location: materia.php");
        exit();
    }
}

// Helper null-safe para PHP 8+
$h = function ($v): string {
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES, 'UTF-8');
};

// Obtener lista de trayectos desde la base de datos
$trayectos = obtenerTrayectos($db);

// Catálogo de pensums/carreras con conteo de materias para el filtro
$pensums_filtro = [];
$resPen = $db->query("
    SELECT m.pensum_origen, COUNT(*) AS total_mat,
           MAX(COALESCE(
               CONVERT(p.descripcion USING utf8mb4),
               CONVERT(c.nombre_carrera USING utf8mb4),
               CONVERT(m.pensum_origen USING utf8mb4)
           )) AS nombre_pensum
    FROM materias m
    LEFT JOIN pnf_pensum p ON CONVERT(p.pensum USING utf8mb4) = CONVERT(m.pensum_origen USING utf8mb4)
    LEFT JOIN carreras c ON CONVERT(c.cod_pensum USING utf8mb4) = CONVERT(m.pensum_origen USING utf8mb4)
    WHERE m.pensum_origen IS NOT NULL AND m.pensum_origen != ''
    GROUP BY m.pensum_origen
    ORDER BY m.pensum_origen ASC
");
if ($resPen) {
    while ($rp = $resPen->fetch_assoc()) {
        $pensums_filtro[] = $rp;
    }
}

// Parámetros de filtro y paginación server-side
$f_q        = trim((string)($_GET['q'] ?? ''));
$f_pensum   = trim((string)($_GET['pensum'] ?? ''));
$f_tipo_cur = trim((string)($_GET['tipo_cur'] ?? 'todas')); // todas | R | modulos
$f_pnf      = trim((string)($_GET['pnf'] ?? ''));
$f_trayecto = isset($_GET['trayecto']) && $_GET['trayecto'] !== '' ? (int)$_GET['trayecto'] : -1;
$f_estado   = trim((string)($_GET['estado'] ?? 'todas')); // todas | 1 | 0
$por_pagina = isset($_GET['limit']) ? (int)$_GET['limit'] : 50;
if (!in_array($por_pagina, [25, 50, 100], true)) {
    $por_pagina = 50;
}
$pagina = max(1, (int)($_GET['page'] ?? 1));

$where = [];
if ($f_q !== '') {
    $qEsc = $db->real_escape_string($f_q);
    $where[] = "(cod_materia LIKE '%{$qEsc}%' OR nombre_materia LIKE '%{$qEsc}%' OR pensum_origen LIKE '%{$qEsc}%')";
}
if ($f_pensum !== '') {
    $pEsc = $db->real_escape_string($f_pensum);
    $where[] = "pensum_origen = '{$pEsc}'";
}
if ($f_tipo_cur === 'R') {
    $where[] = "nota_pnf = 'R'";
} elseif ($f_tipo_cur === 'modulos') {
    $where[] = "nota_pnf IN ('1', '2', '3')";
}
if ($f_pnf === 'PNF' || $f_pnf === 'PTF') {
    $pnfEsc = $db->real_escape_string($f_pnf);
    $where[] = "pnf_ptf = '{$pnfEsc}'";
}
if ($f_trayecto >= 0) {
    $where[] = "trayecto = {$f_trayecto}";
}
if ($f_estado === '1' || $f_estado === '0') {
    $where[] = "activa = " . (int)$f_estado;
}

$where_sql = !empty($where) ? ("WHERE " . implode(" AND ", $where)) : "";

// Conteo total filtrado (ultra-rápido)
$total_materias = 0;
$resCnt = $db->query("SELECT COUNT(*) AS c FROM materias {$where_sql}");
if ($resCnt && $rc = $resCnt->fetch_assoc()) {
    $total_materias = (int)$rc['c'];
}

$total_paginas = max(1, (int)ceil($total_materias / $por_pagina));
if ($pagina > $total_paginas) {
    $pagina = $total_paginas;
}
$offset = ($pagina - 1) * $por_pagina;

// Consulta paginada (solo los registros visibles de la página actual)
$materias = [];
$resMat = $db->query("
    SELECT *
    FROM materias
    {$where_sql}
    ORDER BY pensum_origen ASC, trayecto ASC, (nota_pnf = 'R') DESC, cod_materia ASC
    LIMIT {$por_pagina} OFFSET {$offset}
");
if ($resMat) {
    while ($rm = $resMat->fetch_assoc()) {
        $materias[] = $rm;
    }
}

$buildMatUrl = function (array $overrides = []) use ($f_q, $f_pensum, $f_tipo_cur, $f_pnf, $f_trayecto, $f_estado, $por_pagina, $pagina): string {
    $params = [
        'q'        => $f_q,
        'pensum'   => $f_pensum,
        'tipo_cur' => $f_tipo_cur,
        'pnf'      => $f_pnf,
        'trayecto' => $f_trayecto >= 0 ? (string)$f_trayecto : '',
        'estado'   => $f_estado,
        'limit'    => $por_pagina,
        'page'     => $pagina,
    ];
    foreach ($overrides as $k => $v) {
        $params[$k] = $v;
    }
    return 'materia.php?' . http_build_query($params) . '#listado-asignaturas';
};

include("includes/head.php");
?>

<div class="container-fluid">
    <?php if (isset($_SESSION['mensaje'])): ?>
        <div class="alert alert-<?= $_SESSION['mensaje']['tipo'] ?> alert-dismissible fade show mt-3">
            <?= $_SESSION['mensaje']['texto'] ?>
            <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                <span aria-hidden="true">&times;</span>
            </button>
        </div>
        <?php unset($_SESSION['mensaje']); ?>
    <?php endif; ?>

    <div class="row">
        <div class="col-md-12">
            <h1 class="mt-4">Gestión de Asignaturas</h1>
            
            <!-- Formulario de Materias -->
            <?php if (tienePermiso('agregar_materia')): ?>
            <div class="card mt-4">
                <div class="card-header">
                    <h5>Agregar Nueva Materia</h5>
                </div>
                <div class="card-body">
                    <form method="POST" action="materia.php">
                        <input type="hidden" name="id_materia" value="">
                        
                        <div class="form-row">
                            <div class="form-group col-md-2">
                                <label for="cod_materia">Código de Materia</label>
                                <input type="text" class="form-control" id="cod_materia" name="cod_materia" required>
                            </div>
                            
                            <div class="form-group col-md-6">
                                <label for="nombre_materia">Nombre de Materia</label>
                                <input type="text" class="form-control" id="nombre_materia" name="nombre_materia" required>
                            </div>
                            
                            <div class="form-group col-md-2">
                                <label for="pnf_ptf">PNF/PTF</label>
                                <select class="form-control" id="pnf_ptf" name="pnf_ptf" required>
                                    <option value="">Seleccione...</option>
                                    <option value="PNF">PNF</option>
                                    <option value="PTF">PTF</option>
                                </select>
                            </div>
                            
                            <div class="form-group col-md-2">
                                <label for="creditos">Créditos</label>
                                <input type="number" class="form-control" id="creditos" name="creditos" min="0" value="1" required>
                            </div>
                        </div>
                        
                        <div class="form-row">
                            <div class="form-group col-md-2">
                                <label for="activa">Estado</label>
                                <div class="custom-control custom-switch mt-2">
                                    <input type="checkbox" class="custom-control-input" id="activa" name="activa" checked>
                                    <label class="custom-control-label" for="activa">Activa</label>
                                </div>
                            </div>
                            
                            <div class="form-group col-md-3">
                                <label for="horas_teoricas">Horas Teóricas</label>
                                <input type="number" class="form-control" id="horas_teoricas" name="horas_teoricas" min="0" value="0" required>
                            </div>
                            
                            <div class="form-group col-md-3">
                                <label for="horas_practicas">Horas Prácticas</label>
                                <input type="number" class="form-control" id="horas_practicas" name="horas_practicas" min="0" value="0" required>
                            </div>

                            <div class="form-group col-md-3">
                                <label for="duracion_periodo">Duración en Periodos</label>
                                <select class="form-control" id="duracion_periodo" name="duracion_periodo" required>
                                    <option value="1">1 periodo</option>
                                    <option value="2">2 periodos</option>
                                    <option value="3">3 periodos</option>
                                </select>
                            </div>

                            <div class="form-group col-md-2">
                                <label for="trayecto">Trayecto</label>
                                <select class="form-control" id="trayecto" name="trayecto" required>
                                    <option value="">Seleccione...</option>
                                    <?php foreach ($trayectos as $trayecto): ?>
                                        <option value="<?= (int)$trayecto['numero_trayecto'] ?>">
                                            Trayecto <?= (int)$trayecto['numero_trayecto'] ?> - <?= $h($trayecto['nombre_trayecto']) ?>
                                        </option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                        </div>

                        <div class="form-row">
                            <div class="form-group col-md-3">
                                <label for="horas_laboratorio">Horas Laboratorio</label>
                                <input type="number" class="form-control" id="horas_laboratorio" name="horas_laboratorio" min="0" value="0">
                            </div>

                            <div class="form-group col-md-3">
                                <label for="horas_semanales">Horas Semanales</label>
                                <input type="number" class="form-control" id="horas_semanales" name="horas_semanales" min="0" value="0">
                            </div>
                        </div>
                        
                        <button type="submit" name="guardar_materia" class="btn btn-primary">
                            Guardar Materia
                        </button>
                    </form>
                </div>
            </div>
            <?php endif; ?>
            
            <!-- Lista de Materias Optimizada y Filtrada -->
            <div class="card mt-4 shadow-sm" id="listado-asignaturas">
                <div class="card-header bg-dark text-white d-flex justify-content-between align-items-center flex-wrap" style="gap:8px;">
                    <h5 class="mb-0"><i class="fas fa-book mr-2"></i>Listado de Asignaturas</h5>
                    <div class="d-flex align-items-center" style="gap:8px;">
                        <span class="badge badge-light px-2 py-1">
                            Mostrando <?= count($materias) ?> de <?= number_format($total_materias) ?> (Pág. <?= $pagina ?>/<?= $total_paginas ?>)
                        </span>
                        <select class="form-control form-control-sm" style="width:auto;" onchange="window.location.href=this.value;">
                            <?php foreach ([25, 50, 100] as $lim): ?>
                                <option value="<?= $h($buildMatUrl(['limit' => $lim, 'page' => 1])) ?>" <?= $por_pagina === $lim ? 'selected' : '' ?>>
                                    <?= $lim ?> / pág.
                                </option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                </div>
                <div class="card-body">
                    <!-- Barra de Filtros Server-Side -->
                    <form method="GET" action="materia.php#listado-asignaturas" class="bg-light border rounded p-3 mb-3">
                        <input type="hidden" name="limit" value="<?= $por_pagina ?>">
                        <input type="hidden" name="page" value="1">
                        <div class="form-row align-items-end">
                            <div class="col-md-3 mb-2">
                                <label class="small font-weight-bold mb-1">Buscar código o nombre:</label>
                                <input type="text" name="q" value="<?= $h($f_q) ?>" class="form-control form-control-sm" placeholder="Ej: I1MAT, Matemática...">
                            </div>
                            <div class="col-md-3 mb-2">
                                <label class="small font-weight-bold mb-1">Pensum / Carrera:</label>
                                <select name="pensum" class="form-control form-control-sm" onchange="this.form.submit()">
                                    <option value="">Todos los pensums</option>
                                    <?php foreach ($pensums_filtro as $pf): ?>
                                        <option value="<?= $h($pf['pensum_origen']) ?>" <?= $f_pensum === $pf['pensum_origen'] ? 'selected' : '' ?>>
                                            <?= $h($pf['pensum_origen']) ?> — <?= $h($pf['nombre_pensum']) ?> (<?= (int)$pf['total_mat'] ?>)
                                        </option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                            <div class="col-md-2 mb-2">
                                <label class="small font-weight-bold mb-1">Tipo Curricular:</label>
                                <select name="tipo_cur" class="form-control form-control-sm" onchange="this.form.submit()">
                                    <option value="todas" <?= $f_tipo_cur === 'todas' ? 'selected' : '' ?>>Todas</option>
                                    <option value="R" <?= $f_tipo_cur === 'R' ? 'selected' : '' ?>>Solo Curriculares (R)</option>
                                    <option value="modulos" <?= $f_tipo_cur === 'modulos' ? 'selected' : '' ?>>Solo Módulos (1/2/3)</option>
                                </select>
                            </div>
                            <div class="col-md-2 mb-2">
                                <label class="small font-weight-bold mb-1">Trayecto:</label>
                                <select name="trayecto" class="form-control form-control-sm" onchange="this.form.submit()">
                                    <option value="">Todos</option>
                                    <?php foreach ($trayectos as $tr): ?>
                                        <option value="<?= (int)$tr['numero_trayecto'] ?>" <?= $f_trayecto === (int)$tr['numero_trayecto'] ? 'selected' : '' ?>>
                                            Trayecto <?= (int)$tr['numero_trayecto'] ?>
                                        </option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                            <div class="col-md-1 mb-2">
                                <label class="small font-weight-bold mb-1">Estado:</label>
                                <select name="estado" class="form-control form-control-sm" onchange="this.form.submit()">
                                    <option value="todas" <?= $f_estado === 'todas' ? 'selected' : '' ?>>Todas</option>
                                    <option value="1" <?= $f_estado === '1' ? 'selected' : '' ?>>Activas</option>
                                    <option value="0" <?= $f_estado === '0' ? 'selected' : '' ?>>Inactivas</option>
                                </select>
                            </div>
                            <div class="col-md-1 mb-2 d-flex" style="gap:4px;">
                                <button type="submit" class="btn btn-primary btn-sm flex-fill" title="Buscar"><i class="fas fa-search"></i></button>
                                <a href="materia.php#listado-asignaturas" class="btn btn-outline-secondary btn-sm" title="Limpiar filtros"><i class="fas fa-times"></i></a>
                            </div>
                        </div>
                    </form>

                    <div class="table-responsive">
                        <table class="table table-striped table-hover table-sm align-middle">
                            <thead class="thead-dark">
                                <tr>
                                    <th>Código</th>
                                    <th>Nombre</th>
                                    <th>Tipo/Duración</th>
                                    <th>Créditos</th>
                                    <th>Horas T/P/L/S</th>
                                    <th>Trayecto</th>
                                    <th>Estado</th>
                                    <?php if ($permiso_editar): ?>
                                        <th>Acciones</th>
                                    <?php endif; ?>
                                </tr>
                            </thead>
                            <tbody>
                                <?php 
                                $trayectos_por_numero = [];
                                foreach ($trayectos as $trayecto) {
                                    $trayectos_por_numero[$trayecto['numero_trayecto']] = $trayecto;
                                }

                                if (empty($materias)): ?>
                                    <tr>
                                        <td colspan="<?= $permiso_editar ? 8 : 7 ?>" class="text-center text-muted py-4">
                                            No se encontraron asignaturas con los filtros seleccionados.
                                        </td>
                                    </tr>
                                <?php endif;

                                foreach ($materias as $materia): 
                                    $trayecto_info = isset($materia['trayecto']) && isset($trayectos_por_numero[$materia['trayecto']]) 
                                        ? $trayectos_por_numero[$materia['trayecto']] 
                                        : null;
                                ?>
                                    <tr>
                                        <td class="text-nowrap">
                                            <strong><?= $h($materia['cod_materia']) ?></strong>
                                            <?php if (!empty($materia['pensum_origen'])): ?>
                                                <span class="badge badge-light border ml-1"><?= $h($materia['pensum_origen']) ?></span>
                                            <?php endif; ?>
                                            <?php if (($materia['nota_pnf'] ?? '') === 'R'): ?>
                                                <span class="badge badge-info ml-1" title="Materia curricular definitiva">R</span>
                                            <?php endif; ?>
                                        </td>
                                        <td><?= $h($materia['nombre_materia']) ?></td>
                                        <td class="text-nowrap">
                                            <?= !empty($materia['pnf_ptf']) ? $h($materia['pnf_ptf']) : 'PNF' ?>
                                            <br>
                                            <small class="text-muted">(<?= isset($materia['duracion_periodo']) ? (int)$materia['duracion_periodo'] . ' per.' : '1 per.' ?>)</small>
                                        </td>
                                        <td><?= (int)($materia['creditos'] ?? 0) ?></td>
                                        <td class="text-nowrap small"><?= (int)($materia['horas_teoricas'] ?? 0) ?> / <?= (int)($materia['horas_practicas'] ?? 0) ?> / <?= (int)($materia['horas_laboratorio'] ?? 0) ?> / <?= (int)($materia['horas_semanales'] ?? 0) ?></td>
                                        <td class="text-nowrap">
                                            <?php if ($trayecto_info): ?>
                                                Trayecto <?= (int)$trayecto_info['numero_trayecto'] ?><br>
                                                <small class="text-muted"><?= $h($trayecto_info['nombre_trayecto']) ?></small>
                                            <?php else: ?>
                                                <span class="text-muted">Trayecto <?= (int)($materia['trayecto'] ?? 0) ?></span>
                                            <?php endif; ?>
                                        </td>
                                        <td>
                                            <span class="badge badge-<?= !empty($materia['activa']) ? 'success' : 'danger' ?>">
                                                <?= !empty($materia['activa']) ? 'Activa' : 'Inactiva' ?>
                                            </span>
                                        </td>
                                        <?php if (tienePermiso('editar_materia')): ?>
                                            <td class="text-nowrap">
                                                <button type="button" class="btn btn-sm btn-warning" 
                                                        data-toggle="modal" data-target="#modalEditar" 
                                                        data-id="<?= (int)$materia['id_materia'] ?>" 
                                                        data-codigo="<?= $h($materia['cod_materia']) ?>" 
                                                        data-nombre="<?= $h($materia['nombre_materia']) ?>" 
                                                        data-pnf="<?= $h($materia['pnf_ptf'] ?? 'PNF') ?>" 
                                                        data-creditos="<?= (int)($materia['creditos'] ?? 0) ?>" 
                                                        data-activa="<?= !empty($materia['activa']) ? '1' : '0' ?>" 
                                                        data-teoricas="<?= (int)($materia['horas_teoricas'] ?? 0) ?>" 
                                                        data-practicas="<?= (int)($materia['horas_practicas'] ?? 0) ?>" 
                                                        data-laboratorio="<?= (int)($materia['horas_laboratorio'] ?? 0) ?>" 
                                                        data-semanales="<?= (int)($materia['horas_semanales'] ?? 0) ?>" 
                                                        data-duracion="<?= (int)($materia['duracion_periodo'] ?? 1) ?>" 
                                                        data-trayecto="<?= $h($materia['trayecto'] ?? '') ?>">
                                                    <i class="fas fa-edit"></i> Editar
                                                </button>
                                                
                                                <a href="carrera_materias.php?id_materia=<?= (int)$materia['id_materia'] ?>" 
                                                   class="btn btn-sm btn-info" title="Relacionar con Carrera (versión/año)">
                                                    <i class="fas fa-link"></i> Relacionar
                                                </a>

                                                <button type="button" class="btn btn-sm btn-<?= !empty($materia['activa']) ? 'danger' : 'success' ?>" 
                                                        data-toggle="modal" data-target="#modalDeshabilitar" 
                                                        data-id="<?= (int)$materia['id_materia'] ?>" 
                                                        data-nombre="<?= $h($materia['nombre_materia']) ?>" 
                                                        data-estado="<?= !empty($materia['activa']) ? 'activa' : 'inactiva' ?>">
                                                    <i class="fas fa-<?= !empty($materia['activa']) ? 'times' : 'check' ?>"></i> 
                                                    <?= !empty($materia['activa']) ? 'Deshabilitar' : 'Habilitar' ?>
                                                </button>
                                            </td>
                                        <?php endif; ?>
                                    </tr>
                                <?php endforeach; ?>
                            </tbody>
                        </table>
                    </div>

                    <?php if ($total_paginas > 1): ?>
                        <div class="d-flex justify-content-between align-items-center flex-wrap mt-3">
                            <small class="text-muted">
                                Página <strong><?= $pagina ?></strong> de <strong><?= $total_paginas ?></strong> (<?= number_format($total_materias) ?> asignaturas)
                            </small>
                            <nav aria-label="Paginación asignaturas">
                                <ul class="pagination pagination-sm mb-0">
                                    <li class="page-item <?= $pagina <= 1 ? 'disabled' : '' ?>">
                                        <a class="page-link" href="<?= $h($buildMatUrl(['page' => max(1, $pagina - 1)])) ?>">&laquo; Anterior</a>
                                    </li>
                                    <?php
                                    $pIni = max(1, $pagina - 2);
                                    $pFin = min($total_paginas, $pagina + 2);
                                    for ($pN = $pIni; $pN <= $pFin; $pN++):
                                    ?>
                                        <li class="page-item <?= $pN === $pagina ? 'active' : '' ?>">
                                            <a class="page-link" href="<?= $h($buildMatUrl(['page' => $pN])) ?>"><?= $pN ?></a>
                                        </li>
                                    <?php endfor; ?>
                                    <li class="page-item <?= $pagina >= $total_paginas ? 'disabled' : '' ?>">
                                        <a class="page-link" href="<?= $h($buildMatUrl(['page' => min($total_paginas, $pagina + 1)])) ?>">Siguiente &raquo;</a>
                                    </li>
                                </ul>
                            </nav>
                        </div>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </div>
</div>

<!-- Modal de Edición -->
<?php if ($permiso_editar): ?>
<div class="modal fade" id="modalEditar" tabindex="-1" role="dialog" aria-labelledby="modalEditarLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" id="modalEditarLabel">Editar Materia</h5>
                <button type="button" class="close" data-dismiss="modal" aria-label="Close">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <form method="POST" action="materia.php">
                <div class="modal-body">
                    <input type="hidden" name="id_materia" id="edit-id-materia">
                    
                    <div class="form-row">
                        <div class="form-group col-md-2">
                            <label for="edit-cod_materia">Código de Materia</label>
                            <input type="text" class="form-control" id="edit-cod_materia" name="cod_materia" required>
                        </div>
                        
                        <div class="form-group col-md-6">
                            <label for="edit-nombre_materia">Nombre de Materia</label>
                            <input type="text" class="form-control" id="edit-nombre_materia" name="nombre_materia" required>
                        </div>
                        
                        <div class="form-group col-md-2">
                            <label for="edit-pnf_ptf">PNF/PTF</label>
                            <select class="form-control" id="edit-pnf_ptf" name="pnf_ptf" required>
                                <option value="">Seleccione...</option>
                                <option value="PNF">PNF</option>
                                <option value="PTF">PTF</option>
                            </select>
                        </div>
                        
                        <div class="form-group col-md-2">
                            <label for="edit-creditos">Créditos</label>
                            <input type="number" class="form-control" id="edit-creditos" name="creditos" min="0" required>
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group col-md-2">
                            <label for="edit-activa">Estado</label>
                            <div class="custom-control custom-switch mt-2">
                                <input type="checkbox" class="custom-control-input" id="edit-activa" name="activa">
                                <label class="custom-control-label" for="edit-activa">Activa</label>
                            </div>
                        </div>
                        
                        <div class="form-group col-md-3">
                            <label for="edit-horas_teoricas">Horas Teóricas</label>
                            <input type="number" class="form-control" id="edit-horas_teoricas" name="horas_teoricas" min="0" required>
                        </div>
                        
                        <div class="form-group col-md-3">
                            <label for="edit-horas_practicas">Horas Prácticas</label>
                            <input type="number" class="form-control" id="edit-horas_practicas" name="horas_practicas" min="0" required>
                        </div>

                        <div class="form-group col-md-3">
                            <label for="edit-duracion_periodo">Duración en Periodos</label>
                            <select class="form-control" id="edit-duracion_periodo" name="duracion_periodo" required>
                                <option value="1">1 periodo</option>
                                <option value="2">2 periodos</option>
                                <option value="3">3 periodos</option>
                                <option value="4">4 periodos</option>
                                <option value="5">5 periodos</option>
                            </select>
                        </div>

                        <div class="form-group col-md-2">
                            <label for="edit-trayecto">Trayecto</label>
                            <select class="form-control" id="edit-trayecto" name="trayecto" required>
                                <option value="">Seleccione...</option>
                                <?php foreach ($trayectos as $trayecto): ?>
                                    <option value="<?= $trayecto['numero_trayecto'] ?>">
                                        Trayecto <?= $trayecto['numero_trayecto'] ?> - <?= $trayecto['nombre_trayecto'] ?>
                                    </option>
                                <?php endforeach; ?>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group col-md-3">
                            <label for="edit-horas_laboratorio">Horas Laboratorio</label>
                            <input type="number" class="form-control" id="edit-horas_laboratorio" name="horas_laboratorio" min="0">
                        </div>

                        <div class="form-group col-md-3">
                            <label for="edit-horas_semanales">Horas Semanales</label>
                            <input type="number" class="form-control" id="edit-horas_semanales" name="horas_semanales" min="0">
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                    <button type="submit" name="guardar_materia" class="btn btn-primary">Guardar Cambios</button>
                </div>
            </form>
        </div>
    </div>
</div>

<!-- Modal de Confirmación para Deshabilitar/Habilitar -->
<div class="modal fade" id="modalDeshabilitar" tabindex="-1" role="dialog" aria-labelledby="modalDeshabilitarLabel" aria-hidden="true">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" id="modalDeshabilitarLabel">Confirmar Cambio de Estado</h5>
                <button type="button" class="close" data-dismiss="modal" aria-label="Close">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="modal-body">
                <p id="modal-mensaje">¿Está seguro que desea cambiar el estado de esta materia?</p>
            </div>
            <div class="modal-footer">
                <form method="POST" action="materia.php" id="formDeshabilitar">
                    <input type="hidden" name="id_materia" id="modal-id-materia">
                    <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                    <button type="submit" name="deshabilitar_materia" class="btn btn-primary">Confirmar</button>
                </form>
            </div>
        </div>
    </div>
</div>
<?php endif; ?>

<script>
$(document).ready(function() {
    // Script para el modal de edición
    $('#modalEditar').on('show.bs.modal', function (event) {
        var button = $(event.relatedTarget);
        var id = button.data('id');
        var codigo = button.data('codigo');
        var nombre = button.data('nombre');
        var pnf = button.data('pnf');
        var creditos = button.data('creditos');
        var activa = button.data('activa');
        var teoricas = button.data('teoricas');
        var practicas = button.data('practicas');
        var laboratorio = button.data('laboratorio');
        var semanales = button.data('semanales');
        var duracion = button.data('duracion');
        var trayecto = button.data('trayecto');
        
        var modal = $(this);
        modal.find('#edit-id-materia').val(id);
        modal.find('#edit-cod_materia').val(codigo);
        modal.find('#edit-nombre_materia').val(nombre);
        modal.find('#edit-pnf_ptf').val(pnf);
        modal.find('#edit-creditos').val(creditos);
        modal.find('#edit-horas_teoricas').val(teoricas);
        modal.find('#edit-horas_practicas').val(practicas);
        modal.find('#edit-horas_laboratorio').val(laboratorio);
        modal.find('#edit-horas_semanales').val(semanales);
        modal.find('#edit-duracion_periodo').val(duracion);
        modal.find('#edit-trayecto').val(trayecto || '');
        
        if (activa == '1') {
            modal.find('#edit-activa').prop('checked', true);
        } else {
            modal.find('#edit-activa').prop('checked', false);
        }
    });

    // Script para el modal de deshabilitar
    $('#modalDeshabilitar').on('show.bs.modal', function (event) {
        var button = $(event.relatedTarget);
        var id = button.data('id');
        var nombre = button.data('nombre');
        var estado = button.data('estado');
        
        var modal = $(this);
        modal.find('#modal-mensaje').text('¿Está seguro que desea ' + (estado === 'activa' ? 'deshabilitar' : 'habilitar') + 
                                   ' la materia "' + nombre + '"?');
        modal.find('#modal-id-materia').val(id);
    });
});
</script>

<?php include("includes/footer.php"); ?>