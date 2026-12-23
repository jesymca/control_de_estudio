<?php
/**
 * Módulo Centralizado de "Mi Perfil" para todos los paneles del sistema
 * (admin, super_user, director_de_carrera, docente, estudiante).
 * Evita duplicación de código según NO_DUPLICAR_CODIGO.md.
 */
error_reporting(E_ALL);
ini_set('display_errors', '1');

require_once __DIR__ . '/functions.php';

if (!isLoggedIn()) {
    $_SESSION['msg'] = "Debe iniciar sesión para acceder a su perfil";
    header('Location: ../login.php');
    exit;
}

$PANEL_ACTUAL = $PANEL_ACTUAL ?? ($_SESSION['current_profile'] ?? 'estudiante');
$panelesValidos = ['admin', 'super_user', 'director_de_carrera', 'docente', 'estudiante'];
if (!in_array($PANEL_ACTUAL, $panelesValidos, true)) {
    $PANEL_ACTUAL = 'estudiante';
}

$userId = (int)($_SESSION['user']['id'] ?? 0);
if ($userId <= 0) {
    header('Location: ../login.php');
    exit;
}

$h = function ($v): string {
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES, 'UTF-8');
};

$mensajePerfil = '';
$tipoMensajePerfil = 'success';
$tabActiva = trim((string)($_REQUEST['tab'] ?? 'datos'));
if (!in_array($tabActiva, ['datos', 'ubicacion', 'seguridad'], true)) {
    $tabActiva = 'datos';
}

