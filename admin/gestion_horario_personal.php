<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Gestión de Horarios por Personal";
include('../funciones/functions.php');

//CARGAR PERMISOS
cargarPermisosUsuario();
verificarPermiso('horario_personal');

// LLAMAR A LA FUNCIÓN DE VISITA
visita();

// Procesar formulario
if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    if (isset($_POST['asignar'])) {
        $id_usuario = $_POST['id_usuario'];
        $id_tipo_horario = $_POST['id_tipo_horario'];
        
        $resultado = asignarTipoHorarioUsuario($db, $id_usuario, $id_tipo_horario);
        $mensaje = $resultado ? "Horario asignado correctamente." : "Error: Esta relación ya existe o hubo un problema.";
    } elseif (isset($_POST['editar'])) {
        $id_relacion = $_POST['id_relacion'];
        $id_tipo_horario = $_POST['id_tipo_horario'];
        
        $resultado = actualizarTipoHorarioUsuario($db, $id_relacion, $id_tipo_horario);
        $mensaje = $resultado ? "Horario actualizado correctamente." : "Error al actualizar el horario.";
    } elseif (isset($_POST['eliminar'])) {
        $id_relacion = $_POST['id_relacion'];
        
        $resultado = eliminarTipoHorarioUsuarioPorId($db, $id_relacion);
        $mensaje = $resultado ? "Relación eliminada correctamente." : "Error al eliminar la relación.";
    }
}

// Helper null-safe para PHP 8+
$h = function ($v): string {
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES, 'UTF-8');
};

// 1. Obtener personal sin horario en una sola consulta LEFT JOIN optimizada
$query_personal_sin_horario = "
    SELECT u.id, u.idusuario, u.nombre, u.username, u.docente, u.admin, u.super_user, u.usuario
    FROM users u
    LEFT JOIN tipo_horario_personal thp ON thp.id_usuario = u.id
    WHERE (u.docente = 1 OR u.admin = 1 OR u.super_user = 1 OR u.usuario = 1)
      AND thp.id IS NULL
    ORDER BY u.nombre ASC
";
$result_personal_sin_horario = $db->query($query_personal_sin_horario);
$personal_sin_horario = $result_personal_sin_horario ? $result_personal_sin_horario->fetch_all(MYSQLI_ASSOC) : [];

$personal_sin_js = [];
foreach ($personal_sin_horario as $u) {
    $personal_sin_js[] = [
        'id'         => (int)$u['id'],
        'cedula'     => (string)($u['idusuario'] ?? ''),
        'nombre'     => (string)($u['nombre'] ?? ''),
        'username'   => (string)($u['username'] ?? ''),
        'tipo'       => (string)obtenerTipoUsuarioTexto($u),
        'docente'    => !empty($u['docente']) ? 1 : 0,
        'admin'      => !empty($u['admin']) ? 1 : 0,
        'super_user' => !empty($u['super_user']) ? 1 : 0,
        'usuario'    => !empty($u['usuario']) ? 1 : 0,
    ];
}

// Obtener tipos de horario
$tipos_horario = obtenerTiposHorario($db);

// Obtener todas las relaciones existentes
$relaciones = obtenerTodasRelacionesHorarioPersonal($db);

include("includes/head.php");

// Mostrar mensaje si existe
if (isset($mensaje)) {
    echo '<div class="alert alert-' . (strpos($mensaje, 'Error') !== false ? 'danger' : 'success') . ' alert-dismissible fade show" role="alert">
            ' . $h($mensaje) . '
            <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                <span aria-hidden="true">&times;</span>
            </button>
          </div>';
}
?>

