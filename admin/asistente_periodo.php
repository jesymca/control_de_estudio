<?php
/**
 * Asistente Visual de Flujo Académico (Ciclo Completo del Período):
 * Guía paso a paso e intuitiva para Control de Estudios desde la apertura del período
 * hasta inscripciones, notas, equivalencias/segunda carrera y proceso de grado.
 */
require_once __DIR__ . '/../funciones/functions.php';

if (!isLoggedIn()) {
    $_SESSION['msg'] = "Debe iniciar sesión primero";
    header('Location: ../login.php');
    exit;
}

$perfilActual = $_SESSION['current_profile'] ?? 'admin';
if (!in_array($perfilActual, ['admin', 'super_user'], true) || (!isAdmin() && !isSuperUser())) {
    $_SESSION['error'] = "Acceso denegado";
    header('Location: ../' . $perfilActual . '/home.php');
    exit;
}

$qCount = function (string $sql) use ($db): int {
    $res = $db->query($sql);
    if (!$res) return 0;
    $row = $res->fetch_row();
    return $row ? (int)$row[0] : 0;
};

$periodosActivos = $qCount("SELECT COUNT(*) FROM periodos_academicos WHERE activo = 1");
$periodoActualNombre = 'Ninguno activo';
$resPA = $db->query("SELECT nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1");
if ($resPA && $rpa = $resPA->fetch_assoc()) $periodoActualNombre = $rpa['nombre_periodo'];

$seccionesActivas = $qCount("SELECT COUNT(*) FROM secciones WHERE estatus = 'activa'");
$docentesAsignados = $qCount("SELECT COUNT(*) FROM docente_seccion WHERE estatus = 1");
$horariosActivos = $qCount("SELECT COUNT(*) FROM horarios");
$preinscripcionesPend = $qCount("SELECT COUNT(*) FROM preinscripcion");
$estudiantesActivos = $qCount("SELECT COUNT(*) FROM users WHERE estudiante = 1 AND status = 1");
$multiCarrera = $qCount("SELECT COUNT(*) FROM (SELECT id_usuario FROM estudiante_carreras GROUP BY id_usuario HAVING COUNT(*) > 1) t");
$notasPendientes = $qCount("SELECT COUNT(*) FROM notas_pendientes WHERE estado = 'pendiente'");
$notasDefinitivas = $qCount("SELECT COUNT(*) FROM notas_definitivas");
$graduadosTotal = $qCount("SELECT COUNT(*) FROM graduados");

$basePrefix = ($perfilActual === 'admin') ? '/control_de_estudio/admin/' : '';

