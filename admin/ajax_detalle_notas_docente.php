<?php
require_once(__DIR__ . '/../funciones/functions.php');

if (!isLoggedIn() || (!isAdmin() && !isSuperUser() && !isDirectorCarrera())) {
    echo '<div class="alert alert-danger">Sesión no válida o sin permisos suficientes.</div>';
    exit;
}

$h = function ($val): string {
    return htmlspecialchars((string)($val ?? ''), ENT_QUOTES, 'UTF-8');
};

$id_docente = isset($_GET['id_docente']) ? intval($_GET['id_docente']) : 0;
$id_materia = isset($_GET['id_materia']) ? intval($_GET['id_materia']) : 0;
$id_seccion = isset($_GET['id_seccion']) ? intval($_GET['id_seccion']) : 0;

if ($id_docente <= 0 || $id_materia <= 0 || $id_seccion <= 0) {
    echo '<div class="alert alert-danger">Parámetros incompletos.</div>';
    exit;
}

global $db;

// Obtener info docente, materia y sección
$stmt = $db->prepare("SELECT u.nombre as docente, u.idusuario as cedula_docente, u.email as email_docente,
                             m.nombre_materia, m.cod_materia,
                             s.codigo_seccion, s.turno, s.id_periodo, c.nombre_carrera
                      FROM docente_seccion ds
                      JOIN users u ON ds.id_usuario = u.id
                      JOIN materias m ON ds.id_materia = m.id_materia
                      JOIN secciones s ON ds.id_seccion = s.id_seccion
                      JOIN carreras c ON s.id_carrera = c.id_carrera
                      WHERE ds.id_usuario = ? AND ds.id_materia = ? AND ds.id_seccion = ?");
$stmt->bind_param("iii", $id_docente, $id_materia, $id_seccion);
$stmt->execute();
$info = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$info) {
    echo '<div class="alert alert-warning">No se encontró información de la asignación.</div>';
    exit;
}

$id_periodo_sec = (int)($info['id_periodo'] ?? 0);
$turno_txt = trim((string)($info['turno'] ?? ''));
if ($turno_txt === '') {
    $turno_txt = 'Diurno';
}

// Obtener estudiantes inscritos en la sección con sus notas trimestrales y definitivas
$sql_estudiantes = "SELECT 
                        u.id as estudiante_id,
                        u.idusuario as cedula,
                        u.nombre as nombre_estudiante,
                        es.estatus as estatus_inscripcion,
                        (SELECT nt.nota FROM notas_trimestres nt WHERE nt.id_usuario = u.id AND nt.id_materia = $id_materia AND nt.id_docente = $id_docente AND nt.trimestre_num = 1 ORDER BY nt.id DESC LIMIT 1) as t1,
                        (SELECT nt.nota FROM notas_trimestres nt WHERE nt.id_usuario = u.id AND nt.id_materia = $id_materia AND nt.id_docente = $id_docente AND nt.trimestre_num = 2 ORDER BY nt.id DESC LIMIT 1) as t2,
                        (SELECT nt.nota FROM notas_trimestres nt WHERE nt.id_usuario = u.id AND nt.id_materia = $id_materia AND nt.id_docente = $id_docente AND nt.trimestre_num = 3 ORDER BY nt.id DESC LIMIT 1) as t3,
                        (SELECT COALESCE(NULLIF(TRIM(nd.nota_texto), ''), CAST(nd.nota_final AS CHAR))
                         FROM notas_definitivas nd
                         WHERE nd.id_usuario = u.id
                           AND nd.id_materia = $id_materia
                           AND nd.id_periodo = $id_periodo_sec
                           AND (
                               nd.nota_final > 0
                               OR (nd.nota_texto IS NOT NULL AND TRIM(nd.nota_texto) NOT IN ('', '0', '00', '0.0', '0.00'))
                           )
                         ORDER BY (nd.id_docente = $id_docente) DESC, nd.id DESC LIMIT 1) as nota_definitiva_db
                    FROM estudiante_seccion es
                    JOIN users u ON es.id_usuario = u.id
                    WHERE es.id_seccion = $id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)
                    ORDER BY u.nombre ASC";