<div class="container-fluid">
    <div class="row">
        <div class="col-md-12">
            <h1 class="mt-4">Gestión de Horarios por Personal</h1>
            
            <!-- Formulario para asignar horario -->
            <div class="card mb-4 shadow-sm" id="card-asignar-horario">
                <div class="card-header bg-primary text-white">
                    <h5 class="mb-0"><i class="fas fa-clock mr-2"></i>Asignar Horario a Personal</h5>
                </div>
                <div class="card-body">
                    <?php if (count($personal_sin_horario) > 0): ?>
                    <form method="POST" action="">
                        <!-- Buscador en tiempo real por Cédula o Nombre -->
                        <div class="form-group">
                            <label for="buscar_personal"><i class="fas fa-search text-primary mr-1"></i> Buscar Personal (Cédula o Nombre):</label>
                            <div class="input-group mb-2">
                                <div class="input-group-prepend">
                                    <span class="input-group-text"><i class="fas fa-filter"></i></span>
                                </div>
                                <input type="text" id="buscar_personal" class="form-control" placeholder="Escriba la cédula o nombre para filtrar en tiempo real..." autocomplete="off">
                                <div class="input-group-append">
                                    <button class="btn btn-outline-secondary" type="button" id="btn_limpiar_busqueda">
                                        <i class="fas fa-times"></i> Limpiar
                                    </button>
                                </div>
                            </div>
                            <small class="form-text text-muted" id="personal_coincidencias_info">Mostrando <?= count($personal_sin_horario); ?> personas sin horario asignado.</small>
                        </div>

                        <div class="form-row">
                            <div class="form-group col-md-6">
                                <label for="id_usuario">Personal Seleccionado:</label>
                                <select class="form-control" id="id_usuario" name="id_usuario" required>
                                    <option value="">Seleccionar personal</option>
                                    <?php foreach ($personal_sin_horario as $usuario): 
                                        $tipo_usuario = obtenerTipoUsuarioTexto($usuario);
                                    ?>
                                        <option value="<?= (int)$usuario['id']; ?>" data-search="<?= $h(mb_strtolower(($usuario['nombre'] ?? '') . ' ' . ($usuario['idusuario'] ?? '') . ' ' . $tipo_usuario, 'UTF-8')); ?>">
                                            <?= $h(($usuario['nombre'] ?? '') . ' (C.I: ' . ($usuario['idusuario'] ?? '') . ') - ' . $tipo_usuario); ?>
                                        </option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                            
                            <div class="form-group col-md-6">
                                <label for="id_tipo_horario">Tipo de Horario:</label>
                                <select class="form-control" id="id_tipo_horario" name="id_tipo_horario" required>
                                    <option value="">Seleccionar tipo de horario</option>
                                    <?php foreach ($tipos_horario as $tipo): ?>
                                        <option value="<?= (int)$tipo['id']; ?>">
                                            <?= $h($tipo['nombre'] . ' (Acad: ' . $tipo['horas_academicas'] . 'h, At: ' . $tipo['horas_atendiendo'] . 'h)'); ?>
                                        </option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                        </div>
                        
                        <button type="submit" class="btn btn-primary font-weight-bold" name="asignar">
                            <i class="fas fa-check mr-1"></i> Asignar Horario
                        </button>
                    </form>
                    <?php else: ?>
                    <div class="alert alert-info mb-0">
                        Todo el personal ya tiene asignación de horario.
                    </div>
                    <?php endif; ?>
                </div>
            </div>
            
            <!-- Tabla de personal sin horario (Dinámica en tiempo real mientras escribes + paginación instantánea) -->
            <div class="card mb-4 shadow-sm" id="tabla-sin-horario">
                <div class="card-header bg-dark text-white d-flex justify-content-between align-items-center flex-wrap" style="gap:8px;">
                    <h5 class="mb-0"><i class="fas fa-user-clock mr-2"></i>Personal Sin Asignación de Horario</h5>
                    <div class="d-flex align-items-center" style="gap:8px;">
                        <span class="badge badge-light px-2 py-1" id="badgeSinHorarioInfo">
                            <?= count($personal_sin_js) ?> registros
                        </span>
                        <select id="filtroSinLimit" class="form-control form-control-sm" style="width:auto;">
                            <option value="25" selected>25 / pág.</option>
                            <option value="50">50 / pág.</option>
                            <option value="100">100 / pág.</option>
                        </select>
                    </div>
                </div>
                <div class="card-body">
                    <?php if (count($personal_sin_js) > 0): ?>
                        <div class="bg-light border rounded p-2 mb-3">
                            <div class="form-row align-items-end">
                                <div class="col-md-6 mb-2 mb-md-0">
                                    <label class="small font-weight-bold mb-1"><i class="fas fa-search text-primary mr-1"></i>Buscar mientras escribes (cédula, nombre o usuario):</label>
                                    <div class="input-group input-group-sm">
                                        <input type="text" id="filtroSinTexto" class="form-control" placeholder="Ej: V14..., Pérez, juan..." autocomplete="off">
                                        <div class="input-group-append">
                                            <button type="button" id="btnLimpiarSinTexto" class="btn btn-outline-secondary" title="Limpiar búsqueda">
                                                <i class="fas fa-times"></i>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div class="col-md-4 mb-2 mb-md-0">
                                    <label class="small font-weight-bold mb-1">Tipo de Personal:</label>
                                    <select id="filtroSinRol" class="form-control form-control-sm">
                                        <option value="todos">Todos los roles</option>
                                        <option value="docente">Docente</option>
                                        <option value="admin">Administrador</option>
                                        <option value="super_user">Super Usuario</option>
                                        <option value="usuario">Usuario</option>
                                    </select>
                                </div>
                                <div class="col-md-2 text-md-right small text-muted font-weight-bold" id="contadorSinFiltrado">
                                    Total: <?= count($personal_sin_js) ?>
                                </div>
                            </div>
                        </div>

                        <div class="table-responsive">
                            <table class="table table-striped table-bordered table-sm table-hover mb-0" id="tablaSinHorarioDinamica">
                                <thead class="thead-dark">
                                    <tr>
                                        <th>Cédula</th>
                                        <th>Nombre</th>
                                        <th>Tipo de Personal</th>
                                        <th>Usuario</th>
                                        <th style="width:120px;">Acción</th>
                                    </tr>
                                </thead>
                                <tbody id="tbodySinHorario"></tbody>
                            </table>
                        </div>

                        <div class="d-flex justify-content-between align-items-center flex-wrap mt-3" id="paginacionSinHorarioWrap"></div>
                    <?php else: ?>
                        <div class="alert alert-info mb-0">Todo el personal tiene asignación de horario.</div>
                    <?php endif; ?>
                </div>
            </div>
            
            <!-- Lista de relaciones existentes (Con filtros instantáneos) -->
            <div class="card shadow-sm">
                <div class="card-header bg-secondary text-white d-flex justify-content-between align-items-center flex-wrap" style="gap:8px;">
                    <h5 class="mb-0"><i class="fas fa-list-check mr-2"></i>Relaciones Existentes</h5>
                    <span class="badge badge-light px-2 py-1" id="badgeRelacionesVisibles">
                        <?= count($relaciones) ?> de <?= count($relaciones) ?> registros
                    </span>
                </div>
                <div class="card-body">
                    <?php if (count($relaciones) > 0): ?>
                        <div class="form-row mb-3 bg-light border rounded p-2">
                            <div class="col-md-5 mb-2 mb-md-0">
                                <input type="text" id="filtroRelTexto" class="form-control form-control-sm" placeholder="Buscar por cédula o nombre...">
                            </div>
                            <div class="col-md-4 mb-2 mb-md-0">
                                <select id="filtroRelHorario" class="form-control form-control-sm">
                                    <option value="">Todos los tipos de horario</option>
                                    <?php foreach ($tipos_horario as $th): ?>
                                        <option value="<?= $h(mb_strtolower($th['nombre'], 'UTF-8')) ?>"><?= $h($th['nombre']) ?></option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                            <div class="col-md-3">
                                <select id="filtroRelRol" class="form-control form-control-sm">
                                    <option value="">Todos los roles</option>
                                    <option value="docente">Docente</option>
                                    <option value="administrador">Administrador</option>
                                    <option value="super usuario">Super Usuario</option>
                                </select>
                            </div>
                        </div>

                        <div class="table-responsive">
                            <table class="table table-striped table-bordered table-sm table-hover mb-0" id="tablaRelacionesHorario">
                                <thead class="thead-dark">
                                    <tr>
                                        <th>Cédula</th>
                                        <th>Nombre</th>
                                        <th>Tipo de Personal</th>
                                        <th>Horario</th>
                                        <th>Horas Académicas</th>
                                        <th>Horas Atendiendo</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <?php foreach ($relaciones as $relacion): 
                                        $tipo_usuario = obtenerTipoUsuarioTexto($relacion);
                                    ?>
                                        <tr class="fila-relacion-horario"
                                            data-texto="<?= $h(mb_strtolower(($relacion['idusuario'] ?? '') . ' ' . ($relacion['usuario_nombre'] ?? ''), 'UTF-8')) ?>"
                                            data-horario="<?= $h(mb_strtolower($relacion['horario_nombre'] ?? '', 'UTF-8')) ?>"
                                            data-rol="<?= $h(mb_strtolower($tipo_usuario, 'UTF-8')) ?>">
                                            <td class="text-nowrap"><strong><?= $h($relacion['idusuario']); ?></strong></td>
                                            <td><?= $h($relacion['usuario_nombre']); ?></td>
                                            <td><?= $h($tipo_usuario); ?></td>
                                            <td><?= $h($relacion['horario_nombre']); ?></td>
                                            <td><?= $h($relacion['horas_academicas']); ?>h</td>
                                            <td><?= $h($relacion['horas_atendiendo']); ?>h</td>
                                            <td class="text-nowrap">
                                                <button type="button" class="btn btn-sm btn-warning" data-toggle="modal" data-target="#modalEditar" 
                                                        data-id="<?= (int)$relacion['id']; ?>"
                                                        data-id-usuario="<?= (int)$relacion['id_usuario']; ?>"
                                                        data-nombre="<?= $h($relacion['usuario_nombre']); ?>"
                                                        data-id-tipo-horario="<?= (int)$relacion['id_tipo_horario']; ?>"
                                                        data-horario-actual="<?= $h($relacion['horario_nombre']); ?>">
                                                    Editar
                                                </button>
                                                <button type="button" class="btn btn-sm btn-danger" data-toggle="modal" data-target="#modalEliminar" 
                                                        data-id="<?= (int)$relacion['id']; ?>"
                                                        data-nombre="<?= $h($relacion['usuario_nombre']); ?>"
                                                        data-horario="<?= $h($relacion['horario_nombre']); ?>">
                                                    Eliminar
                                                </button>
                                            </td>
                                        </tr>
                                    <?php endforeach; ?>
                                </tbody>
                            </table>
                        </div>
                    <?php else: ?>
                        <div class="alert alert-info mb-0">No hay relaciones entre personal y horarios registradas aún.</div>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </div>