// =========================================================================
// PROCESAR ACCIONES POST
// =========================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $accion = $_POST['accion'] ?? '';

    // 1. Actualizar datos personales y correo
    if ($accion === 'actualizar_datos') {
        $tabActiva = 'datos';
        $email       = trim((string)($_POST['email'] ?? ''));
        $tlf         = trim((string)($_POST['tlf'] ?? ''));
        $cel         = trim((string)($_POST['cel'] ?? ''));
        $numTelfOpc  = trim((string)($_POST['num_telf_opc'] ?? ''));
        $fechaNac    = trim((string)($_POST['fecha_nac'] ?? ''));
        $genero      = trim((string)($_POST['genero'] ?? ''));
        $edoCivil    = trim((string)($_POST['edo_civil'] ?? ''));

        $errores = [];
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errores[] = "El formato del correo electrónico no es válido.";
        }
        if ($email !== '') {
            $chkEmail = $db->prepare("SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1");
            $chkEmail->bind_param("si", $email, $userId);
            $chkEmail->execute();
            if ($chkEmail->get_result()->num_rows > 0) {
                $errores[] = "Ese correo electrónico ya está registrado por otro usuario.";
            }
            $chkEmail->close();
        }
        if ($fechaNac !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaNac)) {
            $errores[] = "La fecha de nacimiento no tiene un formato válido.";
        }

        if (!empty($errores)) {
            $mensajePerfil = implode('<br>', $errores);
            $tipoMensajePerfil = 'danger';
        } else {
            $emailDb = $email !== '' ? $email : null;
            $fnDb    = $fechaNac !== '' ? $fechaNac : null;
            $stmt = $db->prepare("
                UPDATE users
                SET email = ?, tlf = ?, cel = ?, num_telf_opc = ?, fecha_nac = ?, genero = ?, edo_civil = ?
                WHERE id = ?
            ");
            $stmt->bind_param("sssssssi", $emailDb, $tlf, $cel, $numTelfOpc, $fnDb, $genero, $edoCivil, $userId);
            if ($stmt->execute()) {
                $mensajePerfil = "Datos personales y correo actualizados correctamente.";
                $tipoMensajePerfil = 'success';
                if (function_exists('registrarAuditoria')) {
                    registrarAuditoria('UPDATE', 'users', $userId, null, ['email' => $emailDb, 'cel' => $cel], 'Mi Perfil', 'Actualización de datos personales');
                }
            } else {
                $mensajePerfil = "No se pudieron guardar los datos personales.";
                $tipoMensajePerfil = 'danger';
            }
            $stmt->close();
        }
    }

    // 2. Actualizar ubicación y dirección
    elseif ($accion === 'actualizar_ubicacion') {
        $tabActiva = 'ubicacion';
        $estado    = trim((string)($_POST['estado'] ?? ''));
        $ciudad    = trim((string)($_POST['ciudad'] ?? ''));
        $municipio = trim((string)($_POST['municipio'] ?? ''));
        $parroquia = trim((string)($_POST['parroquia'] ?? ''));
        $direccion = trim((string)($_POST['direccion'] ?? ''));
        $casaapto  = trim((string)($_POST['casaapto'] ?? ''));
        $puntoRef  = trim((string)($_POST['punto_referencia'] ?? ''));

        $stmt = $db->prepare("
            UPDATE users
            SET estado = ?, ciudad = ?, municipio = ?, parroquia = ?, direccion = ?, casaapto = ?, punto_referencia = ?
            WHERE id = ?
        ");
        $stmt->bind_param("sssssssi", $estado, $ciudad, $municipio, $parroquia, $direccion, $casaapto, $puntoRef, $userId);
        if ($stmt->execute()) {
            $mensajePerfil = "Datos de ubicación y dirección actualizados correctamente.";
            $tipoMensajePerfil = 'success';
            if (function_exists('registrarAuditoria')) {
                registrarAuditoria('UPDATE', 'users', $userId, null, ['estado' => $estado, 'ciudad' => $ciudad], 'Mi Perfil', 'Actualización de ubicación');
            }
        } else {
            $mensajePerfil = "No se pudo actualizar la ubicación.";
            $tipoMensajePerfil = 'danger';
        }
        $stmt->close();
    }

    // 3. Cambiar contraseña
    elseif ($accion === 'cambiar_password') {
        $tabActiva = 'seguridad';
        $pwdActual    = (string)($_POST['password_actual'] ?? '');
        $pwdNueva     = (string)($_POST['password_nueva'] ?? '');
        $pwdConfirmar = (string)($_POST['password_confirmar'] ?? '');

        $stmtGet = $db->prepare("SELECT password FROM users WHERE id = ? LIMIT 1");
        $stmtGet->bind_param("i", $userId);
        $stmtGet->execute();
        $rowPwd = $stmtGet->get_result()->fetch_assoc();
        $stmtGet->close();

        if (!$rowPwd || !password_verify($pwdActual, (string)$rowPwd['password'])) {
            $mensajePerfil = "La contraseña actual es incorrecta.";
            $tipoMensajePerfil = 'danger';
        } elseif (strlen($pwdNueva) < 6) {
            $mensajePerfil = "La nueva contraseña debe tener al menos 6 caracteres.";
            $tipoMensajePerfil = 'danger';
        } elseif ($pwdNueva !== $pwdConfirmar) {
            $mensajePerfil = "La nueva contraseña y su confirmación no coinciden.";
            $tipoMensajePerfil = 'danger';
        } else {
            $hashNuevo = password_hash($pwdNueva, PASSWORD_DEFAULT);
            $stmtUpd = $db->prepare("UPDATE users SET password = ? WHERE id = ?");
            $stmtUpd->bind_param("si", $hashNuevo, $userId);
            if ($stmtUpd->execute()) {
                $mensajePerfil = "Contraseña actualizada correctamente. Ya puedes usar tu nueva clave en el próximo inicio de sesión.";
                $tipoMensajePerfil = 'success';
                if (function_exists('registrarAuditoria')) {
                    registrarAuditoria('UPDATE', 'users', $userId, null, ['accion' => 'cambio_password'], 'Mi Perfil', 'Cambio de contraseña desde Mi Perfil');
                }
            } else {
                $mensajePerfil = "Error al actualizar la contraseña.";
                $tipoMensajePerfil = 'danger';
            }
            $stmtUpd->close();
        }
    }
}