$result_est = $db->query($sql_estudiantes);
$estudiantes = [];
if ($result_est) {
    while ($r = $result_est->fetch_assoc()) {
        $estudiantes[] = $r;
    }
}

// Soporte cargado
$soporte_stmt = $db->prepare("SELECT soporte, tipo_archivo, fecha_subida FROM notas_pendientes WHERE id_docente = ? AND id_materia = ? AND soporte IS NOT NULL ORDER BY id DESC LIMIT 1");
$soporte_stmt->bind_param("ii", $id_docente, $id_materia);
$soporte_stmt->execute();
$soporte_info = $soporte_stmt->get_result()->fetch_assoc();
$soporte_stmt->close();
?>

<div class="card border-0 mb-3">
    <div class="card-body p-3 bg-light rounded shadow-sm">
        <div class="row">
            <div class="col-md-6">
                <p class="mb-1"><strong><i class="fas fa-chalkboard-teacher text-primary mr-1"></i> Docente:</strong> <?= $h($info['docente']) ?> (C.I: <?= $h($info['cedula_docente']) ?>)</p>
                <p class="mb-1"><strong><i class="fas fa-book text-info mr-1"></i> Materia:</strong> <?= $h($info['nombre_materia']) ?> (<?= $h($info['cod_materia']) ?>)</p>
            </div>
            <div class="col-md-6">
                <p class="mb-1"><strong><i class="fas fa-door-open text-warning mr-1"></i> Sección:</strong> <?= $h($info['codigo_seccion']) ?> | Turno: <?= $h($turno_txt) ?></p>
                <p class="mb-1"><strong><i class="fas fa-graduation-cap text-success mr-1"></i> Carrera:</strong> <?= $h($info['nombre_carrera']) ?></p>
            </div>
        </div>
        <?php if ($soporte_info && !empty($soporte_info['soporte'])): ?>
            <div class="mt-2 pt-2 border-top d-flex justify-content-between align-items-center">
                <div>
                    <span class="badge badge-success px-2 py-1"><i class="fas fa-paperclip mr-1"></i> Acta de soporte adjunta</span>
                    <span class="small text-muted ml-2">Subido el: <?= date('d/m/Y h:i A', strtotime((string)$soporte_info['fecha_subida'])) ?></span>
                </div>
                <a href="../soportes/<?= $h($soporte_info['soporte']) ?>" target="_blank" class="btn btn-xs btn-outline-danger btn-sm py-0 px-2 font-weight-bold">
                    <i class="fas fa-file-pdf mr-1"></i> Ver Soporte
                </a>
            </div>
        <?php endif; ?>
    </div>
</div>

<?php if (empty($estudiantes)): ?>
    <div class="alert alert-warning text-center py-4">
        <i class="fas fa-user-slash fa-2x mb-2 text-warning"></i>
        <h6>No hay estudiantes activos inscritos en esta sección.</h6>
    </div>