</div>

<!-- Modal para Editar -->
<div class="modal fade" id="modalEditar" tabindex="-1" role="dialog" aria-labelledby="modalEditarLabel" aria-hidden="true">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" id="modalEditarLabel">Editar Horario de Personal</h5>
                <button type="button" class="close" data-dismiss="modal" aria-label="Close">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <form method="POST" action="">
                <div class="modal-body">
                    <input type="hidden" name="id_relacion" id="edit_id_relacion">
                    <input type="hidden" name="id_usuario" id="edit_id_usuario">
                    
                    <div class="form-group">
                        <label>Personal:</label>
                        <p class="form-control-static" id="edit_nombre_usuario"></p>
                    </div>
                    
                    <div class="form-group">
                        <label>Horario Actual:</label>
                        <p class="form-control-static" id="edit_horario_actual"></p>
                    </div>
                    
                    <div class="form-group">
                        <label for="edit_id_tipo_horario">Nuevo Tipo de Horario:</label>
                        <select class="form-control" id="edit_id_tipo_horario" name="id_tipo_horario" required>
                            <option value="">Seleccionar tipo de horario</option>
                            <?php foreach ($tipos_horario as $tipo): ?>
                                <option value="<?php echo $tipo['id']; ?>">
                                    <?php echo htmlspecialchars($tipo['nombre'] . ' (Acad: ' . $tipo['horas_academicas'] . 'h, At: ' . $tipo['horas_atendiendo'] . 'h)'); ?>
                                </option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                    <button type="submit" class="btn btn-primary" name="editar">Guardar Cambios</button>
                </div>
            </form>
        </div>
    </div>