// =========================================================================
// CARGAR DATOS ACTUALIZADOS DEL USUARIO Y SINCRONIZAR SESIÓN
// =========================================================================
$stmtU = $db->prepare("
    SELECT u.*, c.nombre_carrera
    FROM users u
    LEFT JOIN carreras c ON (u.carrera = c.id_carrera OR u.carrera = c.cod_carrera)
    WHERE u.id = ?
    LIMIT 1
");
$stmtU->bind_param("i", $userId);
$stmtU->execute();
$usuario = $stmtU->get_result()->fetch_assoc();
$stmtU->close();

if ($usuario) {
    foreach (['email', 'tlf', 'cel', 'num_telf_opc', 'fecha_nac', 'genero', 'edo_civil', 'estado', 'ciudad', 'municipio', 'parroquia', 'direccion', 'casaapto', 'punto_referencia', 'password'] as $campoSync) {
        if (array_key_exists($campoSync, $usuario)) {
            $_SESSION['user'][$campoSync] = $usuario[$campoSync];
        }
    }
}

// Detectar si todavía tiene su contraseña temporal (cédula numérica)
$rawCed = trim((string)($usuario['idusuario'] ?: $usuario['username']));
$cedDigits = ltrim(preg_replace('/[^0-9]/', '', $rawCed), '0');
$tieneClaveTemporal = ($cedDigits !== '' && !empty($usuario['password']) && password_verify($cedDigits, (string)$usuario['password']));

// Edad dinámica desde fecha_nac
$edadActual = null;
if (!empty($usuario['fecha_nac']) && $usuario['fecha_nac'] !== '0000-00-00') {
    try {
        $edadActual = (new DateTime($usuario['fecha_nac']))->diff(new DateTime())->y;
    } catch (Exception $e) {}
}

// Iniciales para avatar institucional
$partesNom = preg_split('/\s+/', trim((string)($usuario['nombre'] ?? 'U')));
$iniciales = strtoupper(mb_substr($partesNom[0] ?? 'U', 0, 1) . mb_substr($partesNom[1] ?? '', 0, 1));

$rolesBadges = [];
if (!empty($usuario['super_user'])) $rolesBadges[] = ['Super Usuario', 'dark'];
if (!empty($usuario['admin']))      $rolesBadges[] = ['Administrador', 'primary'];
if (!empty($usuario['usuario']) || !empty($usuario['gestion_director_carrera'])) $rolesBadges[] = ['Director de Carrera', 'info'];
if (!empty($usuario['docente']))    $rolesBadges[] = ['Docente', 'warning'];
if (!empty($usuario['estudiante'])) $rolesBadges[] = ['Estudiante', 'success'];

$titulopag = "Mi Perfil";
include __DIR__ . '/../' . $PANEL_ACTUAL . '/includes/head.php';
?>

<style>
.perfil-hero {
    background: linear-gradient(135deg, #0d47a1 0%, #1976d2 60%, #00acc1 100%);
    color: #fff;
    border-radius: 14px;
}
.perfil-avatar {
    width: 108px;
    height: 108px;
    border-radius: 50%;
    object-fit: cover;
    border: 4px solid rgba(255,255,255,.85);
    box-shadow: 0 6px 18px rgba(0,0,0,.18);
    background: rgba(255,255,255,.18);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 2.1rem;
    font-weight: 700;
    color: #fff;
    margin: 0 auto;
}
.perfil-tab-btn {
    cursor: pointer;
    font-weight: 600;
}
</style>

<div class="container-fluid py-4 px-3 px-md-4">
    <!-- Banner Superior -->
    <div class="perfil-hero p-4 mb-4 shadow-sm d-flex justify-content-between align-items-center flex-wrap" style="gap:12px;">
        <div>
            <h3 class="font-weight-bold mb-1"><i class="fas fa-id-card mr-2"></i>Mi Perfil</h3>
            <p class="mb-0" style="opacity:.88;">Administra tu información personal, ubicación, correo electrónico y contraseña de acceso.</p>
        </div>
        <a href="home.php" class="btn btn-light btn-sm font-weight-bold text-primary shadow-sm">
            <i class="fas fa-arrow-left mr-1"></i> Volver al Panel
        </a>
    </div>

    <?php if ($tieneClaveTemporal): ?>
        <div class="alert alert-warning border-warning shadow-sm d-flex align-items-center justify-content-between flex-wrap" style="gap:10px;">
            <div>
                <i class="fas fa-shield-alt mr-2"></i>
                <strong>Contraseña temporal detectada:</strong> actualmente tu clave es tu número de cédula. Por tu seguridad, te recomendamos cambiarla en la pestaña <strong>Seguridad / Contraseña</strong>.
            </div>
            <button type="button" class="btn btn-sm btn-warning font-weight-bold text-dark" onclick="window.__activarTabPerfil('seguridad')">
                <i class="fas fa-key mr-1"></i> Cambiar Ahora
            </button>
        </div>
    <?php endif; ?>

    <?php if ($mensajePerfil !== ''): ?>
        <div class="alert alert-<?= $h($tipoMensajePerfil) ?> alert-dismissible fade show shadow-sm">
            <?= $mensajePerfil ?>
            <button type="button" class="close" data-dismiss="alert">&times;</button>
        </div>
    <?php endif; ?>

    <div class="row">
        <!-- Columna Izquierda: Tarjeta de Resumen -->
        <div class="col-lg-4 mb-4">
            <div class="card border-0 shadow-sm" style="border-radius:14px; overflow:hidden;">
                <div class="p-4 text-center" style="background: linear-gradient(180deg, #1565c0 0%, #1e88e5 100%); color:#fff;">
                    <div class="perfil-avatar mb-3"><?= $h($iniciales) ?></div>
                    <h5 class="font-weight-bold mb-1"><?= $h($usuario['nombre'] ?? $usuario['username']) ?></h5>
                    <div class="small" style="opacity:.9;">C.I: <strong><?= $h($usuario['idusuario'] ?: $usuario['username']) ?></strong></div>
                    <div class="mt-2">
                        <?php foreach ($rolesBadges as [$rNom, $rCls]): ?>
                            <span class="badge badge-<?= $rCls ?> px-2 py-1 mr-1 mb-1"><?= $h($rNom) ?></span>
                        <?php endforeach; ?>
                    </div>
                </div>

                <div class="card-body">
                    <ul class="list-unstyled small mb-0">
                        <li class="mb-2 d-flex justify-content-between">
                            <span class="text-muted"><i class="fas fa-user mr-1"></i>Usuario:</span>
                            <code><?= $h($usuario['username']) ?></code>
                        </li>
                        <li class="mb-2 d-flex justify-content-between">
                            <span class="text-muted"><i class="fas fa-envelope mr-1"></i>Correo:</span>
                            <strong class="text-truncate ml-2" style="max-width:190px;"><?= $h($usuario['email'] ?: 'Sin registrar') ?></strong>
                        </li>
                        <?php if (!empty($usuario['nombre_carrera'])): ?>
                            <li class="mb-2 d-flex justify-content-between">
                                <span class="text-muted"><i class="fas fa-graduation-cap mr-1"></i>Carrera:</span>
                                <strong class="text-right ml-2"><?= $h($usuario['nombre_carrera']) ?></strong>
                            </li>
                        <?php endif; ?>
                        <li class="mb-2 d-flex justify-content-between">
                            <span class="text-muted"><i class="fas fa-birthday-cake mr-1"></i>Nacimiento:</span>
                            <span>
                                <?php if (!empty($usuario['fecha_nac']) && $usuario['fecha_nac'] !== '0000-00-00'): ?>
                                    <?= date('d/m/Y', strtotime($usuario['fecha_nac'])) ?>
                                    <?= $edadActual !== null ? ' (' . $edadActual . ' años)' : '' ?>
                                <?php else: ?>
                                    <span class="text-muted">No registrada</span>
                                <?php endif; ?>
                            </span>
                        </li>
                        <li class="d-flex justify-content-between">
                            <span class="text-muted"><i class="fas fa-check-circle mr-1"></i>Estado:</span>
                            <span class="badge badge-<?= ((int)($usuario['status'] ?? 1) === 1) ? 'success' : 'secondary' ?>">
                                <?= ((int)($usuario['status'] ?? 1) === 1) ? 'Activo' : 'Inactivo' ?>
                            </span>
                        </li>
                    </ul>
                </div>
            </div>
        </div>

        <!-- Columna Derecha: Pestañas de Edición -->
        <div class="col-lg-8 mb-4">
            <div class="card border-0 shadow-sm" style="border-radius:14px;">
                <div class="card-header bg-white pt-3 pb-0 border-bottom">
                    <ul class="nav nav-tabs card-header-tabs" id="perfilTabs">
                        <li class="nav-item">
                            <a class="nav-link perfil-tab-btn <?= $tabActiva === 'datos' ? 'active' : '' ?>" data-tab="datos" href="#pane-datos">
                                <i class="fas fa-user-edit mr-1 text-primary"></i> Datos Personales y Correo
                            </a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link perfil-tab-btn <?= $tabActiva === 'ubicacion' ? 'active' : '' ?>" data-tab="ubicacion" href="#pane-ubicacion">
                                <i class="fas fa-map-marker-alt mr-1 text-info"></i> Ubicación y Dirección
                            </a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link perfil-tab-btn <?= $tabActiva === 'seguridad' ? 'active' : '' ?>" data-tab="seguridad" href="#pane-seguridad">
                                <i class="fas fa-lock mr-1 text-warning"></i> Seguridad / Contraseña
                            </a>
                        </li>
                    </ul>
                </div>

                <div class="card-body p-4">
                    <!-- PESTAÑA 1: DATOS PERSONALES Y CORREO -->
                    <div class="perfil-pane" id="pane-datos" style="<?= $tabActiva === 'datos' ? '' : 'display:none;' ?>">
                        <form method="POST">
                            <input type="hidden" name="accion" value="actualizar_datos">
                            <div class="form-row">
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Nombre Completo</label>
                                    <input type="text" class="form-control bg-light" value="<?= $h($usuario['nombre']) ?>" readonly>
                                    <small class="text-muted">Para correcciones de nombre o cédula acude a Control de Estudios.</small>
                                </div>
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Correo Electrónico</label>
                                    <input type="email" name="email" class="form-control" value="<?= $h($usuario['email']) ?>" placeholder="ejemplo@correo.com">
                                </div>
                            </div>

                            <div class="form-row">
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Teléfono Celular</label>
                                    <input type="text" name="cel" class="form-control" value="<?= $h($usuario['cel']) ?>" placeholder="0414-1234567">
                                </div>
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Teléfono Fijo</label>
                                    <input type="text" name="tlf" class="form-control" value="<?= $h($usuario['tlf']) ?>" placeholder="0242-1234567">
                                </div>
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Teléfono Alternativo</label>
                                    <input type="text" name="num_telf_opc" class="form-control" value="<?= $h($usuario['num_telf_opc']) ?>" placeholder="Opcional">
                                </div>
                            </div>

                            <div class="form-row">
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Fecha de Nacimiento</label>
                                    <input type="date" name="fecha_nac" class="form-control" value="<?= ($usuario['fecha_nac'] && $usuario['fecha_nac'] !== '0000-00-00') ? $h($usuario['fecha_nac']) : '' ?>">
                                </div>
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Género</label>
                                    <select name="genero" class="form-control">
                                        <option value="">Seleccione...</option>
                                        <option value="Masculino" <?= (strcasecmp((string)$usuario['genero'], 'Masculino') === 0) ? 'selected' : '' ?>>Masculino</option>
                                        <option value="Femenino" <?= (strcasecmp((string)$usuario['genero'], 'Femenino') === 0) ? 'selected' : '' ?>>Femenino</option>
                                    </select>
                                </div>
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Estado Civil</label>
                                    <select name="edo_civil" class="form-control">
                                        <option value="">Seleccione...</option>
                                        <?php foreach (['Soltero', 'Casado', 'Divorciado', 'Viudo', 'Concubinato'] as $ec): ?>
                                            <option value="<?= $ec ?>" <?= (strcasecmp((string)($usuario['edo_civil'] ?? ''), $ec) === 0) ? 'selected' : '' ?>><?= $ec ?></option>
                                        <?php endforeach; ?>
                                    </select>
                                </div>
                            </div>

                            <div class="text-right mt-2">
                                <button type="submit" class="btn btn-primary font-weight-bold px-4">
                                    <i class="fas fa-save mr-1"></i> Guardar Datos Personales
                                </button>
                            </div>
                        </form>
                    </div>

                    <!-- PESTAÑA 2: UBICACIÓN Y DIRECCIÓN -->
                    <div class="perfil-pane" id="pane-ubicacion" style="<?= $tabActiva === 'ubicacion' ? '' : 'display:none;' ?>">
                        <form method="POST">
                            <input type="hidden" name="accion" value="actualizar_ubicacion">
                            <div class="form-row">
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Estado</label>
                                    <input type="text" name="estado" class="form-control" value="<?= $h($usuario['estado']) ?>" placeholder="Ej: Carabobo">
                                </div>
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Ciudad</label>
                                    <input type="text" name="ciudad" class="form-control" value="<?= $h($usuario['ciudad']) ?>" placeholder="Ej: Puerto Cabello">
                                </div>
                            </div>

                            <div class="form-row">
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Municipio</label>
                                    <input type="text" name="municipio" class="form-control" value="<?= $h($usuario['municipio']) ?>" placeholder="Ej: Puerto Cabello">
                                </div>
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Parroquia</label>
                                    <input type="text" name="parroquia" class="form-control" value="<?= $h($usuario['parroquia']) ?>" placeholder="Ej: Fraternidad">
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="small font-weight-bold">Dirección Completa</label>
                                <textarea name="direccion" rows="2" class="form-control" placeholder="Urbanización / Sector, Calle, Avenida..."><?= $h($usuario['direccion']) ?></textarea>
                            </div>

                            <div class="form-row">
                                <div class="form-group col-md-4">
                                    <label class="small font-weight-bold">Casa / Apto</label>
                                    <input type="text" name="casaapto" class="form-control" value="<?= $h($usuario['casaapto']) ?>" placeholder="Ej: Casa N° 12">
                                </div>
                                <div class="form-group col-md-8">
                                    <label class="small font-weight-bold">Punto de Referencia</label>
                                    <input type="text" name="punto_referencia" class="form-control" value="<?= $h($usuario['punto_referencia']) ?>" placeholder="Ej: Frente a la plaza...">
                                </div>
                            </div>

                            <div class="text-right mt-2">
                                <button type="submit" class="btn btn-info font-weight-bold px-4">
                                    <i class="fas fa-map-marked-alt mr-1"></i> Guardar Ubicación
                                </button>
                            </div>
                        </form>
                    </div>

                    <!-- PESTAÑA 3: SEGURIDAD / CAMBIAR CONTRASEÑA -->
                    <div class="perfil-pane" id="pane-seguridad" style="<?= $tabActiva === 'seguridad' ? '' : 'display:none;' ?>">
                        <form method="POST">
                            <input type="hidden" name="accion" value="cambiar_password">
                            <div class="form-group">
                                <label class="small font-weight-bold">Contraseña Actual</label>
                                <div class="input-group">
                                    <input type="password" name="password_actual" id="pwdActual" class="form-control" placeholder="Si aún no la has cambiado, es tu número de cédula" required>
                                    <div class="input-group-append">
                                        <button type="button" class="btn btn-outline-secondary btn-toggle-pwd" data-target="pwdActual"><i class="fas fa-eye"></i></button>
                                    </div>
                                </div>
                            </div>

                            <div class="form-row">
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Nueva Contraseña</label>
                                    <div class="input-group">
                                        <input type="password" name="password_nueva" id="pwdNueva" class="form-control" minlength="6" placeholder="Mínimo 6 caracteres" required>
                                        <div class="input-group-append">
                                            <button type="button" class="btn btn-outline-secondary btn-toggle-pwd" data-target="pwdNueva"><i class="fas fa-eye"></i></button>
                                        </div>
                                    </div>
                                </div>
                                <div class="form-group col-md-6">
                                    <label class="small font-weight-bold">Confirmar Nueva Contraseña</label>
                                    <div class="input-group">
                                        <input type="password" name="password_confirmar" id="pwdConfirmar" class="form-control" minlength="6" placeholder="Repite tu nueva contraseña" required>
                                        <div class="input-group-append">
                                            <button type="button" class="btn btn-outline-secondary btn-toggle-pwd" data-target="pwdConfirmar"><i class="fas fa-eye"></i></button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="text-right mt-2">
                                <button type="submit" class="btn btn-warning text-dark font-weight-bold px-4">
                                    <i class="fas fa-key mr-1"></i> Actualizar Contraseña
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function() {
    function activarTab(nombre) {
        document.querySelectorAll('#perfilTabs a[data-tab]').forEach(function(a) {
            a.classList.toggle('active', a.getAttribute('data-tab') === nombre);
        });
        document.querySelectorAll('.perfil-pane').forEach(function(p) {
            p.style.display = (p.id === 'pane-' + nombre) ? '' : 'none';
        });
    }
    window.__activarTabPerfil = activarTab;

    document.querySelectorAll('#perfilTabs a[data-tab]').forEach(function(a) {
        a.addEventListener('click', function(e) {
            e.preventDefault();
            activarTab(a.getAttribute('data-tab'));
        });
    });

    document.querySelectorAll('.btn-toggle-pwd').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var inp = document.getElementById(btn.getAttribute('data-target'));
            var ico = btn.querySelector('i');
            if (!inp || !ico) return;
            var vis = inp.type === 'text';
            inp.type = vis ? 'password' : 'text';
            ico.className = vis ? 'fas fa-eye' : 'fas fa-eye-slash';
        });
    });
});
</script>

<?php include __DIR__ . '/../' . $PANEL_ACTUAL . '/includes/footer.php'; ?>
