<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Gestión de Niveles de Acceso";
include('../funciones/functions.php');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

cargarPermisosUsuario();
verificarPermiso('editar_acceso');
visita();

if (!isAdmin() && !isSuperUser()) {
    $_SESSION['error'] = "No tiene permisos de administrador para acceder a esta página.";
    header('location: ../login.php');
    exit();
}

// Catálogo único de columnas de permisos (evita duplicación en HTML, SQL y JS)
$PERMISOS_COLS = [
    'usuario'                    => 'Director de Carrera',
    'estudiante'                 => 'Estudiante',
    'docente'                    => 'Docente',
    'admin'                      => 'Admin',
    'super_user'                 => 'Super User',
    'editar_user'                => 'Editar Usuarios',
    'editar_nota'                => 'Editar Notas',
    'editar_acceso'              => 'Editar Accesos',
    'editar_valores'             => 'Editar Valores',
    'editar_estudiante'          => 'Editar Estudiantes',
    'agregar_estudiante'         => 'Agregar Estudiantes',
    'agregar_docente'            => 'Agregar Docentes',
    'editar_docente'             => 'Editar Docentes',
    'agregar_carrera'            => 'Agregar Carrera',
    'agregar_materia'            => 'Agregar Materia',
    'editar_materia'             => 'Editar Materia',
    'pagos'                      => 'Pagos',
    'auditoria'                  => 'Auditoría',
    'secciones'                  => 'Secciones',
    'rela_materia_carrera'       => 'Relación Materia-Carrera',
    'periodos_academicos'        => 'Periodos Académicos',
    'asig_secciones'             => 'Asignar Secciones',
    'asig_cursos'                => 'Asignar Cursos',
    'horarios'                   => 'Horarios',
    'gestion_director_carrera'   => 'Gestión Director Carrera',
    'notas_cargadas'             => 'Notas Cargadas',
    'consultar_notas'            => 'Consultar Notas',
    'consultar_notas_pasadas'    => 'Consultar Notas Pasadas',
    'tipos_pago'                 => 'Tipos de Pago',
    'tipos_horario'              => 'Tipos de Horario',
    'horario_personal'           => 'Horario Personal',
    'respaldo_bd'                => 'Respaldo BD',
    'gestionar_carrera'          => 'Gestión Carrera',
    'gestion_periodo_academico'  => 'Gestión Periodo Académico',
    'gestion_asig_cursos'        => 'Gestión Asignar Cursos',
    'gestion_horario'            => 'Gestión Horario',
    'titulos_re_materia'         => 'Títulos RE Materia',
    'grado'                      => 'Grado',
    'gestion_grado'              => 'Gestión Grado',
    'visita'                     => 'Visita',
    'constancias'                => 'Constancias',
    'preinscripciones'           => 'Preinscripciones',
    'inscripcion_materias'       => 'Inscripción Materias',
    'aprobar_secciones'          => 'Aprobar Secciones',
    'aulas'                      => 'Aulas',
    'actas_calificacion'         => 'Actas Calificación',
    'secretaria'                 => 'Secretaría',
    'ver_estudiantes'            => 'Ver Estudiantes',
    'ver_docentes'               => 'Ver Docentes',
    'mensajeria'                 => 'Mensajería',
];

$permKeys = array_keys($PERMISOS_COLS);

// =========================================================================
// 1. ENDPOINT AJAX: GUARDAR PERMISOS (1 usuario o lote JSON, sin max_input_vars)
// =========================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['ajax_guardar'])) {
    header('Content-Type: application/json; charset=utf-8');
    $payload = json_decode($_POST['payload'] ?? '[]', true);
    if (!is_array($payload) || empty($payload)) {
        echo json_encode(['ok' => false, 'error' => 'No hay cambios para guardar.']);
        exit();
    }

    $guardados = 0;
    $errores = 0;
    foreach ($payload as $uidRaw => $permsMap) {
        $uid = (int)$uidRaw;
        if ($uid <= 0 || !is_array($permsMap)) continue;
        // actualizarPermisosUsuario espera las claves activas presentes en el array
        $activos = [];
        foreach ($permKeys as $k) {
            if (!empty($permsMap[$k])) {
                $activos[$k] = 'on';
            }
        }
        if (actualizarPermisosUsuario($uid, $activos)) {
            $guardados++;
        } else {
            $errores++;
        }
    }

    if ($guardados > 0) {
        cargarPermisosUsuario();
    }
    echo json_encode([
        'ok' => $guardados > 0,
        'guardados' => $guardados,
        'errores' => $errores,
        'mensaje' => $guardados > 0
            ? "Permisos guardados correctamente para {$guardados} usuario(s)."
            : "No se pudieron actualizar los permisos.",
    ], JSON_UNESCAPED_UNICODE);
    exit();
}

