<?php
/**
 * Módulo de Acciones Rápidas de Control de Estudios:
 * - Copiar Sección a un nuevo período académico
 * - Gestión Multi-Carrera (Cambio de Carrera + Inscripción en Segunda Carrera / Simultánea)
 * - Registro de Equivalencias / Reconocimiento de Unidades Curriculares
 * - Activar / Desactivar Estudiante por cédula
 * - Emisión rápida de Constancia de Buena Conducta, Certificación GTU y Estudios
 */
require_once __DIR__ . '/../funciones/functions.php';

if (!isLoggedIn()) {
    $_SESSION['msg'] = "Debe iniciar sesión primero";
    header('Location: ../login.php');
    exit;
}

$perfilActual = $_SESSION['current_profile'] ?? 'admin';
if (!in_array($perfilActual, ['admin', 'super_user'], true) || (!isAdmin() && !isSuperUser())) {
    $_SESSION['error'] = "Acceso denegado: Se requieren privilegios administrativos";
    header('Location: ../' . $perfilActual . '/home.php');
    exit;
}

$mensaje = '';
$tipoMensaje = 'info';
$estudianteEncontrado = null;
$carrerasEstudiante = [];
$cedulaBusqueda = trim($_REQUEST['cedula'] ?? '');

$buscarEstPorCedula = function (string $ced) use ($db): ?array {
    $digits = preg_replace('/[^0-9]/', '', $ced);
    if ($digits === '') return null;
    $stmt = $db->prepare("
        SELECT u.id, u.idusuario, u.username, u.nombre, u.carrera, u.status, u.genero, u.fecha_nac, u.turno,
               c.nombre_carrera, c.letra_carrera
        FROM users u
        LEFT JOIN carreras c ON (u.carrera = c.id_carrera OR u.carrera = c.cod_carrera)
        WHERE u.estudiante = 1
          AND (u.idusuario = ? OR u.username = ? OR u.username = ? OR u.idusuario = ?)
        LIMIT 1
    ");
    $vCed = 'V-' . $digits;
    $eCed = 'E-' . $digits;
    $stmt->bind_param("ssss", $ced, $vCed, $eCed, $digits);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $row ?: null;
};

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $accion = $_POST['accion'] ?? '';
    $adminId = (int)($_SESSION['user']['id'] ?? 2);

    if ($accion === 'copiar_seccion') {
        $idSeccionOrigen = intval($_POST['id_seccion_origen'] ?? 0);
        $idPeriodoDestino = intval($_POST['id_periodo_destino'] ?? 0);
        $nuevoCodigo = trim($_POST['nuevo_codigo'] ?? '');

        if ($idSeccionOrigen <= 0 || $idPeriodoDestino <= 0) {
            $mensaje = "Debe seleccionar la sección de origen y el período de destino.";
            $tipoMensaje = 'danger';
        } else {
            $stmtOrig = $db->prepare("SELECT * FROM secciones WHERE id_seccion = ? LIMIT 1");
            $stmtOrig->bind_param("i", $idSeccionOrigen);
            $stmtOrig->execute();
            $secOrig = $stmtOrig->get_result()->fetch_assoc();
            $stmtOrig->close();

            if (!$secOrig) {
                $mensaje = "No se encontró la sección de origen.";
                $tipoMensaje = 'danger';
            } else {
                $codDestino = $nuevoCodigo !== '' ? $nuevoCodigo : $secOrig['codigo_seccion'];
                $idCarrera = (int)$secOrig['id_carrera'];
                $idTrayecto = (int)$secOrig['id_trayecto'];
                $capMax = (int)($secOrig['capacidad_maxima'] ?? 40);
                $capMin = (int)($secOrig['capacidad_minima'] ?? 10);
                $aula = $secOrig['aula_asignada'] ?? '';
                $horario = $secOrig['horario'] ?? '';

                $stmtChk = $db->prepare("SELECT id_seccion FROM secciones WHERE codigo_seccion = ? AND id_carrera = ? AND id_periodo = ? LIMIT 1");
                $stmtChk->bind_param("sii", $codDestino, $idCarrera, $idPeriodoDestino);
                $stmtChk->execute();
                $secDest = $stmtChk->get_result()->fetch_assoc();
                $stmtChk->close();

                if ($secDest) {
                    $idSeccionDestino = (int)$secDest['id_seccion'];
                } else {
                    $stmtIns = $db->prepare("
                        INSERT INTO secciones (codigo_seccion, id_carrera, id_trayecto, id_periodo, capacidad_maxima, capacidad_minima, aula_asignada, horario, estatus, status, created_by)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'activa', 'Aprobada', ?)
                    ");
                    $stmtIns->bind_param("siiiiissi", $codDestino, $idCarrera, $idTrayecto, $idPeriodoDestino, $capMax, $capMin, $aula, $horario, $adminId);
                    $stmtIns->execute();
                    $idSeccionDestino = (int)$stmtIns->insert_id;
                    $stmtIns->close();
                }

                $copiados = 0;
                if ($idSeccionDestino > 0) {
                    $stmtCopy = $db->prepare("
                        INSERT IGNORE INTO estudiante_seccion (id_usuario, id_seccion, fecha_inscripcion, estatus)
                        SELECT id_usuario, ?, CURDATE(), 'activo'
                        FROM estudiante_seccion
                        WHERE id_seccion = ? AND (estatus = 'activo' OR estatus IS NULL)
                    ");
                    $stmtCopy->bind_param("ii", $idSeccionDestino, $idSeccionOrigen);
                    $stmtCopy->execute();
                    $copiados = (int)$stmtCopy->affected_rows;
                    $stmtCopy->close();

                    // Reactivar automáticamente a los estudiantes copiados al nuevo período
                    $stmtReact = $db->prepare("
                        UPDATE users u
                        INNER JOIN estudiante_seccion es ON es.id_usuario = u.id
                        SET u.status = 1
                        WHERE es.id_seccion = ? AND u.estudiante = 1 AND u.status = 0
                    ");
                    $reactivados = 0;
                    if ($stmtReact) {
                        $stmtReact->bind_param("i", $idSeccionDestino);
                        $stmtReact->execute();
                        $reactivados = (int)$stmtReact->affected_rows;
                        $stmtReact->close();
                    }

                    if (function_exists('registrarAuditoria')) {
                        registrarAuditoria("INSERT", "secciones", $idSeccionDestino, null, [
                            'origen' => $idSeccionOrigen,
                            'destino' => $idSeccionDestino,
                            'periodo_destino' => $idPeriodoDestino,
                            'estudiantes_copiados' => $copiados,
                            'estudiantes_reactivados' => $reactivados
                        ], "Acciones Rápidas", "Copia de sección {$secOrig['codigo_seccion']} -> {$codDestino}");
                    }
                    $extraReact = $reactivados > 0 ? " (reactivados automáticamente: <strong>{$reactivados}</strong>)" : "";
                    $mensaje = "Sección <strong>" . htmlspecialchars($codDestino) . "</strong> lista en el período destino. Estudiantes copiados: <strong>{$copiados}</strong>{$extraReact}.";
                    $tipoMensaje = 'success';
                }
            }
        }
    } elseif ($accion === 'cambiar_carrera') {
        $idEst = intval($_POST['id_estudiante'] ?? 0);
        $nuevaCarrera = intval($_POST['nueva_carrera'] ?? 0);
        if ($idEst > 0 && $nuevaCarrera > 0) {
            $stmtCur = $db->prepare("
                SELECT u.id, u.idusuario, u.nombre, u.genero, u.fecha_nac, u.turno, u.carrera, c.letra_carrera AS letra_ant
                FROM users u
                LEFT JOIN carreras c ON u.carrera = c.id_carrera
                WHERE u.id = ? LIMIT 1
            ");
            $stmtCur->bind_param("i", $idEst);
            $stmtCur->execute();
            $estRow = $stmtCur->get_result()->fetch_assoc();
            $stmtCur->close();

            $stmtNewC = $db->prepare("SELECT id_carrera, nombre_carrera, letra_carrera FROM carreras WHERE id_carrera = ? LIMIT 1");
            $stmtNewC->bind_param("i", $nuevaCarrera);
            $stmtNewC->execute();
            $newCar = $stmtNewC->get_result()->fetch_assoc();
            $stmtNewC->close();

            if ($estRow && $newCar) {
                $stmtUpd = $db->prepare("UPDATE users SET carrera = ? WHERE id = ?");
                $stmtUpd->bind_param("ii", $nuevaCarrera, $idEst);
                $stmtUpd->execute();
                $stmtUpd->close();

                // Actualizar historial multi-carrera
                $carAntId = (int)$estRow['carrera'];
                $db->query("UPDATE estudiante_carreras SET es_principal = 0, estado = IF(estado = 'cursando', 'cambiado', estado) WHERE id_usuario = {$idEst} AND id_carrera = {$carAntId}");
                $stmtEc = $db->prepare("
                    INSERT INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso, observaciones)
                    VALUES (?, ?, 'cursando', 1, CURDATE(), 'Cambio de carrera')
                    ON DUPLICATE KEY UPDATE estado = 'cursando', es_principal = 1
                ");
                $stmtEc->bind_param("ii", $idEst, $nuevaCarrera);
                $stmtEc->execute();
                $stmtEc->close();

                $chkTbl = $db->query("SHOW TABLES LIKE 'pnf_cambio_carrera'");
                if ($chkTbl && $chkTbl->num_rows > 0) {
                    $cedDig = preg_replace('/[^0-9]/', '', $estRow['idusuario']);
                    $sexo = (stripos((string)$estRow['genero'], 'fem') === 0) ? '2' : '1';
                    $fechaHoy = date('Y-m-d');
                    $horaHoy = date('H:i:s');
                    $carAnt = $estRow['letra_ant'] ?? '';
                    $carDest = $newCar['letra_carrera'] ?? '';
                    $operador = $_SESSION['user']['username'] ?? 'admin';
                    $stmtHist = $db->prepare("
                        INSERT INTO pnf_cambio_carrera (cedula, nombre, sexo, fechanac, edad, tipingreso, ingreso, turno, fecha, hora, carrera_anterior, carrera_destino, usuario)
                        VALUES (?, ?, ?, ?, 0, '', '', ?, ?, ?, ?, ?, ?)
                    ");
                    $fNac = (string)($estRow['fecha_nac'] ?? '');
                    $turno = (string)($estRow['turno'] ?? 'Diurno');
                    $stmtHist->bind_param("ssssssssss", $cedDig, $estRow['nombre'], $sexo, $fNac, $turno, $fechaHoy, $horaHoy, $carAnt, $carDest, $operador);
                    @$stmtHist->execute();
                    $stmtHist->close();
                }

                if (function_exists('registrarAuditoria')) {
                    registrarAuditoria("UPDATE", "users", $idEst, ['carrera' => $estRow['carrera']], ['carrera' => $nuevaCarrera], "Acciones Rápidas", "Cambio de carrera a {$newCar['nombre_carrera']}");
                }
                $mensaje = "Carrera cambiada correctamente a <strong>" . htmlspecialchars($newCar['nombre_carrera']) . "</strong> (historial previo preservado).";
                $tipoMensaje = 'success';
                $cedulaBusqueda = $estRow['idusuario'];
            }
        }
    } elseif ($accion === 'agregar_segunda_carrera') {
        $idEst = intval($_POST['id_estudiante'] ?? 0);
        $segundaCarrera = intval($_POST['segunda_carrera'] ?? 0);
        $hacerPrincipal = isset($_POST['hacer_principal']) ? 1 : 0;
        $obs = trim($_POST['observaciones'] ?? 'Segunda carrera / Simultánea');

        if ($idEst > 0 && $segundaCarrera > 0) {
            if ($hacerPrincipal) {
                $db->query("UPDATE estudiante_carreras SET es_principal = 0 WHERE id_usuario = {$idEst}");
                $stmtU = $db->prepare("UPDATE users SET carrera = ?, status = 1 WHERE id = ?");
                $stmtU->bind_param("ii", $segundaCarrera, $idEst);
                $stmtU->execute();
                $stmtU->close();
            }
            $stmtInsC = $db->prepare("
                INSERT INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_ingreso, observaciones)
                VALUES (?, ?, 'cursando', ?, CURDATE(), ?)
                ON DUPLICATE KEY UPDATE estado = 'cursando', es_principal = GREATEST(es_principal, VALUES(es_principal)), observaciones = VALUES(observaciones)
            ");
            $stmtInsC->bind_param("iiis", $idEst, $segundaCarrera, $hacerPrincipal, $obs);
            $stmtInsC->execute();
            $stmtInsC->close();

            if (function_exists('registrarAuditoria')) {
                registrarAuditoria("INSERT", "estudiante_carreras", $idEst, null, ['id_carrera' => $segundaCarrera, 'es_principal' => $hacerPrincipal], "Multi-Carrera", "Inscripción en segunda carrera ID: {$segundaCarrera}");
            }
            $mensaje = "Segunda carrera registrada correctamente <strong>sin perder el historial ni el título de la carrera anterior</strong>.";
            $tipoMensaje = 'success';
        }
    } elseif ($accion === 'registrar_equivalencia') {
        $idEst = intval($_POST['id_estudiante'] ?? 0);
        $idMateria = intval($_POST['id_materia'] ?? 0);
        $idPeriodo = intval($_POST['id_periodo'] ?? 0);
        $nota = max(12, min(20, (float)($_POST['nota_equivalencia'] ?? 16)));

        if ($idEst > 0 && $idMateria > 0 && $idPeriodo > 0) {
            $stmtM = $db->prepare("SELECT m.trayecto, m.pensum_origen, c.letra_carrera FROM materias m LEFT JOIN carreras c ON m.pensum_origen = c.cod_pensum WHERE m.id_materia = ? LIMIT 1");
            $stmtM->bind_param("i", $idMateria);
            $stmtM->execute();
            $mRow = $stmtM->get_result()->fetch_assoc();
            $stmtM->close();
            $carLetra = $mRow['letra_carrera'] ?? '';
            $notaTxt = (string)round($nota);

            $stmtEq = $db->prepare("
                INSERT INTO notas_definitivas (
                    id_usuario, id_materia, id_periodo, id_docente,
                    trayecto_0, trayecto_1, trayecto_2, trayecto_3, trayecto_4,
                    nota_final, nota_texto, tipo_evaluacion, tipo_examen, acumulador,
                    codigo_seccion, carrera_letra, origen, fecha_registro, id_admin_aprobador
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'equivalencia', 'E', ?, 'EQ', ?, 'sistema', NOW(), ?)
            ");
            $stmtEq->bind_param("iiiiddddddsdsi", $idEst, $idMateria, $idPeriodo, $adminId, $nota, $nota, $nota, $nota, $nota, $nota, $notaTxt, $nota, $carLetra, $adminId);
            $stmtEq->execute();
            $stmtEq->close();

            if (function_exists('registrarAuditoria')) {
                registrarAuditoria("INSERT", "notas_definitivas", $idEst, null, ['id_materia' => $idMateria, 'nota' => $nota, 'tipo' => 'equivalencia'], "Equivalencias", "Equivalencia registrada materia {$idMateria} nota {$notaTxt}");
            }
            $mensaje = "Equivalencia / Reconocimiento de UC registrado con nota <strong>{$notaTxt}</strong>.";
            $tipoMensaje = 'success';
        }
    } elseif ($accion === 'toggle_status') {
        $idEst = intval($_POST['id_estudiante'] ?? 0);
        $nuevoStatus = intval($_POST['nuevo_status'] ?? 1) === 1 ? 1 : 0;
        if ($idEst > 0) {
            $stmtSt = $db->prepare("UPDATE users SET status = ? WHERE id = ? AND estudiante = 1");
            $stmtSt->bind_param("ii", $nuevoStatus, $idEst);
            $stmtSt->execute();
            $stmtSt->close();
            if (function_exists('registrarAuditoria')) {
                registrarAuditoria("UPDATE", "users", $idEst, null, ['status' => $nuevoStatus], "Acciones Rápidas", $nuevoStatus ? "Activación rápida de estudiante" : "Desactivación rápida de estudiante");
            }
            $mensaje = $nuevoStatus ? "Estudiante <strong>ACTIVADO</strong> correctamente." : "Estudiante <strong>DESACTIVADO</strong> correctamente.";
            $tipoMensaje = 'success';
        }
    } elseif ($accion === 'depurar_inactivos') {
        $nPer = max(1, min(6, intval($_POST['ultimos_periodos'] ?? 1)));
        $resDep = depurarEstudiantesInactivosPorPeriodos($db, $nPer, false);
        if (!empty($resDep['ok'])) {
            $listaP = implode(', ', array_column($resDep['periodos'], 'nombre_periodo'));
            $mensaje = "Depuración ejecutada (períodos evaluados: <strong>" . htmlspecialchars($listaP) . "</strong>). "
                     . "Estudiantes desactivados automáticamente: <strong>" . number_format($resDep['desactivados']) . "</strong>. "
                     . "Estudiantes que permanecen activos: <strong>" . number_format($resDep['con_actividad']) . "</strong>.";
            $tipoMensaje = 'success';
        } else {
            $mensaje = $resDep['mensaje'] ?? 'No se pudo ejecutar la depuración.';
            $tipoMensaje = 'danger';
        }
    } elseif ($accion === 'marcar_graduado') {
        $idEst = intval($_POST['id_estudiante'] ?? 0);
        $idCarGrad = intval($_POST['carrera_graduacion'] ?? 0);
        $fechaGrad = trim($_POST['fecha_graduacion'] ?? date('Y-m-d'));
        $nivelGrad = ($_POST['nivel_graduacion'] ?? 'egresado_tsu') === 'egresado_ing' ? 'egresado_ing' : 'egresado_tsu';
        if ($idEst > 0 && $idCarGrad > 0) {
            $chkG = $db->prepare("SELECT id FROM graduados WHERE id_usuario = ? AND (id_carrera = ? OR id_carrera IS NULL) LIMIT 1");
            $chkG->bind_param("ii", $idEst, $idCarGrad);
            $chkG->execute();
            $gExist = $chkG->get_result()->fetch_assoc();
            $chkG->close();

            if ($gExist) {
                $gid = (int)$gExist['id'];
                $updG = $db->prepare("UPDATE graduados SET id_carrera = ?, fecha_graduacion = ?, estado = 'graduado', id_admin_graduacion = ? WHERE id = ?");
                $updG->bind_param("isii", $idCarGrad, $fechaGrad, $adminId, $gid);
                $updG->execute();
                $updG->close();
            } else {
                $insG = $db->prepare("INSERT INTO graduados (id_usuario, id_carrera, fecha_graduacion, estado, id_admin_graduacion) VALUES (?, ?, ?, 'graduado', ?)");
                $insG->bind_param("iisi", $idEst, $idCarGrad, $fechaGrad, $adminId);
                $insG->execute();
                $insG->close();
            }

            $updU = $db->prepare("UPDATE users SET fecha_graduacion = ? WHERE id = ?");
            $updU->bind_param("si", $fechaGrad, $idEst);
            $updU->execute();
            $updU->close();

            $updEc = $db->prepare("INSERT INTO estudiante_carreras (id_usuario, id_carrera, estado, es_principal, fecha_egreso) VALUES (?, ?, ?, 1, ?) ON DUPLICATE KEY UPDATE estado = VALUES(estado), fecha_egreso = VALUES(fecha_egreso)");
            $updEc->bind_param("iiss", $idEst, $idCarGrad, $nivelGrad, $fechaGrad);
            $updEc->execute();
            $updEc->close();

            if (function_exists('registrarAuditoria')) {
                registrarAuditoria('UPDATE', 'graduados', $idEst, null, ['id_carrera' => $idCarGrad, 'fecha_graduacion' => $fechaGrad, 'nivel' => $nivelGrad], 'Acciones Rápidas', 'Estudiante marcado como Graduado / Egresado');
            }
            $mensaje = "Estudiante marcado como <strong>GRADUADO / EGRESADO</strong> (fecha: <strong>" . htmlspecialchars($fechaGrad) . "</strong>).";
            $tipoMensaje = 'success';
        }
    }
}

$nPeriodosPreview = max(1, min(6, intval($_REQUEST['ultimos_periodos'] ?? 1)));
$previewDepuracion = depurarEstudiantesInactivosPorPeriodos($db, $nPeriodosPreview, true);

if ($cedulaBusqueda !== '') {
    $estudianteEncontrado = $buscarEstPorCedula($cedulaBusqueda);
    if ($estudianteEncontrado) {
        $stmtEcL = $db->prepare("
            SELECT ec.*, c.nombre_carrera, c.cod_pensum
            FROM estudiante_carreras ec
            INNER JOIN carreras c ON ec.id_carrera = c.id_carrera
            WHERE ec.id_usuario = ?
            ORDER BY ec.es_principal DESC, ec.id ASC
        ");
        $estIdInt = (int)$estudianteEncontrado['id'];
        $stmtEcL->bind_param("i", $estIdInt);
        $stmtEcL->execute();
        $resEcL = $stmtEcL->get_result();
        while ($ecRow = $resEcL->fetch_assoc()) $carrerasEstudiante[] = $ecRow;
        $stmtEcL->close();
    } elseif ($mensaje === '') {
        $mensaje = "No se encontró ningún estudiante con la cédula <strong>" . htmlspecialchars($cedulaBusqueda) . "</strong>.";
        $tipoMensaje = 'warning';
    }
}

$secciones = [];
$resSec = $db->query("
    SELECT s.id_seccion, s.codigo_seccion, c.nombre_carrera, p.nombre_periodo,
           (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion) AS total_est
    FROM secciones s
    LEFT JOIN carreras c ON s.id_carrera = c.id_carrera
    LEFT JOIN periodos_academicos p ON s.id_periodo = p.id_periodo
    ORDER BY p.nombre_periodo DESC, s.codigo_seccion ASC
    LIMIT 300
");
if ($resSec) { while ($r = $resSec->fetch_assoc()) $secciones[] = $r; }

$periodos = [];
$resPer = $db->query("SELECT id_periodo, nombre_periodo, activo FROM periodos_academicos ORDER BY nombre_periodo DESC LIMIT 100");
if ($resPer) { while ($r = $resPer->fetch_assoc()) $periodos[] = $r; }

$carreras = [];
$resCar = $db->query("SELECT id_carrera, nombre_carrera, cod_pensum FROM carreras WHERE id_carrera > 0 AND activa = 1 ORDER BY nombre_carrera ASC");
if ($resCar) { while ($r = $resCar->fetch_assoc()) $carreras[] = $r; }

$materiasEquiv = [];
if ($estudianteEncontrado) {
    $resMat = $db->query("SELECT id_materia, cod_materia, nombre_materia, pensum_origen, trayecto FROM materias WHERE cod_materia != '' ORDER BY pensum_origen, trayecto, cod_materia LIMIT 1500");
    if ($resMat) { while ($r = $resMat->fetch_assoc()) $materiasEquiv[] = $r; }
}

$titulopag = "Acciones Rápidas, Multi-Carrera y Equivalencias";
include __DIR__ . '/../' . $perfilActual . '/includes/head.php';
?>

<div class="container-fluid py-4">
    <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap">
        <div>
            <h4 class="font-weight-bold text-primary mb-1">
                <i class="fas fa-bolt mr-2"></i>Acciones Rápidas, Multi-Carrera y Equivalencias
            </h4>
            <p class="text-muted small mb-0">
                Copiar secciones, inscribir en segunda carrera sin perder historial, registrar equivalencias, activar alumnos y emitir constancias Conducta / GTU.
            </p>
        </div>
        <div class="mt-2 mt-md-0">
            <a href="asistente_periodo.php" class="btn btn-primary btn-sm shadow-sm mr-1">
                <i class="fas fa-magic mr-1"></i> Asistente de Período
            </a>
            <a href="/control_de_estudio/pnf_certificaciones/" class="btn btn-info btn-sm shadow-sm">
                <i class="fas fa-certificate mr-1"></i> Certificaciones y Grados PNF
            </a>
        </div>
    </div>

    <?php if ($mensaje !== ''): ?>
        <div class="alert alert-<?= $tipoMensaje ?> alert-dismissible fade show shadow-sm" role="alert">
            <?= $mensaje ?>
            <button type="button" class="close" data-dismiss="alert"><span>&times;</span></button>
        </div>
    <?php endif; ?>

    <div class="row">
        <div class="col-lg-7 mb-4">
            <div class="card shadow-sm border-0">
                <div class="card-header bg-primary text-white font-weight-bold">
                    <i class="fas fa-user-graduate mr-2"></i>Gestión Rápida de Estudiante (Multi-Carrera, Equivalencias, Activar, GTU)
                </div>
                <div class="card-body">
                    <form method="GET" class="form-inline mb-3">
                        <label class="mr-2 font-weight-bold">Cédula:</label>
                        <input type="text" name="cedula" class="form-control mr-2" placeholder="Ej: 28123456 o V-28123456" value="<?= htmlspecialchars($cedulaBusqueda) ?>" required style="min-width:240px;">
                        <button type="submit" class="btn btn-primary"><i class="fas fa-search mr-1"></i>Buscar</button>
                    </form>

                    <?php if ($estudianteEncontrado): ?>
                        <div class="border rounded p-3 bg-light mb-3">
                            <div class="d-flex justify-content-between align-items-start flex-wrap">
                                <div>
                                    <h5 class="mb-1 font-weight-bold"><?= htmlspecialchars($estudianteEncontrado['nombre']) ?></h5>
                                    <div class="small text-muted">
                                        Cédula: <strong><?= htmlspecialchars($estudianteEncontrado['idusuario']) ?></strong> |
                                        Carrera activa: <strong><?= htmlspecialchars($estudianteEncontrado['nombre_carrera'] ?? 'No asignada') ?></strong>
                                    </div>
                                </div>
                                <span class="badge badge-<?= ((int)$estudianteEncontrado['status'] === 1) ? 'success' : 'danger' ?> px-3 py-2">
                                    <?= ((int)$estudianteEncontrado['status'] === 1) ? 'ACTIVO' : 'INACTIVO' ?>
                                </span>
                            </div>

                            <?php if (!empty($carrerasEstudiante)): ?>
                                <div class="mt-2">
                                    <small class="font-weight-bold text-secondary d-block mb-1">Carreras registradas en su expediente:</small>
                                    <?php foreach ($carrerasEstudiante as $ce): ?>
                                        <span class="badge badge-<?= $ce['estado'] === 'cursando' ? 'primary' : ($ce['estado'] === 'egresado_tsu' || $ce['estado'] === 'egresado_ing' ? 'success' : 'secondary') ?> mr-1 mb-1 p-2">
                                            <?= htmlspecialchars($ce['nombre_carrera']) ?> (<?= strtoupper($ce['estado']) ?>)<?= $ce['es_principal'] ? ' ★' : '' ?>
                                        </span>
                                    <?php endforeach; ?>
                                </div>
                            <?php endif; ?>

                            <hr>

                            <!-- Activar / Constancias -->
                            <div class="mb-3">
                                <form method="POST" class="d-inline">
                                    <input type="hidden" name="accion" value="toggle_status">
                                    <input type="hidden" name="id_estudiante" value="<?= (int)$estudianteEncontrado['id'] ?>">
                                    <input type="hidden" name="cedula" value="<?= htmlspecialchars($estudianteEncontrado['idusuario']) ?>">
                                    <input type="hidden" name="nuevo_status" value="<?= ((int)$estudianteEncontrado['status'] === 1) ? 0 : 1 ?>">
                                    <button type="submit" class="btn btn-<?= ((int)$estudianteEncontrado['status'] === 1) ? 'outline-danger' : 'success' ?> btn-sm">
                                        <i class="fas fa-<?= ((int)$estudianteEncontrado['status'] === 1) ? 'user-slash' : 'user-check' ?> mr-1"></i>
                                        <?= ((int)$estudianteEncontrado['status'] === 1) ? 'Desactivar Alumno' : 'Activar Alumno' ?>
                                    </button>
                                </form>

                                <a target="_blank" href="../constancias/generar_constancia.php?tipo=buena_conducta&estudiante_id=<?= (int)$estudianteEncontrado['id'] ?>" class="btn btn-outline-primary btn-sm ml-1">
                                    <i class="fas fa-award mr-1"></i>Conducta
                                </a>
                                <a target="_blank" href="../constancias/generar_constancia.php?tipo=certificacion_gtu&estudiante_id=<?= (int)$estudianteEncontrado['id'] ?>" class="btn btn-outline-info btn-sm ml-1">
                                    <i class="fas fa-stamp mr-1"></i>GTU
                                </a>
                                <a target="_blank" href="../constancias/generar_constancia.php?tipo=estudios&estudiante_id=<?= (int)$estudianteEncontrado['id'] ?>" class="btn btn-outline-secondary btn-sm ml-1">
                                    <i class="fas fa-file-pdf mr-1"></i>Estudios
                                </a>
                            </div>

                            <!-- Inscribir Segunda Carrera (Multi-Carrera) -->
                            <div class="card border-success mb-3">
                                <div class="card-body py-2 px-3">
                                    <h6 class="font-weight-bold text-success mb-2"><i class="fas fa-plus-circle mr-1"></i>Inscribir en Segunda Carrera / Carrera Simultánea</h6>
                                    <form method="POST" class="form-row align-items-end">
                                        <input type="hidden" name="accion" value="agregar_segunda_carrera">
                                        <input type="hidden" name="id_estudiante" value="<?= (int)$estudianteEncontrado['id'] ?>">
                                        <input type="hidden" name="cedula" value="<?= htmlspecialchars($estudianteEncontrado['idusuario']) ?>">
                                        <div class="col-md-7 mb-2">
                                            <select name="segunda_carrera" class="form-control form-control-sm" required>
                                                <option value="">-- Seleccionar nueva carrera --</option>
                                                <?php foreach ($carreras as $c): ?>
                                                    <option value="<?= (int)$c['id_carrera'] ?>"><?= htmlspecialchars($c['nombre_carrera']) ?> <?= $c['cod_pensum'] ? '(' . htmlspecialchars($c['cod_pensum']) . ')' : '' ?></option>
                                                <?php endforeach; ?>
                                            </select>
                                        </div>
                                        <div class="col-md-5 mb-2">
                                            <div class="custom-control custom-checkbox small mb-1">
                                                <input type="checkbox" class="custom-control-input" id="chkPrincipal" name="hacer_principal" value="1" checked>
                                                <label class="custom-control-label" for="chkPrincipal">Fijar como carrera activa</label>
                                            </div>
                                            <button type="submit" class="btn btn-success btn-sm btn-block font-weight-bold">
                                                Añadir Segunda Carrera
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            </div>

                            <!-- Cambio de Carrera -->
                            <form method="POST" class="form-row align-items-end mb-3">
                                <input type="hidden" name="accion" value="cambiar_carrera">
                                <input type="hidden" name="id_estudiante" value="<?= (int)$estudianteEncontrado['id'] ?>">
                                <input type="hidden" name="cedula" value="<?= htmlspecialchars($estudianteEncontrado['idusuario']) ?>">
                                <div class="col-md-8">
                                    <label class="small font-weight-bold mb-1">Cambio de carrera (reemplaza carrera en curso):</label>
                                    <select name="nueva_carrera" class="form-control form-control-sm" required>
                                        <option value="">-- Seleccionar Carrera --</option>
                                        <?php foreach ($carreras as $c): ?>
                                            <option value="<?= (int)$c['id_carrera'] ?>" <?= ((int)$c['id_carrera'] === (int)$estudianteEncontrado['carrera']) ? 'selected' : '' ?>>
                                                <?= htmlspecialchars($c['nombre_carrera']) ?> <?= $c['cod_pensum'] ? '(' . htmlspecialchars($c['cod_pensum']) . ')' : '' ?>
                                            </option>
                                        <?php endforeach; ?>
                                    </select>
                                </div>
                                <div class="col-md-4">
                                    <button type="submit" class="btn btn-warning btn-sm btn-block font-weight-bold">
                                        <i class="fas fa-exchange-alt mr-1"></i>Cambiar Carrera
                                    </button>
                                </div>
                            </form>

                            <!-- Registrar Equivalencia / Acreditación -->
                            <div class="card border-info">
                                <div class="card-body py-2 px-3">
                                    <h6 class="font-weight-bold text-info mb-2"><i class="fas fa-balance-scale mr-1"></i>Registrar Equivalencia / Reconocimiento de UC</h6>
                                    <form method="POST" class="form-row align-items-end">
                                        <input type="hidden" name="accion" value="registrar_equivalencia">
                                        <input type="hidden" name="id_estudiante" value="<?= (int)$estudianteEncontrado['id'] ?>">
                                        <input type="hidden" name="cedula" value="<?= htmlspecialchars($estudianteEncontrado['idusuario']) ?>">
                                        <div class="col-md-6 mb-2">
                                            <label class="small mb-0">Unidad Curricular:</label>
                                            <select name="id_materia" class="form-control form-control-sm" required>
                                                <option value="">-- Seleccione materia --</option>
                                                <?php foreach ($materiasEquiv as $m): ?>
                                                    <option value="<?= (int)$m['id_materia'] ?>">
                                                        [<?= htmlspecialchars($m['pensum_origen'] ?? '') ?> T<?= (int)$m['trayecto'] ?>] <?= htmlspecialchars($m['cod_materia']) ?> - <?= htmlspecialchars($m['nombre_materia']) ?>
                                                    </option>
                                                <?php endforeach; ?>
                                            </select>
                                        </div>
                                        <div class="col-md-3 mb-2">
                                            <label class="small mb-0">Período:</label>
                                            <select name="id_periodo" class="form-control form-control-sm" required>
                                                <?php foreach ($periodos as $p): ?>
                                                    <option value="<?= (int)$p['id_periodo'] ?>"><?= htmlspecialchars($p['nombre_periodo']) ?></option>
                                                <?php endforeach; ?>
                                            </select>
                                        </div>
                                        <div class="col-md-3 mb-2">
                                            <label class="small mb-0">Nota (12-20):</label>
                                            <div class="input-group input-group-sm">
                                                <input type="number" name="nota_equivalencia" min="12" max="20" value="16" class="form-control" required>
                                                <div class="input-group-append">
                                                    <button type="submit" class="btn btn-info font-weight-bold">Acreditar</button>
                                                </div>
                                            </div>
                                        </div>
                                    </form>
                                </div>
                            </div>

                            <!-- Marcar como Graduado / Egresado -->
                            <div class="card border-secondary mt-3">
                                <div class="card-body py-2 px-3">
                                    <h6 class="font-weight-bold text-dark mb-2"><i class="fas fa-graduation-cap mr-1 text-success"></i>Marcar como Graduado / Egresado</h6>
                                    <form method="POST" class="form-row align-items-end" onsubmit="return confirm('¿Confirmas registrar a este estudiante como GRADUADO / EGRESADO?');">
                                        <input type="hidden" name="accion" value="marcar_graduado">
                                        <input type="hidden" name="id_estudiante" value="<?= (int)$estudianteEncontrado['id'] ?>">
                                        <input type="hidden" name="cedula" value="<?= htmlspecialchars($estudianteEncontrado['idusuario']) ?>">
                                        <div class="col-md-5 mb-2">
                                            <label class="small mb-0">Carrera:</label>
                                            <select name="carrera_graduacion" class="form-control form-control-sm" required>
                                                <?php foreach ($carreras as $c): ?>
                                                    <option value="<?= (int)$c['id_carrera'] ?>" <?= ((int)$c['id_carrera'] === (int)$estudianteEncontrado['carrera']) ? 'selected' : '' ?>>
                                                        <?= htmlspecialchars($c['nombre_carrera']) ?>
                                                    </option>
                                                <?php endforeach; ?>
                                            </select>
                                        </div>
                                        <div class="col-md-3 mb-2">
                                            <label class="small mb-0">Nivel:</label>
                                            <select name="nivel_graduacion" class="form-control form-control-sm">
                                                <option value="egresado_tsu">TSU</option>
                                                <option value="egresado_ing">Ing. / Lic.</option>
                                            </select>
                                        </div>
                                        <div class="col-md-4 mb-2">
                                            <label class="small mb-0">Fecha de Grado:</label>
                                            <div class="input-group input-group-sm">
                                                <input type="date" name="fecha_graduacion" value="<?= date('Y-m-d') ?>" class="form-control" required>
                                                <div class="input-group-append">
                                                    <button type="submit" class="btn btn-success font-weight-bold">Graduar</button>
                                                </div>
                                            </div>
                                        </div>
                                    </form>
                                </div>
                            </div>
                        </div>
                    <?php endif; ?>
                </div>
            </div>
        </div>

        <!-- COLUMNA DERECHA: Copiar Sección a otro Período -->
        <div class="col-lg-5 mb-4">
            <div class="card shadow-sm border-0">
                <div class="card-header bg-dark text-white font-weight-bold">
                    <i class="fas fa-copy mr-2"></i>Copiar Sección a Nuevo Período
                </div>
                <div class="card-body">
                    <form method="POST">
                        <input type="hidden" name="accion" value="copiar_seccion">
                        <div class="form-group">
                            <label class="small font-weight-bold">Sección de Origen:</label>
                            <select name="id_seccion_origen" class="form-control form-control-sm" required>
                                <option value="">-- Seleccione una sección --</option>
                                <?php foreach ($secciones as $s): ?>
                                    <option value="<?= (int)$s['id_seccion'] ?>">
                                        [<?= htmlspecialchars($s['nombre_periodo'] ?? 'S/P') ?>] <?= htmlspecialchars($s['codigo_seccion']) ?> — <?= htmlspecialchars($s['nombre_carrera'] ?? '') ?> (<?= (int)$s['total_est'] ?> est.)
                                    </option>
                                <?php endforeach; ?>
                            </select>
                        </div>

                        <div class="form-group">
                            <label class="small font-weight-bold">Período Académico Destino:</label>
                            <select name="id_periodo_destino" class="form-control form-control-sm" required>
                                <option value="">-- Seleccione período destino --</option>
                                <?php foreach ($periodos as $p): ?>
                                    <option value="<?= (int)$p['id_periodo'] ?>">
                                        <?= htmlspecialchars($p['nombre_periodo']) ?> <?= ((int)$p['activo'] === 1) ? '(ACTIVO)' : '' ?>
                                    </option>
                                <?php endforeach; ?>
                            </select>
                        </div>

                        <div class="form-group">
                            <label class="small font-weight-bold">Nuevo Código de Sección (opcional):</label>
                            <input type="text" name="nuevo_codigo" class="form-control form-control-sm" placeholder="Dejar vacío para mantener el mismo código">
                        </div>

                        <button type="submit" class="btn btn-dark btn-sm btn-block font-weight-bold">
                            <i class="fas fa-clone mr-1"></i>Copiar Sección y Estudiantes
                        </button>
                    </form>
                </div>
            </div>

            <!-- Depuración Automática de Estudiantes Inactivos -->
            <div class="card shadow-sm border-0 mt-4">
                <div class="card-header bg-warning text-dark font-weight-bold">
                    <i class="fas fa-user-clock mr-2"></i>Cierre de Período: Depurar Estudiantes Sin Actividad
                </div>
                <div class="card-body">
                    <p class="small text-muted mb-2">
                        Pasa automáticamente a <strong>INACTIVO</strong> únicamente a los estudiantes sin inscripciones ni notas en los últimos períodos (nunca afecta admins ni docentes). Cualquier estudiante inactivo se <strong>reactiva automáticamente</strong> al inscribirse en una sección o materia.
                    </p>

                    <form method="GET" class="form-inline mb-3">
                        <label class="small font-weight-bold mr-2">Evaluar últimos:</label>
                        <select name="ultimos_periodos" class="form-control form-control-sm mr-2" onchange="this.form.submit()">
                            <option value="1" <?= $nPeriodosPreview === 1 ? 'selected' : '' ?>>1 período (solo el activo)</option>
                            <option value="2" <?= $nPeriodosPreview === 2 ? 'selected' : '' ?>>2 períodos recientes</option>
                            <option value="3" <?= $nPeriodosPreview === 3 ? 'selected' : '' ?>>3 períodos recientes</option>
                        </select>
                        <?php if ($cedulaBusqueda !== ''): ?>
                            <input type="hidden" name="cedula" value="<?= htmlspecialchars($cedulaBusqueda) ?>">
                        <?php endif; ?>
                    </form>

                    <?php if (!empty($previewDepuracion['ok'])): ?>
                        <?php $nombresPer = implode(', ', array_column($previewDepuracion['periodos'], 'nombre_periodo')); ?>
                        <div class="border rounded p-2 bg-light small mb-3">
                            <div><strong>Períodos evaluados:</strong> <?= htmlspecialchars($nombresPer) ?></div>
                            <div class="d-flex justify-content-between mt-2 text-center">
                                <div class="px-2">
                                    <div class="font-weight-bold text-primary"><?= number_format($previewDepuracion['activos_totales']) ?></div>
                                    <div class="text-muted">Activos hoy</div>
                                </div>
                                <div class="px-2">
                                    <div class="font-weight-bold text-success"><?= number_format($previewDepuracion['con_actividad']) ?></div>
                                    <div class="text-muted">Con actividad</div>
                                </div>
                                <div class="px-2">
                                    <div class="font-weight-bold text-danger"><?= number_format($previewDepuracion['sin_actividad']) ?></div>
                                    <div class="text-muted">A desactivar</div>
                                </div>
                            </div>
                        </div>

                        <form method="POST" onsubmit="return confirm('¿Deseas pasar a INACTIVO a <?= (int)$previewDepuracion['sin_actividad'] ?> estudiante(s) sin actividad en <?= htmlspecialchars($nombresPer, ENT_QUOTES) ?>? Se reactivarán automáticamente si vuelven a inscribirse.');">
                            <input type="hidden" name="accion" value="depurar_inactivos">
                            <input type="hidden" name="ultimos_periodos" value="<?= (int)$nPeriodosPreview ?>">
                            <button type="submit" class="btn btn-warning btn-sm btn-block font-weight-bold text-dark" <?= $previewDepuracion['sin_actividad'] <= 0 ? 'disabled' : '' ?>>
                                <i class="fas fa-user-slash mr-1"></i>
                                <?= $previewDepuracion['sin_actividad'] > 0
                                    ? 'Desactivar ' . number_format($previewDepuracion['sin_actividad']) . ' estudiante(s) sin actividad'
                                    : 'No hay estudiantes sin actividad por depurar' ?>
                            </button>
                        </form>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </div>
</div>

<?php include __DIR__ . '/../' . $perfilActual . '/includes/footer.php'; ?>