</div>

<!-- Modal para Eliminar -->
<div class="modal fade" id="modalEliminar" tabindex="-1" role="dialog" aria-labelledby="modalEliminarLabel" aria-hidden="true">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" id="modalEliminarLabel">Eliminar Asignación de Horario</h5>
                <button type="button" class="close" data-dismiss="modal" aria-label="Close">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <form method="POST" action="">
                <div class="modal-body">
                    <input type="hidden" name="id_relacion" id="delete_id_relacion">
                    <p>¿Estás seguro de que deseas eliminar la asignación de horario para <strong id="delete_nombre"></strong>?</p>
                    <p>Horario: <strong id="delete_horario"></strong></p>
                    <p class="text-danger">Esta acción no se puede deshacer.</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                    <button type="submit" class="btn btn-danger" name="eliminar">Eliminar</button>
                </div>
            </form>
        </div>
    </div>
</div>

<script>
// Script para manejar los modales
document.addEventListener('DOMContentLoaded', function() {
    // Modal de edición
    $('#modalEditar').on('show.bs.modal', function (event) {
        var button = $(event.relatedTarget);
        var id = button.data('id');
        var idUsuario = button.data('id-usuario');
        var nombre = button.data('nombre');
        var idTipoHorario = button.data('id-tipo-horario');
        var horarioActual = button.data('horario-actual');
        
        var modal = $(this);
        modal.find('#edit_id_relacion').val(id);
        modal.find('#edit_id_usuario').val(idUsuario);
        modal.find('#edit_nombre_usuario').text(nombre);
        modal.find('#edit_horario_actual').text(horarioActual);
        modal.find('#edit_id_tipo_horario').val(idTipoHorario);
    });
    
    // Modal de eliminación
    $('#modalEliminar').on('show.bs.modal', function (event) {
        var button = $(event.relatedTarget);
        var id = button.data('id');
        var nombre = button.data('nombre');
        var horario = button.data('horario');
        
        var modal = $(this);
        modal.find('#delete_id_relacion').val(id);
        modal.find('#delete_nombre').text(nombre);
        modal.find('#delete_horario').text(horario);
    });

    // Filtro en tiempo real para el select de personal sin horario
    const inputBuscar = document.getElementById('buscar_personal');
    const selectPersonal = document.getElementById('id_usuario');
    const infoCoincidencias = document.getElementById('personal_coincidencias_info');
    const btnLimpiar = document.getElementById('btn_limpiar_busqueda');

    if (inputBuscar && selectPersonal) {
        const opcionesOriginales = Array.from(selectPersonal.options);

        function filtrarOpciones() {
            const query = inputBuscar.value.toLowerCase().trim();
            selectPersonal.innerHTML = '';
            
            let contador = 0;
            let primeraCoincidencia = null;

            opcionesOriginales.forEach(function(opt) {
                if (opt.value === '') {
                    selectPersonal.appendChild(opt.cloneNode(true));
                    return;
                }

                const searchMeta = opt.getAttribute('data-search') || opt.text.toLowerCase();
                if (query === '' || searchMeta.includes(query)) {
                    const optClon = opt.cloneNode(true);
                    selectPersonal.appendChild(optClon);
                    contador++;
                    if (!primeraCoincidencia) {
                        primeraCoincidencia = optClon.value;
                    }
                }
            });

            if (query !== '') {
                if (contador === 1 && primeraCoincidencia) {
                    selectPersonal.value = primeraCoincidencia;
                } else if (contador === 0) {
                    const optVacia = document.createElement('option');
                    optVacia.value = '';
                    optVacia.textContent = '❌ No se encontró personal que coincida con la búsqueda';
                    optVacia.disabled = true;
                    optVacia.selected = true;
                    selectPersonal.appendChild(optVacia);
                }
            }

            if (infoCoincidencias) {
                if (query === '') {
                    infoCoincidencias.textContent = 'Mostrando ' + (opcionesOriginales.length - 1) + ' personas disponibles.';
                    infoCoincidencias.className = 'form-text text-muted';
                } else {
                    infoCoincidencias.textContent = 'Se encontraron ' + contador + ' de ' + (opcionesOriginales.length - 1) + ' personas.';
                    infoCoincidencias.className = contador > 0 ? 'form-text text-success font-weight-bold' : 'form-text text-danger font-weight-bold';
                }
            }
        }

        inputBuscar.addEventListener('input', filtrarOpciones);

        if (btnLimpiar) {
            btnLimpiar.addEventListener('click', function() {
                inputBuscar.value = '';
                filtrarOpciones();
                inputBuscar.focus();
            });
        }
    }

    // Tabla dinámica en tiempo real para "Personal Sin Asignación de Horario"
    const DATA_SIN_HORARIO = <?= json_encode($personal_sin_js, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?>;
    const inpSinTxt = document.getElementById('filtroSinTexto');
    const btnLimpiarSin = document.getElementById('btnLimpiarSinTexto');
    const selSinRol = document.getElementById('filtroSinRol');
    const selSinLim = document.getElementById('filtroSinLimit');
    const tbodySin = document.getElementById('tbodySinHorario');
    const badgeSin = document.getElementById('badgeSinHorarioInfo');
    const contSin = document.getElementById('contadorSinFiltrado');
    const pagWrap = document.getElementById('paginacionSinHorarioWrap');
    let sinPagina = 1;

    function escHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function renderTablaSinHorario() {
        if (!tbodySin) return;
        const q = (inpSinTxt ? inpSinTxt.value : '').trim().toLowerCase();
        const rol = selSinRol ? selSinRol.value : 'todos';
        const lim = selSinLim ? parseInt(selSinLim.value, 10) || 25 : 25;

        const filtrados = DATA_SIN_HORARIO.filter(function(u) {
            if (rol !== 'todos' && !u[rol]) return false;
            if (q) {
                const hay = (u.cedula + ' ' + u.nombre + ' ' + u.username + ' ' + u.tipo).toLowerCase();
                if (hay.indexOf(q) === -1) return false;
            }
            return true;
        });

        const total = filtrados.length;
        const totalPags = Math.max(1, Math.ceil(total / lim));
        if (sinPagina > totalPags) sinPagina = totalPags;
        const ini = (sinPagina - 1) * lim;
        const slice = filtrados.slice(ini, ini + lim);

        if (slice.length === 0) {
            tbodySin.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">No se encontraron coincidencias.</td></tr>';
        } else {
            let html = '';
            slice.forEach(function(u) {
                html += '<tr>'
                    + '<td class="text-nowrap"><strong>' + escHtml(u.cedula) + '</strong></td>'
                    + '<td>' + escHtml(u.nombre) + '</td>'
                    + '<td>' + escHtml(u.tipo) + '</td>'
                    + '<td><code>' + escHtml(u.username) + '</code></td>'
                    + '<td><button type="button" class="btn btn-sm btn-outline-primary btn-seleccionar-personal" data-id="' + u.id + '"><i class="fas fa-hand-pointer mr-1"></i>Asignar</button></td>'
                    + '</tr>';
            });
            tbodySin.innerHTML = html;
        }

        if (badgeSin) badgeSin.textContent = 'Mostrando ' + slice.length + ' de ' + total + ' (Pág. ' + sinPagina + '/' + totalPags + ')';
        if (contSin) contSin.textContent = 'Coincidencias: ' + total;

        if (pagWrap) {
            if (totalPags <= 1) {
                pagWrap.innerHTML = '';
            } else {
                let pHtml = '<small class="text-muted">Página <strong>' + sinPagina + '</strong> de <strong>' + totalPags + '</strong></small>'
                    + '<nav><ul class="pagination pagination-sm mb-0">'
                    + '<li class="page-item ' + (sinPagina <= 1 ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + Math.max(1, sinPagina - 1) + '">&laquo; Anterior</a></li>';
                const pIni = Math.max(1, sinPagina - 2);
                const pFin = Math.min(totalPags, sinPagina + 2);
                for (let p = pIni; p <= pFin; p++) {
                    pHtml += '<li class="page-item ' + (p === sinPagina ? 'active' : '') + '"><a class="page-link" href="#" data-page="' + p + '">' + p + '</a></li>';
                }
                pHtml += '<li class="page-item ' + (sinPagina >= totalPags ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + Math.min(totalPags, sinPagina + 1) + '">Siguiente &raquo;</a></li>'
                    + '</ul></nav>';
                pagWrap.innerHTML = pHtml;
            }
        }
    }

    if (inpSinTxt) inpSinTxt.addEventListener('input', function() { sinPagina = 1; renderTablaSinHorario(); });
    if (selSinRol) selSinRol.addEventListener('change', function() { sinPagina = 1; renderTablaSinHorario(); });
    if (selSinLim) selSinLim.addEventListener('change', function() { sinPagina = 1; renderTablaSinHorario(); });
    if (btnLimpiarSin) {
        btnLimpiarSin.addEventListener('click', function() {
            if (inpSinTxt) inpSinTxt.value = '';
            sinPagina = 1;
            renderTablaSinHorario();
            if (inpSinTxt) inpSinTxt.focus();
        });
    }
    if (pagWrap) {
        pagWrap.addEventListener('click', function(e) {
            const a = e.target.closest('a[data-page]');
            if (!a) return;
            e.preventDefault();
            sinPagina = parseInt(a.getAttribute('data-page'), 10) || 1;
            renderTablaSinHorario();
        });
    }
    if (tbodySin) {
        tbodySin.addEventListener('click', function(e) {
            const btn = e.target.closest('.btn-seleccionar-personal');
            if (!btn) return;
            const uid = btn.getAttribute('data-id');
            if (inputBuscar) {
                inputBuscar.value = '';
                inputBuscar.dispatchEvent(new Event('input'));
            }
            if (selectPersonal && uid) {
                selectPersonal.value = uid;
            }
            const cardTop = document.getElementById('card-asignar-horario');
            if (cardTop) cardTop.scrollIntoView({ behavior: 'smooth', block: 'start' });
            const selTipo = document.getElementById('id_tipo_horario');
            if (selTipo) selTipo.focus();
        });
    }
    renderTablaSinHorario();

    // Filtros instantáneos para tabla de Relaciones Existentes
    const fRelTexto = document.getElementById('filtroRelTexto');
    const fRelHor = document.getElementById('filtroRelHorario');
    const fRelRol = document.getElementById('filtroRelRol');
    const badgeRel = document.getElementById('badgeRelacionesVisibles');
    const filasRel = document.querySelectorAll('#tablaRelacionesHorario tbody tr.fila-relacion-horario');

    function filtrarRelaciones() {
        const q = (fRelTexto ? fRelTexto.value : '').trim().toLowerCase();
        const hor = fRelHor ? fRelHor.value : '';
        const rol = fRelRol ? fRelRol.value : '';
        let vis = 0;

        filasRel.forEach(function(tr) {
            let ok = true;
            if (q && (tr.getAttribute('data-texto') || '').indexOf(q) === -1) ok = false;
            if (ok && hor && (tr.getAttribute('data-horario') || '') !== hor) ok = false;
            if (ok && rol && (tr.getAttribute('data-rol') || '').indexOf(rol) === -1) ok = false;
            tr.style.display = ok ? '' : 'none';
            if (ok) vis++;
        });

        if (badgeRel) badgeRel.textContent = vis + ' de ' + filasRel.length + ' registros';
    }

    if (fRelTexto) fRelTexto.addEventListener('input', filtrarRelaciones);
    if (fRelHor) fRelHor.addEventListener('change', filtrarRelaciones);
    if (fRelRol) fRelRol.addEventListener('change', filtrarRelaciones);
});
</script>

<?php include("includes/footer.php"); ?>