<?php else: ?>
    <div class="table-responsive">
        <table class="table table-sm table-hover table-bordered text-center align-middle mb-0">
            <thead class="bg-dark text-white">
                <tr>
                    <th style="width: 5%;">#</th>
                    <th style="width: 15%;">Cédula</th>
                    <th class="text-left" style="width: 35%;">Estudiante</th>
                    <th style="width: 12%;">Trimestre 1</th>
                    <th style="width: 12%;">Trimestre 2</th>
                    <th style="width: 12%;">Trimestre 3</th>
                    <th style="width: 9%;">Definitiva</th>
                </tr>
            </thead>
            <tbody>
                <?php 
                $count = 0;
                $con_nota = 0;
                foreach ($estudiantes as $est): 
                    $count++;
                    $t1 = $est['t1'] ?? null;
                    $t2 = $est['t2'] ?? null;
                    $t3 = $est['t3'] ?? null;
                    $def_db = isset($est['nota_definitiva_db']) && trim((string)$est['nota_definitiva_db']) !== '' ? trim((string)$est['nota_definitiva_db']) : null;

                    $notas_validas = array_filter([$t1, $t2, $t3], function($v) { return $v !== null && is_numeric($v); });
                    $def_calc = count($notas_validas) > 0 ? round(array_sum($notas_validas) / count($notas_validas), 1) : null;
                    $def_mostrar = $def_db !== null ? $def_db : ($def_calc !== null ? number_format($def_calc, 1) : null);

                    if ($t1 !== null || $t2 !== null || $t3 !== null || $def_mostrar !== null) {
                        $con_nota++;
                    }
                    $def_aprobada = ($def_mostrar !== null && is_numeric($def_mostrar) && (float)$def_mostrar >= 12);
                ?>
                    <tr>
                        <td><?= $count ?></td>
                        <td><strong><?= $h($est['cedula']) ?></strong></td>
                        <td class="text-left"><?= $h($est['nombre_estudiante']) ?></td>
                        <?php $badgeSinTrim = ($def_db !== null)
                            ? '<span class="badge badge-light text-secondary border" title="Calificación registrada directamente como definitiva (PNF)">Directa</span>'
                            : '<span class="badge badge-light text-muted border">Pendiente</span>'; ?>
                        <td>
                            <?php if ($t1 !== null): ?>
                                <span class="badge <?= (float)$t1 >= 12 ? 'badge-success' : 'badge-danger' ?> px-2 py-1" style="font-size: 0.85rem;">
                                    <?= number_format((float)$t1, 1) ?>
                                </span>
                            <?php else: ?>
                                <?= $badgeSinTrim ?>
                            <?php endif; ?>
                        </td>
                        <td>
                            <?php if ($t2 !== null): ?>
                                <span class="badge <?= (float)$t2 >= 12 ? 'badge-success' : 'badge-danger' ?> px-2 py-1" style="font-size: 0.85rem;">
                                    <?= number_format((float)$t2, 1) ?>
                                </span>
                            <?php else: ?>
                                <?= $badgeSinTrim ?>
                            <?php endif; ?>
                        </td>
                        <td>
                            <?php if ($t3 !== null): ?>
                                <span class="badge <?= (float)$t3 >= 12 ? 'badge-success' : 'badge-danger' ?> px-2 py-1" style="font-size: 0.85rem;">
                                    <?= number_format((float)$t3, 1) ?>
                                </span>
                            <?php else: ?>
                                <?= $badgeSinTrim ?>
                            <?php endif; ?>
                        </td>
                        <td>
                            <?php if ($def_mostrar !== null): ?>
                                <strong class="<?= $def_aprobada ? 'text-success' : 'text-danger' ?>">
                                    <?= $h(is_numeric($def_mostrar) ? number_format((float)$def_mostrar, 1) : $def_mostrar) ?>
                                </strong>
                            <?php else: ?>
                                <span class="text-muted">-</span>
                            <?php endif; ?>
                        </td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>
    <div class="d-flex justify-content-between align-items-center mt-3 px-1">
        <span class="small text-muted font-weight-bold">
            Total Estudiantes: <?= count($estudiantes) ?> | Con Calificaciones: <?= $con_nota ?>
        </span>
        <span class="badge <?= $con_nota == count($estudiantes) ? 'badge-success' : ($con_nota > 0 ? 'badge-warning text-dark' : 'badge-danger') ?> px-3 py-2 font-weight-bold">
            <?= $con_nota == count($estudiantes) ? '<i class="fas fa-check-circle mr-1"></i> SECCIÓN COMPLETA' : ($con_nota > 0 ? '<i class="fas fa-clock mr-1"></i> CARGA PARCIAL' : '<i class="fas fa-exclamation-circle mr-1"></i> SIN NOTAS CARGADAS') ?>
        </span>
    </div>
<?php endif; ?>
