<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Gestión de Títulos y Materias";
include('../funciones/functions.php');

cargarPermisosUsuario();
verificarPermiso('titulos_re_materia');
visita();

$h = function ($v): string {
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES, 'UTF-8');
};

// =========================================================================
// 1. ENDPOINTS AJAX OPTIMIZADOS CON PAGINACIÓN SQL Y FILTROS
// =========================================================================
if (isset($_GET['ajax_type'])) {
    header('Content-Type: application/json; charset=utf-8');
    $search = trim((string)($_GET['search'] ?? ''));

    // A) Búsqueda paginada de Títulos (con conteo de materias recomendadas)
    if ($_GET['ajax_type'] === 'search_titles') {
        $page = max(1, (int)($_GET['page'] ?? 1));
        $limit = 25;
        $offset = ($page - 1) * $limit;

        $where = '';
        if ($search !== '') {
            $qEsc = $db->real_escape_string($search);
            $where = "WHERE t.nombre LIKE '%{$qEsc}%' OR t.descripcion LIKE '%{$qEsc}%'";
        }

        $total = 0;
        $rCnt = $db->query("SELECT COUNT(*) AS c FROM titulos t {$where}");
        if ($rCnt && $rc = $rCnt->fetch_assoc()) $total = (int)$rc['c'];
        $totalPages = max(1, (int)ceil($total / $limit));
        if ($page > $totalPages) { $page = $totalPages; $offset = ($page - 1) * $limit; }

        $res = $db->query("
            SELECT t.id, t.nombre, t.descripcion, COUNT(tm.id_relacion) AS total_mat
            FROM titulos t
            LEFT JOIN titulo_materia tm ON tm.id_titulo = t.id
            {$where}
            GROUP BY t.id, t.nombre, t.descripcion
            ORDER BY total_mat DESC, t.nombre ASC
            LIMIT {$limit} OFFSET {$offset}
        ");

        $output = '';
        if ($res && $res->num_rows > 0) {
            while ($title = $res->fetch_assoc()) {
                $desc = (string)($title['descripcion'] ?? '');
                $descShort = mb_strlen($desc) > 45 ? mb_substr($desc, 0, 45) . '...' : $desc;
                $output .= '<tr>'
                    . '<td class="small">' . (int)$title['id'] . '</td>'
                    . '<td>'
                    . '<strong class="small">' . $h($title['nombre']) . '</strong> '
                    . '<span class="badge badge-info">' . (int)$title['total_mat'] . ' mat.</span>'
                    . ($descShort !== '' ? '<br><small class="text-muted">' . $h($descShort) . '</small>' : '')
                    . '</td>'
                    . '<td class="text-nowrap">'
                    . '<button type="button" class="btn btn-sm btn-info edit-title mr-1" data-id="' . (int)$title['id'] . '" data-nombre="' . $h($title['nombre']) . '" data-descripcion="' . $h($desc) . '"><i class="fas fa-edit"></i></button>'
                    . '<form method="POST" onsubmit="return confirm(\'¿Eliminar este título?\')" class="d-inline m-0">'
                    . '<input type="hidden" name="id_titulo" value="' . (int)$title['id'] . '">'
                    . '<button type="submit" name="delete_title" class="btn btn-sm btn-danger"><i class="fas fa-trash"></i></button>'
                    . '</form>'
                    . '</td>'
                    . '</tr>';
            }
        } else {
            $output = '<tr><td colspan="3" class="text-center text-muted py-4">No se encontraron títulos.</td></tr>';
        }

        echo json_encode([
            'ok' => true,
            'total' => $total,
            'page' => $page,
            'total_pages' => $totalPages,
            'html' => $output,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // B) Búsqueda paginada de Relaciones Título <-> Materia (con filtros por pensum, prioridad y tipo curricular)
    if ($_GET['ajax_type'] === 'search_relations') {
        $pensum    = trim((string)($_GET['pensum'] ?? ''));
        $prioridad = trim((string)($_GET['prioridad'] ?? ''));
        $tipoCur   = trim((string)($_GET['tipo_cur'] ?? 'R')); // R | todas
        $limit     = (int)($_GET['limit'] ?? 25);
        if (!in_array($limit, [25, 50, 100], true)) $limit = 25;
        $page      = max(1, (int)($_GET['page'] ?? 1));
        $offset    = ($page - 1) * $limit;

        $wheres = [];
        if ($search !== '') {
            $qEsc = $db->real_escape_string($search);
            $wheres[] = "(t.nombre LIKE '%{$qEsc}%' OR m.cod_materia LIKE '%{$qEsc}%' OR m.nombre_materia LIKE '%{$qEsc}%' OR m.pensum_origen LIKE '%{$qEsc}%')";
        }
        if ($pensum !== '') {
            $pEsc = $db->real_escape_string($pensum);
            $wheres[] = "m.pensum_origen = '{$pEsc}'";
        }
        if ($prioridad === '1' || $prioridad === '2') {
            $wheres[] = "tm.prioridad = " . (int)$prioridad;
        }
        if ($tipoCur === 'R') {
            $wheres[] = "m.nota_pnf = 'R'";
        }
        $whereSql = !empty($wheres) ? ("WHERE " . implode(" AND ", $wheres)) : "";

        $total = 0;
        $rCnt = $db->query("
            SELECT COUNT(*) AS c
            FROM titulo_materia tm
            INNER JOIN titulos t ON t.id = tm.id_titulo
            INNER JOIN materias m ON m.id_materia = tm.id_materia
            {$whereSql}
        ");
        if ($rCnt && $rc = $rCnt->fetch_assoc()) $total = (int)$rc['c'];
        $totalPages = max(1, (int)ceil($total / $limit));
        if ($page > $totalPages) { $page = $totalPages; $offset = ($page - 1) * $limit; }

        $res = $db->query("
            SELECT tm.id_relacion, tm.prioridad,
                   t.nombre AS titulo,
                   m.cod_materia, m.nombre_materia, m.pensum_origen, m.trayecto
            FROM titulo_materia tm
            INNER JOIN titulos t ON t.id = tm.id_titulo
            INNER JOIN materias m ON m.id_materia = tm.id_materia
            {$whereSql}
            ORDER BY m.pensum_origen ASC, m.trayecto ASC, m.cod_materia ASC, tm.prioridad ASC, t.nombre ASC
            LIMIT {$limit} OFFSET {$offset}
        ");

        $output = '';
        if ($res && $res->num_rows > 0) {
            while ($rel = $res->fetch_assoc()) {
                $pBadge = ((int)$rel['prioridad'] === 1)
                    ? '<span class="badge badge-success">P1 Ideal</span>'
                    : '<span class="badge badge-secondary">P' . (int)$rel['prioridad'] . ' Afín</span>';
                $output .= '<tr>'
                    . '<td class="small">' . (int)$rel['id_relacion'] . '</td>'
                    . '<td class="small font-weight-bold">' . $h($rel['titulo']) . '</td>'
                    . '<td class="small">'
                    . '<span class="badge badge-light border mr-1">' . $h($rel['pensum_origen']) . '</span>'
                    . '<strong>' . $h($rel['cod_materia']) . '</strong> - ' . $h($rel['nombre_materia'])
                    . '</td>'
                    . '<td class="text-nowrap">' . $pBadge . '</td>'
                    . '<td>'
                    . '<form method="POST" onsubmit="return confirm(\'¿Eliminar esta relación?\')" class="m-0">'
                    . '<input type="hidden" name="id_relacion" value="' . (int)$rel['id_relacion'] . '">'
                    . '<button type="submit" name="delete_relationship" class="btn btn-sm btn-outline-danger"><i class="fas fa-trash"></i></button>'
                    . '</form>'
                    . '</td>'
                    . '</tr>';
            }
        } else {
            $output = '<tr><td colspan="5" class="text-center text-muted py-4">No se encontraron relaciones con esos filtros.</td></tr>';
        }

        echo json_encode([
            'ok' => true,
            'total' => $total,
            'page' => $page,
            'total_pages' => $totalPages,
            'html' => $output,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

// =========================================================================
// 2. PROCESAR FORMULARIOS POST (CRUD)
// =========================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['add_title'])) {
        if (agregarTitulo($_POST['nombre'], $_POST['descripcion'])) {
            $_SESSION['message'] = "Título agregado correctamente";
            $_SESSION['message_type'] = "success";
        } else {
            $_SESSION['message'] = "Error al agregar título";
            $_SESSION['message_type'] = "danger";
        }
    }
    if (isset($_POST['edit_title'])) {
        if (editarTitulo($_POST['id_titulo'], $_POST['nombre'], $_POST['descripcion'])) {
            $_SESSION['message'] = "Título actualizado correctamente";
            $_SESSION['message_type'] = "success";
        } else {
            $_SESSION['message'] = "Error al actualizar título";
            $_SESSION['message_type'] = "danger";
        }
    }
    if (isset($_POST['relate_title_subject'])) {
        if (agregarRelacionTituloMateria($_POST['id_titulo'], $_POST['id_materia'], $_POST['prioridad'])) {
            $_SESSION['message'] = "Relación creada correctamente";
            $_SESSION['message_type'] = "success";
        } else {
            $_SESSION['message'] = "Error al crear relación";
            $_SESSION['message_type'] = "danger";
        }
    }
    if (isset($_POST['delete_title'])) {
        if (eliminarTitulo($_POST['id_titulo'])) {
            $_SESSION['message'] = "Título eliminado";
            $_SESSION['message_type'] = "danger";
        } else {
            $_SESSION['message'] = "Error al eliminar título";
            $_SESSION['message_type'] = "danger";
        }
    }
    if (isset($_POST['delete_relationship'])) {
        if (eliminarRelacionTituloMateria($_POST['id_relacion'])) {
            $_SESSION['message'] = "Relación eliminada";
            $_SESSION['message_type'] = "danger";
        } else {
            $_SESSION['message'] = "Error al eliminar relación";
            $_SESSION['message_type'] = "danger";
        }
    }
    header("Location: " . $_SERVER['PHP_SELF']);
    exit;
}

// Catálogos compactos para los selectores
$pensums = [];
$rPen = $db->query("
    SELECT m.pensum_origen,
           MAX(COALESCE(CONVERT(p.descripcion USING utf8mb4), CONVERT(m.pensum_origen USING utf8mb4))) AS nom
    FROM materias m
    LEFT JOIN pnf_pensum p ON CONVERT(p.pensum USING utf8mb4) = CONVERT(m.pensum_origen USING utf8mb4)
    WHERE m.pensum_origen IS NOT NULL AND m.pensum_origen != ''
    GROUP BY m.pensum_origen
    ORDER BY m.pensum_origen ASC
");
if ($rPen) { while ($rp = $rPen->fetch_assoc()) $pensums[] = $rp; }

// Solo las 542 materias curriculares (R) para mantener el select liviano
$materiasSelect = [];
$rMs = $db->query("
    SELECT id_materia, cod_materia, nombre_materia, pensum_origen, trayecto
    FROM materias
    WHERE nota_pnf = 'R' AND pensum_origen IS NOT NULL AND pensum_origen != ''
    ORDER BY pensum_origen ASC, trayecto ASC, cod_materia ASC
");
if ($rMs) { while ($rm = $rMs->fetch_assoc()) $materiasSelect[] = $rm; }

include("includes/head.php");
?>

<div class="container-fluid py-3">
    <?php if (isset($_SESSION['message'])): ?>
        <div class="alert alert-<?= $h($_SESSION['message_type'] ?? 'success') ?> alert-dismissible fade show">
            <?= $h($_SESSION['message']) ?>
            <button type="button" class="close" data-dismiss="alert">&times;</button>
        </div>
        <?php unset($_SESSION['message'], $_SESSION['message_type']); ?>
    <?php endif; ?>

    <!-- Modal para editar título -->
    <div class="modal fade" id="editTitleModal" tabindex="-1" role="dialog" aria-labelledby="editTitleModalLabel" aria-hidden="true">
        <div class="modal-dialog" role="document">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="editTitleModalLabel">Editar Título</h5>
                    <button type="button" class="close" data-dismiss="modal" aria-label="Close"><span aria-hidden="true">&times;</span></button>
                </div>
                <form method="POST">
                    <div class="modal-body">
                        <input type="hidden" name="id_titulo" id="editTitleId">
                        <div class="form-group">
                            <label for="editTitleName">Nombre del título</label>
                            <input type="text" name="nombre" class="form-control" id="editTitleName" required>
                        </div>
                        <div class="form-group">
                            <label for="editTitleDescription">Descripción</label>
                            <textarea name="descripcion" class="form-control" id="editTitleDescription" rows="3"></textarea>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                        <button type="submit" name="edit_title" class="btn btn-primary">Guardar cambios</button>
                    </div>
                </form>
            </div>
        </div>
    </div>

    <div class="row">
        <!-- Panel de Títulos -->
        <div class="col-lg-5 mb-4">
            <div class="card shadow-sm">
                <div class="card-header bg-primary text-white d-flex justify-content-between align-items-center">
                    <h5 class="mb-0"><i class="fas fa-graduation-cap mr-1"></i> Títulos Docentes</h5>
                    <span class="badge badge-light" id="badgeTotalTitulos">...</span>
                </div>
                <div class="card-body">
                    <div class="card bg-light border-primary mb-3">
                        <div class="card-body p-3">
                            <h6 class="font-weight-bold text-primary mb-2"><i class="fas fa-plus-circle mr-1"></i> Agregar Nuevo Título</h6>
                            <form method="POST">
                                <div class="form-group mb-2">
                                    <input type="text" name="nombre" class="form-control form-control-sm" placeholder="Nombre del título" required>
                                </div>
                                <div class="form-group mb-2">
                                    <textarea name="descripcion" class="form-control form-control-sm" placeholder="Descripción (opcional)" rows="2"></textarea>
                                </div>
                                <button type="submit" name="add_title" class="btn btn-primary btn-sm btn-block font-weight-bold">
                                    <i class="fas fa-plus mr-1"></i> Agregar Título
                                </button>
                            </form>
                        </div>
                    </div>

                    <div class="input-group input-group-sm mb-2">
                        <div class="input-group-prepend"><span class="input-group-text"><i class="fas fa-search"></i></span></div>
                        <input type="text" id="searchTitles" class="form-control" placeholder="Buscar títulos mientras escribes..." autocomplete="off">
                    </div>

                    <div class="table-responsive" style="max-height: 430px; overflow-y: auto;">
                        <table class="table table-hover table-sm mb-0">
                            <thead class="thead-light">
                                <tr><th>ID</th><th>Nombre</th><th>Acciones</th></tr>
                            </thead>
                            <tbody id="titlesResults"></tbody>
                        </table>
                    </div>
                    <div class="d-flex justify-content-between align-items-center mt-2" id="pagTitulos"></div>
                </div>
            </div>
        </div>

        <!-- Panel de Relaciones -->
        <div class="col-lg-7 mb-4">
            <div class="card shadow-sm">
                <div class="card-header bg-success text-white d-flex justify-content-between align-items-center flex-wrap" style="gap:6px;">
                    <h5 class="mb-0"><i class="fas fa-link mr-1"></i> Recomendaciones Título &harr; Materia</h5>
                    <span class="badge badge-light" id="badgeTotalRel">...</span>
                </div>
                <div class="card-body">
                    <div class="card bg-light border-success mb-3">
                        <div class="card-body p-3">
                            <h6 class="font-weight-bold text-success mb-2"><i class="fas fa-link mr-1"></i> Crear Nueva Relación</h6>
                            <form method="POST">
                                <div class="form-row">
                                    <div class="col-md-5 mb-2">
                                        <select name="id_titulo" class="form-control form-control-sm" required>
                                            <option value="">Seleccionar título...</option>
                                            <?php
                                            $titulos = obtenerTodosTitulos();
                                            while ($t = $titulos->fetch_assoc()) {
                                                echo '<option value="' . (int)$t['id'] . '">' . $h($t['nombre']) . '</option>';
                                            }
                                            ?>
                                        </select>
                                    </div>
                                    <div class="col-md-5 mb-2">
                                        <select name="id_materia" class="form-control form-control-sm" required>
                                            <option value="">Seleccionar materia curricular...</option>
                                            <?php foreach ($materiasSelect as $ms): ?>
                                                <option value="<?= (int)$ms['id_materia'] ?>">
                                                    [<?= $h($ms['pensum_origen']) ?> T<?= (int)$ms['trayecto'] ?>] <?= $h($ms['cod_materia']) ?> - <?= $h($ms['nombre_materia']) ?>
                                                </option>
                                            <?php endforeach; ?>
                                        </select>
                                    </div>
                                    <div class="col-md-2 mb-2">
                                        <select name="prioridad" class="form-control form-control-sm" required>
                                            <option value="1">P1 Ideal</option>
                                            <option value="2">P2 Afín</option>
                                        </select>
                                    </div>
                                </div>
                                <button type="submit" name="relate_title_subject" class="btn btn-success btn-sm btn-block font-weight-bold">
                                    <i class="fas fa-link mr-1"></i> Crear Relación
                                </button>
                            </form>
                        </div>
                    </div>

                    <!-- Barra de Filtros Dinámicos -->
                    <div class="form-row bg-light border rounded p-2 mb-2 align-items-center">
                        <div class="col-md-4 mb-2 mb-md-0">
                            <input type="text" id="searchRelations" class="form-control form-control-sm" placeholder="Buscar título, código o materia..." autocomplete="off">
                        </div>
                        <div class="col-md-3 mb-2 mb-md-0">
                            <select id="filtroRelPensum" class="form-control form-control-sm">
                                <option value="">Todos los pensums</option>
                                <?php foreach ($pensums as $p): ?>
                                    <option value="<?= $h($p['pensum_origen']) ?>"><?= $h($p['pensum_origen']) ?> — <?= $h($p['nom']) ?></option>
                                <?php endforeach; ?>
                            </select>
                        </div>
                        <div class="col-md-2 mb-2 mb-md-0">
                            <select id="filtroRelPrioridad" class="form-control form-control-sm">
                                <option value="">Todas P1/P2</option>
                                <option value="1">Solo P1 Ideal</option>
                                <option value="2">Solo P2 Afín</option>
                            </select>
                        </div>
                        <div class="col-md-2 mb-2 mb-md-0">
                            <select id="filtroRelTipoCur" class="form-control form-control-sm">
                                <option value="R" selected>Curriculares (R)</option>
                                <option value="todas">Todas (incl. mód.)</option>
                            </select>
                        </div>
                        <div class="col-md-1">
                            <select id="filtroRelLimit" class="form-control form-control-sm" title="Registros por página">
                                <option value="25" selected>25</option>
                                <option value="50">50</option>
                                <option value="100">100</option>
                            </select>
                        </div>
                    </div>

                    <div class="table-responsive" style="max-height: 430px; overflow-y: auto;">
                        <table class="table table-hover table-sm table-striped mb-0">
                            <thead class="thead-light">
                                <tr>
                                    <th>ID</th>
                                    <th>Título Recomendado</th>
                                    <th>Materia (Pensum)</th>
                                    <th>Prioridad</th>
                                    <th>Acción</th>
                                </tr>
                            </thead>
                            <tbody id="relationsResults"></tbody>
                        </table>
                    </div>
                    <div class="d-flex justify-content-between align-items-center flex-wrap mt-2" id="pagRelaciones"></div>
                </div>
            </div>
        </div>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function() {
    let tTimer = null;
    let rTimer = null;

    function buildPagHtml(page, totalPages, total, cls) {
        if (totalPages <= 1) return '<small class="text-muted">' + total.toLocaleString() + ' registros</small>';
        let html = '<small class="text-muted">Pág. <strong>' + page + '</strong>/' + totalPages + ' (' + total.toLocaleString() + ')</small>';
        html += '<nav><ul class="pagination pagination-sm mb-0">';
        html += '<li class="page-item ' + (page <= 1 ? 'disabled' : '') + '"><a class="page-link ' + cls + '" href="#" data-page="' + Math.max(1, page - 1) + '">&laquo;</a></li>';
        for (let p = Math.max(1, page - 2); p <= Math.min(totalPages, page + 2); p++) {
            html += '<li class="page-item ' + (p === page ? 'active' : '') + '"><a class="page-link ' + cls + '" href="#" data-page="' + p + '">' + p + '</a></li>';
        }
        html += '<li class="page-item ' + (page >= totalPages ? 'disabled' : '') + '"><a class="page-link ' + cls + '" href="#" data-page="' + Math.min(totalPages, page + 1) + '">&raquo;</a></li>';
        html += '</ul></nav>';
        return html;
    }

    function cargarTitulos(page) {
        const q = document.getElementById('searchTitles').value.trim();
        const params = new URLSearchParams({ ajax_type: 'search_titles', search: q, page: String(page || 1) });
        fetch('?' + params.toString())
            .then(function(r) { return r.json(); })
            .then(function(d) {
                document.getElementById('titlesResults').innerHTML = d.html || '';
                document.getElementById('badgeTotalTitulos').textContent = (d.total || 0).toLocaleString() + ' títulos';
                document.getElementById('pagTitulos').innerHTML = buildPagHtml(d.page, d.total_pages, d.total, 'pag-tit-link');
            });
    }

    function cargarRelaciones(page) {
        const params = new URLSearchParams({
            ajax_type: 'search_relations',
            search: document.getElementById('searchRelations').value.trim(),
            pensum: document.getElementById('filtroRelPensum').value,
            prioridad: document.getElementById('filtroRelPrioridad').value,
            tipo_cur: document.getElementById('filtroRelTipoCur').value,
            limit: document.getElementById('filtroRelLimit').value,
            page: String(page || 1),
        });
        fetch('?' + params.toString())
            .then(function(r) { return r.json(); })
            .then(function(d) {
                document.getElementById('relationsResults').innerHTML = d.html || '';
                document.getElementById('badgeTotalRel').textContent = (d.total || 0).toLocaleString() + ' relaciones';
                document.getElementById('pagRelaciones').innerHTML = buildPagHtml(d.page, d.total_pages, d.total, 'pag-rel-link');
            });
    }

    document.getElementById('searchTitles').addEventListener('input', function() {
        clearTimeout(tTimer);
        tTimer = setTimeout(function() { cargarTitulos(1); }, 220);
    });
    document.getElementById('searchRelations').addEventListener('input', function() {
        clearTimeout(rTimer);
        rTimer = setTimeout(function() { cargarRelaciones(1); }, 220);
    });
    ['filtroRelPensum', 'filtroRelPrioridad', 'filtroRelTipoCur', 'filtroRelLimit'].forEach(function(id) {
        document.getElementById(id).addEventListener('change', function() { cargarRelaciones(1); });
    });

    document.addEventListener('click', function(e) {
        const pt = e.target.closest('.pag-tit-link');
        if (pt) { e.preventDefault(); cargarTitulos(parseInt(pt.getAttribute('data-page'), 10) || 1); return; }

        const pr = e.target.closest('.pag-rel-link');
        if (pr) { e.preventDefault(); cargarRelaciones(parseInt(pr.getAttribute('data-page'), 10) || 1); return; }

        const ed = e.target.closest('.edit-title');
        if (ed) {
            document.getElementById('editTitleId').value = ed.getAttribute('data-id');
            document.getElementById('editTitleName').value = ed.getAttribute('data-nombre');
            document.getElementById('editTitleDescription').value = ed.getAttribute('data-descripcion');
            if (window.jQuery && jQuery('#editTitleModal').modal) jQuery('#editTitleModal').modal('show');
        }
    });

    cargarTitulos(1);
    cargarRelaciones(1);
});
</script>

<?php include("includes/footer.php"); ?>