// =========================================================================
// 2. ENDPOINT AJAX: BÚSQUEDA Y PAGINACIÓN SQL EN VIVO
// =========================================================================
if (isset($_GET['ajax_listar'])) {
    header('Content-Type: application/json; charset=utf-8');

    $filtro = trim((string)($_GET['filtro'] ?? 'personal'));
    $q      = trim((string)($_GET['q'] ?? ''));
    $limit  = (int)($_GET['limit'] ?? 20);
    if (!in_array($limit, [15, 20, 30, 50], true)) $limit = 20;
    $page   = max(1, (int)($_GET['page'] ?? 1));
    $offset = ($page - 1) * $limit;

    $where = [];
    if ($filtro === 'personal') {
        $where[] = "(COALESCE(docente,0)=1 OR COALESCE(admin,0)=1 OR COALESCE(super_user,0)=1 OR COALESCE(usuario,0)=1 OR COALESCE(editar_acceso,0)=1 OR COALESCE(secretaria,0)=1)";
    } elseif ($filtro === 'admins') {
        $where[] = "(COALESCE(admin,0)=1 OR COALESCE(super_user,0)=1)";
    } elseif ($filtro === 'estudiantes') {
        $where[] = "COALESCE(estudiante,0)=1";
    } elseif ($filtro === 'sin-accesos') {
        $where[] = "(COALESCE(usuario,0)=0 AND COALESCE(estudiante,0)=0 AND COALESCE(docente,0)=0 AND COALESCE(admin,0)=0 AND COALESCE(super_user,0)=0)";
    }

    if ($q !== '') {
        $qEsc = $db->real_escape_string($q);
        $where[] = "(username LIKE '%{$qEsc}%' OR nombre LIKE '%{$qEsc}%' OR idusuario LIKE '%{$qEsc}%' OR email LIKE '%{$qEsc}%')";
    }

    $whereSql = !empty($where) ? ("WHERE " . implode(" AND ", $where)) : "";

    $total = 0;
    $rCnt = $db->query("SELECT COUNT(*) AS c FROM users {$whereSql}");
    if ($rCnt && $rc = $rCnt->fetch_assoc()) {
        $total = (int)$rc['c'];
    }

    $totalPages = max(1, (int)ceil($total / $limit));
    if ($page > $totalPages) {
        $page = $totalPages;
        $offset = ($page - 1) * $limit;
    }

    $colsSelect = "id, username, nombre, idusuario, email, " . implode(", ", array_map(function ($k) {
        return "COALESCE(`{$k}`, 0) AS `{$k}`";
    }, $permKeys));

    $rows = [];
    $rUsr = $db->query("
        SELECT {$colsSelect}
        FROM users
        {$whereSql}
        ORDER BY COALESCE(super_user,0) DESC, COALESCE(admin,0) DESC, COALESCE(docente,0) DESC, nombre ASC
        LIMIT {$limit} OFFSET {$offset}
    ");
    if ($rUsr) {
        while ($u = $rUsr->fetch_assoc()) {
            $perms = [];
            foreach ($permKeys as $k) {
                $perms[$k] = !empty($u[$k]) ? 1 : 0;
            }
            $rows[] = [
                'id'        => (int)$u['id'],
                'username'  => (string)($u['username'] ?? ''),
                'nombre'    => (string)($u['nombre'] ?? ''),
                'idusuario' => (string)($u['idusuario'] ?? ''),
                'email'     => (string)($u['email'] ?? ''),
                'perms'     => $perms,
            ];
        }
    }

    echo json_encode([
        'ok'          => true,
        'total'       => $total,
        'page'        => $page,
        'total_pages' => $totalPages,
        'limit'       => $limit,
        'rows'        => $rows,
    ], JSON_UNESCAPED_UNICODE);
    exit();
}

include("includes/head.php");
?>

<style>
.accesos-table-wrap {
    max-height: 68vh;
    overflow: auto;
    border: 1px solid #dee2e6;
    border-radius: .35rem;
}
#tablaAccesos thead th {
    position: sticky;
    top: 0;
    z-index: 3;
    background: #343a40;
    color: #fff;
    font-size: .75rem;
    white-space: nowrap;
    vertical-align: middle;
}
#tablaAccesos th.sticky-col,
#tablaAccesos td.sticky-col {
    position: sticky;
    left: 0;
    z-index: 2;
    background: #fff;
    min-width: 240px;
    max-width: 270px;
    box-shadow: 2px 0 5px rgba(0,0,0,.08);
}
#tablaAccesos thead th.sticky-col {
    z-index: 4;
    background: #23272b;
}
#tablaAccesos tbody tr.fila-modificada td.sticky-col {
    background: #fff8e1;
}
#tablaAccesos input[type="checkbox"] {
    width: 16px;
    height: 16px;
    cursor: pointer;
}
</style>