$pasos = [
    [
        'num' => 1,
        'titulo' => 'Abrir / Activar Período Académico',
        'desc' => 'Define las fechas de inicio/cierre y activa el lapso vigente para habilitar inscripciones y carga de notas.',
        'metrica' => "Período activo: {$periodoActualNombre} ({$periodosActivos} activo/s)",
        'ok' => $periodosActivos > 0,
        'botones' => [
            ['label' => 'Gestionar Períodos', 'href' => $basePrefix . 'periodos_academicos.php', 'class' => 'btn-primary'],
        ],
    ],
    [
        'num' => 2,
        'titulo' => 'Crear o Copiar Secciones',
        'desc' => 'Crea secciones nuevas para el lapso o clona secciones del período anterior con sus estudiantes en un clic.',
        'metrica' => "{$seccionesActivas} secciones activas registradas",
        'ok' => $seccionesActivas > 0,
        'botones' => [
            ['label' => 'Gestionar Secciones', 'href' => $basePrefix . 'gestion_seccion/gestion_seccion.php', 'class' => 'btn-primary'],
            ['label' => 'Copiar Sección Rápido', 'href' => $basePrefix . 'acciones_rapidas.php', 'class' => 'btn-outline-dark'],
        ],
    ],
    [
        'num' => 3,
        'titulo' => 'Asignar Docentes y Horarios',
        'desc' => 'Asigna cada docente a su sección/unidad curricular y configura los bloques horarios.',
        'metrica' => "{$docentesAsignados} asignaciones docentes • {$horariosActivos} bloques horarios",
        'ok' => $docentesAsignados > 0,
        'botones' => [
            ['label' => 'Asignar Secciones a Docentes', 'href' => $basePrefix . 'asignar_secciones.php', 'class' => 'btn-primary'],
            ['label' => 'Horarios por Sección', 'href' => $basePrefix . 'gestion_horario_seccion.php', 'class' => 'btn-outline-primary'],
        ],
    ],
    [
        'num' => 4,
        'titulo' => 'Preinscripción, Inscripción y Segunda Carrera',
        'desc' => 'Aprueba nuevos ingresos, inscribe materias, registra segundas carreras sin perder historial y acredita equivalencias.',
        'metrica' => "{$estudiantesActivos} estudiantes activos • {$preinscripcionesPend} preinscripciones • {$multiCarrera} multi-carrera",
        'ok' => $estudiantesActivos > 0,
        'botones' => [
            ['label' => 'Preinscripciones', 'href' => $basePrefix . 'preinscripciones.php', 'class' => 'btn-primary'],
            ['label' => 'Inscribir Materias', 'href' => $basePrefix . 'inscripcion_materias.php', 'class' => 'btn-outline-primary'],
            ['label' => 'Segunda Carrera / Equivalencias', 'href' => $basePrefix . 'acciones_rapidas.php', 'class' => 'btn-success'],
        ],
    ],
    [
        'num' => 5,
        'titulo' => 'Carga, Aprobación y Corrección de Notas',
        'desc' => 'Revisa las calificaciones enviadas por docentes, haz seguimiento y aplica correcciones o solicitudes PER/INT/SUF/EXT.',
        'metrica' => "{$notasPendientes} notas pendientes por aprobar • " . number_format($notasDefinitivas) . " definitivas",
        'ok' => $notasPendientes === 0,
        'botones' => [
            ['label' => 'Aprobar Notas Pendientes', 'href' => $basePrefix . 'admin_notas_pendientes.php', 'class' => $notasPendientes > 0 ? 'btn-warning font-weight-bold' : 'btn-primary'],
            ['label' => 'Corrección de Notas', 'href' => $basePrefix . 'correccion_notas.php', 'class' => 'btn-outline-secondary'],
            ['label' => 'Solicitudes PER/INT/SUF/EXT', 'href' => $basePrefix . 'solicitudes_evaluaciones.php', 'class' => 'btn-outline-info'],
        ],
    ],
    [
        'num' => 6,
        'titulo' => 'Egreso, Certificaciones PNF y Constancias',
        'desc' => 'Valida requisitos de grado TSU / Ing.-Lic., genera notas certificadas, ubicación y rango, menciones, servicio comunitario y GTU.',
        'metrica' => "{$graduadosTotal} egresados registrados en tabla graduados",
        'ok' => true,
        'botones' => [
            ['label' => 'Certificaciones y Grados PNF', 'href' => '/control_de_estudio/pnf_certificaciones/', 'class' => 'btn-info font-weight-bold'],
            ['label' => 'Admisión y Constancias', 'href' => $basePrefix . 'constancias.php', 'class' => 'btn-outline-primary'],
            ['label' => 'Conducta / GTU Rápido', 'href' => $basePrefix . 'acciones_rapidas.php', 'class' => 'btn-outline-secondary'],
        ],
    ],
];

$titulopag = "Asistente de Flujo Académico - UPTPC";
include __DIR__ . '/../' . $perfilActual . '/includes/head.php';
?>

<div class="container-fluid py-4">
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap">
        <div>
            <h4 class="font-weight-bold text-primary mb-1">
                <i class="fas fa-magic mr-2"></i>Asistente Visual del Ciclo Académico
            </h4>
            <p class="text-muted small mb-0">
                Guía paso a paso con el estado en tiempo real de la universidad (desde apertura de período hasta egreso y segunda carrera).
            </p>
        </div>
        <a href="<?= $basePrefix ?>estudiantes.php" class="btn btn-outline-primary btn-sm">
            <i class="fas fa-users mr-1"></i> Directorio de Estudiantes
        </a>
    </div>

    <div class="row">
        <?php foreach ($pasos as $p): ?>
            <div class="col-lg-6 mb-4">
                <div class="card shadow-sm h-100 border-0" style="border-left: 5px solid <?= $p['ok'] ? '#28a745' : '#ffc107' ?> !important;">
                    <div class="card-body d-flex flex-column justify-content-between">
                        <div>
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <span class="badge badge-pill badge-<?= $p['ok'] ? 'success' : 'warning' ?> px-3 py-1">
                                    PASO <?= $p['num'] ?>
                                </span>
                                <small class="text-muted font-weight-bold"><?= htmlspecialchars($p['metrica']) ?></small>
                            </div>
                            <h5 class="font-weight-bold text-dark mb-1"><?= htmlspecialchars($p['titulo']) ?></h5>
                            <p class="text-muted small mb-3"><?= htmlspecialchars($p['desc']) ?></p>
                        </div>
                        <div class="d-flex flex-wrap" style="gap: 6px;">
                            <?php foreach ($p['botones'] as $b): ?>
                                <a href="<?= htmlspecialchars($b['href']) ?>" class="btn btn-sm <?= htmlspecialchars($b['class']) ?>">
                                    <?= htmlspecialchars($b['label']) ?>
                                </a>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </div>
            </div>
        <?php endforeach; ?>
    </div>
</div>

<?php include __DIR__ . '/../' . $perfilActual . '/includes/footer.php'; ?>
