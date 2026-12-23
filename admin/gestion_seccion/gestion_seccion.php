<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Gestión de Secciones";
require_once(__DIR__ . '/../../funciones/functions.php');

cargarPermisosUsuario();
verificarPermiso('secciones');
visita();

// Obtener períodos con conteo de secciones (solo los que tienen secciones o están activos), ordenados del más reciente al más antiguo
$periodos = [];
$periodo_activo_id = 0;
$total_secciones_global = 0;
$resPer = $db->query("
    SELECT p.id_periodo, p.nombre_periodo, p.activo, COUNT(s.id_seccion) AS total_secciones
    FROM periodos_academicos p
    LEFT JOIN secciones s ON s.id_periodo = p.id_periodo
    GROUP BY p.id_periodo, p.nombre_periodo, p.activo
    HAVING total_secciones > 0 OR p.activo = 1
    ORDER BY p.activo DESC, p.nombre_periodo DESC
");
if ($resPer) {
    while ($rowP = $resPer->fetch_assoc()) {
        $rowP['id_periodo'] = (int)$rowP['id_periodo'];
        $rowP['activo'] = (int)$rowP['activo'];
        $rowP['total_secciones'] = (int)$rowP['total_secciones'];
        $total_secciones_global += $rowP['total_secciones'];
        if ($rowP['activo'] === 1 && $periodo_activo_id === 0) {
            $periodo_activo_id = $rowP['id_periodo'];
        }
        $periodos[] = $rowP;
    }
}

// Default inteligente: si no se pasa ?periodo=, abrir directamente en el período activo
if (isset($_GET['periodo'])) {
    $periodo_seleccionado = ($_GET['periodo'] === 'all' || $_GET['periodo'] === '0') ? 0 : (int)$_GET['periodo'];
} else {
    $periodo_seleccionado = $periodo_activo_id;
}

// Períodos rápidos (activo + 4 más recientes)
$periodos_rapidos = array_slice($periodos, 0, 5);

// Obtener secciones del período seleccionado
$secciones = obtenerListadoSecciones($db, $periodo_seleccionado);

// Extraer carreras y trayectos únicos presentes para los filtros instantáneos
$carreras_filtro = [];
$trayectos_filtro = [];
foreach ($secciones as $secTmp) {
    if (!empty($secTmp['nombre_carrera'])) {
        $carreras_filtro[$secTmp['nombre_carrera']] = true;
    }
    if (isset($secTmp['numero_trayecto'])) {
        $trayectos_filtro[(int)$secTmp['numero_trayecto']] = true;
    }
}
ksort($carreras_filtro);
ksort($trayectos_filtro);

// Nombre del período seleccionado para mostrar en la cabecera
$nombre_periodo_actual = 'Todos los períodos';
foreach ($periodos as $pItem) {
    if ($pItem['id_periodo'] === $periodo_seleccionado) {
        $nombre_periodo_actual = $pItem['nombre_periodo'] . ($pItem['activo'] ? ' (ACTIVO)' : '');
        break;
    }
}

include(__DIR__ . '/../includes/head.php');
?>

<style>
.table-actions{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center}
.table-actions form{display:inline-flex;margin:0}
.table-actions .btn{min-width:2.3rem}
.periodo-toolbar{background:#f8f9fc;border:1px solid #e3e6f0;border-radius:.45rem;padding:.75rem 1rem}
.periodo-chips{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center}
.periodo-chip{display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .65rem;border-radius:999px;font-size:.82rem;font-weight:600;border:1px solid #d1d3e2;background:#fff;color:#4e5568;text-decoration:none!important;transition:all .15s ease}
.periodo-chip:hover{border-color:#4e73df;color:#4e73df;background:#eef2ff}
.periodo-chip.active{background:#4e73df;border-color:#4e73df;color:#fff;box-shadow:0 2px 6px rgba(78,115,223,.3)}
.periodo-chip.chip-activo:not(.active){border-color:#1cc88a;color:#13855c;background:#eafaf4}
.periodo-chip .chip-count{font-size:.72rem;padding:.1rem .4rem;border-radius:999px;background:rgba(0,0,0,.08)}
.periodo-chip.active .chip-count{background:rgba(255,255,255,.22);color:#fff}
.dot-activo{width:7px;height:7px;border-radius:50%;background:#1cc88a;display:inline-block}
.periodo-chip.active .dot-activo{background:#a7f3d0}
@media(max-width:767.98px){.table thead th,.table tbody td{padding:.5rem .6rem;font-size:.86rem}}
</style>

<div class="container-fluid">
    <?php 
    if (isset($_SESSION['error'])) { mostrarError($_SESSION['error']); unset($_SESSION['error']); }
    if (isset($_SESSION['success'])) { mostrarExito($_SESSION['success']); unset($_SESSION['success']); }
    if (isset($_SESSION['warning'])) { mostrarAdvertencia($_SESSION['warning']); unset($_SESSION['warning']); }
    ?>
    
    <div class="d-flex justify-content-between align-items-center flex-wrap mb-3">
        <div>
            <h1 class="h3 mb-0 text-gray-800">Gestión de Secciones</h1>
            <small class="text-muted">Período visible: <strong><?= htmlspecialchars($nombre_periodo_actual) ?></strong></small>
        </div>
        <div class="d-flex align-items-center" style="gap:.4rem">
            <?php if (tienePermiso('admin')): ?>
                <a href="../aprobar_secciones.php" class="btn btn-outline-info btn-sm">
                    <i class="fas fa-check-circle mr-1"></i>Secciones Pendientes
                </a>
            <?php endif; ?>
            <a href="crear_seccion.php" class="btn btn-success btn-sm">
                <i class="fas fa-plus-circle mr-1"></i>Nueva Sección
            </a>
        </div>
    </div>

    <!-- Barra moderna de filtros por período y búsqueda rápida -->
    <div class="periodo-toolbar mb-3 shadow-sm">
        <div class="d-flex justify-content-between align-items-center flex-wrap" style="gap:.65rem">
            <!-- Accesos rápidos de períodos -->
            <div class="periodo-chips">
                <span class="small font-weight-bold text-uppercase text-muted mr-1"><i class="fas fa-calendar-alt mr-1"></i>Período:</span>
                <?php foreach ($periodos_rapidos as $pr): ?>
                    <?php $esSel = ($periodo_seleccionado === $pr['id_periodo']); ?>
                    <a href="gestion_seccion.php?periodo=<?= $pr['id_periodo'] ?>"
                       class="periodo-chip <?= $esSel ? 'active' : '' ?> <?= $pr['activo'] ? 'chip-activo' : '' ?>"
                       title="<?= $pr['activo'] ? 'Período activo actual' : 'Ver secciones de ' . htmlspecialchars($pr['nombre_periodo']) ?>">
                        <?php if ($pr['activo']): ?><span class="dot-activo"></span><?php endif; ?>
                        <?= htmlspecialchars($pr['nombre_periodo']) ?>
                        <span class="chip-count"><?= $pr['total_secciones'] ?></span>
                    </a>
                <?php endforeach; ?>
                <a href="gestion_seccion.php?periodo=all"
                   class="periodo-chip <?= $periodo_seleccionado === 0 ? 'active' : '' ?>">
                    Todos <span class="chip-count"><?= number_format($total_secciones_global) ?></span>
                </a>
            </div>

            <!-- Selector completo para períodos históricos -->
            <form method="get" class="form-inline m-0">
                <div class="input-group input-group-sm">
                    <div class="input-group-prepend">
                        <span class="input-group-text bg-white text-muted"><i class="fas fa-history"></i></span>
                    </div>
                    <select name="periodo" class="form-control form-control-sm" onchange="this.form.submit()" style="min-width:220px;">
                        <option value="all" <?= $periodo_seleccionado === 0 ? 'selected' : '' ?>>
                            Todos los períodos (<?= number_format($total_secciones_global) ?>)
                        </option>
                        <?php foreach ($periodos as $periodo): ?>
                            <option value="<?= $periodo['id_periodo'] ?>" <?= $periodo_seleccionado === $periodo['id_periodo'] ? 'selected' : '' ?>>
                                <?= htmlspecialchars($periodo['nombre_periodo']) ?><?= $periodo['activo'] ? ' ★ ACTIVO' : '' ?> — <?= $periodo['total_secciones'] ?> sec.
                            </option>
                        <?php endforeach; ?>
                    </select>
                </div>
            </form>
        </div>

        <!-- Filtros instantáneos en vivo (sin recargar) -->
        <div class="row mt-2 pt-2 border-top align-items-center">
            <div class="col-md-4 mb-2 mb-md-0">
                <div class="input-group input-group-sm">
                    <div class="input-group-prepend">
                        <span class="input-group-text bg-white"><i class="fas fa-search text-muted"></i></span>
                    </div>
                    <input type="text" id="filtroTextoSeccion" class="form-control" placeholder="Buscar por código o carrera...">
                </div>
            </div>
            <div class="col-md-4 mb-2 mb-md-0">
                <select id="filtroCarreraSeccion" class="form-control form-control-sm">
                    <option value="">Todas las carreras (<?= count($carreras_filtro) ?>)</option>
                    <?php foreach (array_keys($carreras_filtro) as $nomCar): ?>
                        <option value="<?= htmlspecialchars(mb_strtolower($nomCar)) ?>"><?= htmlspecialchars($nomCar) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
            <div class="col-md-2 mb-2 mb-md-0">
                <select id="filtroTrayectoSeccion" class="form-control form-control-sm">
                    <option value="">Todos los trayectos</option>
                    <?php foreach (array_keys($trayectos_filtro) as $numTray): ?>
                        <option value="<?= $numTray ?>">Trayecto <?= $numTray ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
            <div class="col-md-2 text-md-right small text-muted font-weight-bold">
                <span id="contadorSecciones"><?= count($secciones) ?></span> de <?= count($secciones) ?>
            </div>
        </div>
    </div>
    
    <div class="card shadow">
        <div class="card-body p-2">
            <div class="alert alert-info py-1 mb-2 small">
                <i class="fas fa-info-circle mr-1"></i>Las secciones requieren al menos <?= MINIMO_ESTUDIANTES ?> estudiantes para activarse.
            </div>
            <div class="table-responsive">
                <table class="table table-bordered table-hover table-sm mb-0" id="tablaSecciones" width="100%" cellspacing="0">
                    <thead class="thead-light">
                        <tr><th>Código</th><th>Carrera</th><th>Trayecto</th><th>Período</th><th>Inicio</th><th>Aprobación</th><th>Estudiantes</th><th>Capacidad</th><th>Estado</th><th>Acciones</th></tr>
                    </thead>
                    <tbody>
                        <?php if (empty($secciones)): ?>
                            <tr>
                                <td colspan="10" class="text-center text-muted py-3">
                                    No hay secciones registradas <?= $periodo_seleccionado > 0 ? 'para el período seleccionado' : '' ?>.
                                </td>
                            </tr>
                        <?php endif; ?>
                        
                        <?php foreach ($secciones as $seccion) {
                            $porcentaje = $seccion['capacidad_maxima'] > 0 ? round(($seccion['inscritos'] / $seccion['capacidad_maxima']) * 100) : 0;
                            $ya_inicio = false;
                            if (isset($seccion['inicia']) && !empty($seccion['inicia'])) {
                                $fecha_inicio = new DateTime($seccion['inicia']);
                                $fecha_actual = new DateTime();
                                $ya_inicio = ($fecha_actual >= $fecha_inicio);
                            }
                            if ($seccion['periodo_activo'] == 0) {
                                $estado_clase = 'secondary'; $estado_texto = 'Período Inactivo';
                            } else {
                                if ($ya_inicio) { $estado_clase = 'success'; $estado_texto = 'Activa (Ya inició)';
                                } else {
                                    if ($seccion['estatus'] == 'activa') { $estado_clase = 'success'; $estado_texto = 'Activa';
                                    } else { $estado_clase = 'danger'; $estado_texto = 'Inactiva'; }
                                }
                            }
                            $status_text = isset($seccion['status']) ? ucfirst($seccion['status']) : 'Desconocido';
                            switch ($seccion['status'] ?? '') {
                                case 'Aprobada': $status_class = 'success'; break;
                                case 'Pendiente': $status_class = 'warning'; break;
                                case 'Rechazada': $status_class = 'danger'; break;
                                default: $status_class = 'secondary'; break;
                            }
                        ?>
                        <tr class="fila-seccion"
                            data-texto="<?= htmlspecialchars(mb_strtolower($seccion['codigo_seccion'] . ' ' . $seccion['nombre_carrera'] . ' ' . $seccion['nombre_periodo'])) ?>"
                            data-carrera="<?= htmlspecialchars(mb_strtolower($seccion['nombre_carrera'])) ?>"
                            data-trayecto="<?= (int)$seccion['numero_trayecto'] ?>">
                            <td class="small font-weight-bold"><?= htmlspecialchars($seccion['codigo_seccion']) ?></td>
                            <td class="small"><?= htmlspecialchars($seccion['nombre_carrera']) ?></td>
                            <td class="small">Trayecto <?= (int)$seccion['numero_trayecto'] ?></td>
                            <td class="small"><?= htmlspecialchars($seccion['nombre_periodo']) ?></td>
                            <td class="small"><?= !empty($seccion['inicia']) ? date('d/m/Y', strtotime($seccion['inicia'])) : '--' ?></td>
                            <td><span class="badge badge-<?= $status_class ?>"><?= htmlspecialchars($status_text) ?></span></td>
                            <td>
                                <div class="progress" style="height:18px">
                                    <div class="progress-bar <?= $porcentaje >= 80 ? 'bg-success' : 'bg-info' ?>" style="width: <?= min(100, $porcentaje) ?>%;font-size:11px">
                                        <?= (int)$seccion['inscritos'] ?>/<?= (int)$seccion['capacidad_maxima'] ?>
                                    </div>
                                </div>
                            </td>
                            <td class="small"><?= (int)$seccion['capacidad_maxima'] ?></td>
                            <td><span class="badge badge-<?= $estado_clase ?>"><?= $estado_texto ?></span></td>
                            <td class="table-actions">
                                <form method="POST" action="ver_seccion.php" class="d-inline m-0 p-0">
                                    <input type="hidden" name="id" value="<?= (int)$seccion['id_seccion'] ?>">
                                    <button type="submit" class="btn btn-sm btn-info" title="Ver Sección"><i class="fas fa-eye"></i></button>
                                </form>
                                <form method="POST" action="editar_seccion.php" class="d-inline m-0 p-0">
                                    <input type="hidden" name="id" value="<?= (int)$seccion['id_seccion'] ?>">
                                    <button type="submit" class="btn btn-sm btn-primary" title="Editar Sección"><i class="fas fa-edit"></i></button>
                                </form>
                                <?php if ($seccion['periodo_activo'] == 1): ?>
                                    <form method="POST" action="asignar_estudiantes.php" class="d-inline m-0 p-0">
                                        <input type="hidden" name="id" value="<?= (int)$seccion['id_seccion'] ?>">
                                        <button type="submit" class="btn btn-sm btn-warning" title="Asignar Estudiantes"><i class="fas fa-users"></i></button>
                                    </form>
                                <?php endif; ?>
                            </td>
                        </tr>
                        <?php } ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>

<script>
(function() {
    var inpTexto = document.getElementById('filtroTextoSeccion');
    var selCarrera = document.getElementById('filtroCarreraSeccion');
    var selTrayecto = document.getElementById('filtroTrayectoSeccion');
    var contador = document.getElementById('contadorSecciones');
    var filas = document.querySelectorAll('#tablaSecciones tbody tr.fila-seccion');

    function aplicarFiltros() {
        var q = (inpTexto.value || '').trim().toLowerCase();
        var car = selCarrera.value || '';
        var tray = selTrayecto.value || '';
        var visibles = 0;

        filas.forEach(function(tr) {
            var ok = true;
            if (q && (tr.getAttribute('data-texto') || '').indexOf(q) === -1) ok = false;
            if (ok && car && tr.getAttribute('data-carrera') !== car) ok = false;
            if (ok && tray && tr.getAttribute('data-trayecto') !== tray) ok = false;
            tr.style.display = ok ? '' : 'none';
            if (ok) visibles++;
        });

        if (contador) contador.textContent = visibles;
    }

    if (inpTexto) inpTexto.addEventListener('input', aplicarFiltros);
    if (selCarrera) selCarrera.addEventListener('change', aplicarFiltros);
    if (selTrayecto) selTrayecto.addEventListener('change', aplicarFiltros);
})();
</script>

<?php include(__DIR__ . '/../includes/footer.php'); ?>