<div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center flex-wrap mb-3" style="gap:8px;">
        <div>
            <h2 class="h4 font-weight-bold text-primary mb-0"><i class="fas fa-user-lock mr-2"></i>Gestión de Niveles de Acceso</h2>
            <small class="text-muted">Búsqueda en tiempo real optimizada en SQL · Los cambios se guardan sin recargar la página</small>
        </div>
        <button type="button" id="btnGuardarModificados" class="btn btn-success font-weight-bold shadow-sm" disabled>
            <i class="fas fa-save mr-1"></i> Guardar Cambios (<span id="contModificados">0</span>)
        </button>
    </div>

    <div id="alertaAccesos" class="mb-3"></div>

    <!-- Controles de Filtrado y Búsqueda Dinámica -->
    <div class="card shadow-sm border-0 mb-3">
        <div class="card-body py-3">
            <div class="row align-items-end">
                <div class="col-md-3 mb-2 mb-md-0">
                    <label for="filtro-accesos" class="small font-weight-bold mb-1">Grupo de Usuarios:</label>
                    <select id="filtro-accesos" class="form-control form-control-sm">
                        <option value="personal" selected>Personal (Admins / Docentes / Directores)</option>
                        <option value="admins">Solo Administradores / Super User</option>
                        <option value="estudiantes">Solo Estudiantes</option>
                        <option value="sin-accesos">Sin Accesos</option>
                        <option value="todos">Todos los Usuarios</option>
                    </select>
                </div>
                <div class="col-md-5 mb-2 mb-md-0">
                    <label for="buscador" class="small font-weight-bold mb-1">Buscar mientras escribes (Nombre, Cédula, Usuario o Email):</label>
                    <div class="input-group input-group-sm">
                        <input type="text" id="buscador" class="form-control" placeholder="Ej: V14..., Juan, Pérez..." autocomplete="off">
                        <div class="input-group-append">
                            <button id="limpiar-busqueda" class="btn btn-outline-secondary" type="button" title="Limpiar">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                </div>
                <div class="col-md-2 mb-2 mb-md-0">
                    <label for="limit-accesos" class="small font-weight-bold mb-1">Mostrar:</label>
                    <select id="limit-accesos" class="form-control form-control-sm">
                        <option value="15">15 por página</option>
                        <option value="20" selected>20 por página</option>
                        <option value="30">30 por página</option>
                        <option value="50">50 por página</option>
                    </select>
                </div>
                <div class="col-md-2 text-md-right small font-weight-bold text-muted" id="infoTotalAccesos">
                    Cargando...
                </div>
            </div>
        </div>
    </div>

    <!-- Tabla con columna fija y cabecera fija -->
    <div class="card shadow-sm border-0">
        <div class="card-body p-2">
            <div class="accesos-table-wrap">
                <table class="table table-bordered table-striped table-hover table-sm mb-0" id="tablaAccesos">
                    <thead>
                        <tr>
                            <th class="sticky-col">Usuario / Nombre</th>
                            <?php foreach ($PERMISOS_COLS as $label): ?>
                                <th class="text-center"><?= htmlspecialchars($label) ?></th>
                            <?php endforeach; ?>
                        </tr>
                    </thead>
                    <tbody id="tabla-usuarios">
                        <tr>
                            <td colspan="<?= count($PERMISOS_COLS) + 1 ?>" class="text-center py-4 text-muted">
                                <div class="spinner-border spinner-border-sm text-primary mr-2"></div>Cargando usuarios...
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div class="d-flex justify-content-between align-items-center flex-wrap mt-3 px-2" id="paginacionAccesos"></div>
        </div>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function() {
    const PERM_KEYS = <?= json_encode($permKeys) ?>;
    const filtroSel = document.getElementById('filtro-accesos');
    const buscadorInp = document.getElementById('buscador');
    const limpiarBtn = document.getElementById('limpiar-busqueda');
    const limitSel = document.getElementById('limit-accesos');
    const tbody = document.getElementById('tabla-usuarios');
    const pagDiv = document.getElementById('paginacionAccesos');
    const infoTotal = document.getElementById('infoTotalAccesos');
    const alertaDiv = document.getElementById('alertaAccesos');
    const btnGuardarTodos = document.getElementById('btnGuardarModificados');
    const contModSpan = document.getElementById('contModificados');

    let currentPage = 1;
    let debounceTimer = null;
    const cambiosPendientes = {}; // { userId: { key: 0|1, ... } }
    const usuariosEnPantalla = {}; // { userId: { ... } }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function actualizarBotonGuardar() {
        const n = Object.keys(cambiosPendientes).length;
        contModSpan.textContent = n;
        btnGuardarTodos.disabled = (n === 0);
    }

    function mostrarAlerta(tipo, texto) {
        alertaDiv.innerHTML = '<div class="alert alert-' + tipo + ' alert-dismissible fade show py-2 mb-0">'
            + esc(texto)
            + '<button type="button" class="close" data-dismiss="alert">&times;</button></div>';
    }

    function cargarUsuarios(page) {
        currentPage = page || 1;
        const params = new URLSearchParams({
            ajax_listar: '1',
            filtro: filtroSel.value,
            q: buscadorInp.value.trim(),
            limit: limitSel.value,
            page: String(currentPage),
        });

        tbody.innerHTML = '<tr><td colspan="' + (PERM_KEYS.length + 1) + '" class="text-center py-4 text-muted">'
            + '<div class="spinner-border spinner-border-sm text-primary mr-2"></div>Buscando...</td></tr>';

        fetch('editar_accesos.php?' + params.toString())
            .then(function(r) { return r.json(); })
            .then(function(res) {
                if (!res.ok) {
                    tbody.innerHTML = '<tr><td colspan="' + (PERM_KEYS.length + 1) + '" class="text-center text-danger py-3">Error al cargar usuarios.</td></tr>';
                    return;
                }

                infoTotal.textContent = 'Total: ' + res.total.toLocaleString() + ' usuario(s)';

                if (!res.rows || res.rows.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="' + (PERM_KEYS.length + 1) + '" class="text-center text-muted py-4">No se encontraron usuarios con esos filtros.</td></tr>';
                    pagDiv.innerHTML = '';
                    return;
                }

                let html = '';
                res.rows.forEach(function(u) {
                    usuariosEnPantalla[u.id] = u;
                    const perms = cambiosPendientes[u.id] || u.perms;
                    const modCls = cambiosPendientes[u.id] ? 'fila-modificada' : '';

                    html += '<tr class="' + modCls + '" data-uid="' + u.id + '">'
                        + '<td class="sticky-col">'
                        + '<div class="d-flex justify-content-between align-items-center" style="gap:6px;">'
                        + '<div class="text-truncate" title="' + esc(u.nombre) + ' (' + esc(u.username) + ')">'
                        + '<div class="font-weight-bold small text-dark text-truncate">' + esc(u.nombre || u.username) + '</div>'
                        + '<div class="text-muted" style="font-size:.72rem;">' + esc(u.idusuario || u.username) + '</div>'
                        + '</div>'
                        + '<button type="button" class="btn btn-xs btn-sm btn-outline-success py-0 px-2 btn-guardar-uno" data-uid="' + u.id + '" title="Guardar solo este usuario"><i class="fas fa-save"></i></button>'
                        + '</div>'
                        + '</td>';

                    PERM_KEYS.forEach(function(k) {
                        const chk = perms[k] ? 'checked' : '';
                        html += '<td class="text-center align-middle">'
                            + '<input type="checkbox" class="chk-perm" data-uid="' + u.id + '" data-key="' + k + '" ' + chk + '>'
                            + '</td>';
                    });
                    html += '</tr>';
                });

                tbody.innerHTML = html;
                renderPaginacion(res.page, res.total_pages, res.total);
            })
            .catch(function(err) {
                tbody.innerHTML = '<tr><td colspan="' + (PERM_KEYS.length + 1) + '" class="text-center text-danger py-3">Error de red: ' + esc(err.message) + '</td></tr>';
            });
    }

    function renderPaginacion(page, totalPages, total) {
        if (totalPages <= 1) {
            pagDiv.innerHTML = '<small class="text-muted">Mostrando todos los resultados (' + total.toLocaleString() + ')</small>';
            return;
        }
        let html = '<small class="text-muted">Página <strong>' + page + '</strong> de <strong>' + totalPages + '</strong> (' + total.toLocaleString() + ' usuarios)</small>';
        html += '<nav><ul class="pagination pagination-sm mb-0">';
        html += '<li class="page-item ' + (page <= 1 ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + Math.max(1, page - 1) + '">&laquo; Anterior</a></li>';
        const pIni = Math.max(1, page - 2);
        const pFin = Math.min(totalPages, page + 2);
        for (let p = pIni; p <= pFin; p++) {
            html += '<li class="page-item ' + (p === page ? 'active' : '') + '"><a class="page-link" href="#" data-page="' + p + '">' + p + '</a></li>';
        }
        html += '<li class="page-item ' + (page >= totalPages ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + Math.min(totalPages, page + 1) + '">Siguiente &raquo;</a></li>';
        html += '</ul></nav>';
        pagDiv.innerHTML = html;
    }

    function guardarLote(payloadObj, btnEl) {
        const origHtml = btnEl ? btnEl.innerHTML : '';
        if (btnEl) {
            btnEl.disabled = true;
            btnEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        }
        const fd = new FormData();
        fd.append('ajax_guardar', '1');
        fd.append('payload', JSON.stringify(payloadObj));

        fetch('editar_accesos.php', { method: 'POST', body: fd })
            .then(function(r) { return r.json(); })
            .then(function(res) {
                if (btnEl) {
                    btnEl.innerHTML = origHtml;
                    btnEl.disabled = false;
                }
                if (res.ok) {
                    Object.keys(payloadObj).forEach(function(uid) {
                        if (usuariosEnPantalla[uid]) {
                            usuariosEnPantalla[uid].perms = Object.assign({}, payloadObj[uid]);
                        }
                        delete cambiosPendientes[uid];
                        const tr = tbody.querySelector('tr[data-uid="' + uid + '"]');
                        if (tr) tr.classList.remove('fila-modificada');
                    });
                    actualizarBotonGuardar();
                    mostrarAlerta('success', res.mensaje);
                } else {
                    mostrarAlerta('danger', res.error || res.mensaje || 'Error al guardar permisos.');
                }
            })
            .catch(function(err) {
                if (btnEl) {
                    btnEl.innerHTML = origHtml;
                    btnEl.disabled = false;
                }
                mostrarAlerta('danger', 'Error de conexión al guardar: ' + err.message);
            });
    }

    // Marcar cambios al hacer click en cualquier checkbox
    tbody.addEventListener('change', function(e) {
        const chk = e.target.closest('.chk-perm');
        if (!chk) return;
        const uid = chk.getAttribute('data-uid');
        const key = chk.getAttribute('data-key');
        if (!cambiosPendientes[uid]) {
            cambiosPendientes[uid] = Object.assign({}, usuariosEnPantalla[uid].perms);
        }
        cambiosPendientes[uid][key] = chk.checked ? 1 : 0;
        const tr = chk.closest('tr');
        if (tr) tr.classList.add('fila-modificada');
        actualizarBotonGuardar();
    });

    // Guardar 1 solo usuario desde su fila
    tbody.addEventListener('click', function(e) {
        const btn = e.target.closest('.btn-guardar-uno');
        if (!btn) return;
        const uid = btn.getAttribute('data-uid');
        const perms = cambiosPendientes[uid] || (usuariosEnPantalla[uid] ? usuariosEnPantalla[uid].perms : null);
        if (!perms) return;
        const pack = {};
        pack[uid] = perms;
        guardarLote(pack, btn);
    });

    // Guardar todos los usuarios modificados
    btnGuardarTodos.addEventListener('click', function() {
        if (Object.keys(cambiosPendientes).length === 0) return;
        guardarLote(Object.assign({}, cambiosPendientes), btnGuardarTodos);
    });

    // Eventos de filtro y búsqueda en vivo
    filtroSel.addEventListener('change', function() { cargarUsuarios(1); });
    limitSel.addEventListener('change', function() { cargarUsuarios(1); });
    buscadorInp.addEventListener('input', function() {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function() { cargarUsuarios(1); }, 250);
    });
    limpiarBtn.addEventListener('click', function() {
        buscadorInp.value = '';
        cargarUsuarios(1);
        buscadorInp.focus();
    });
    pagDiv.addEventListener('click', function(e) {
        const a = e.target.closest('a[data-page]');
        if (!a) return;
        e.preventDefault();
        cargarUsuarios(parseInt(a.getAttribute('data-page'), 10) || 1);
    });

    cargarUsuarios(1);
});
</script>

<?php include("includes/footer.php"); ?>