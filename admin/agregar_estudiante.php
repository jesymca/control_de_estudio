<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$titulopag = "Agregar Estudiante";
require_once('../funciones/functions.php');

//CARGAR PERMISOS
cargarPermisosUsuario();
verificarPermiso('agregar_estudiante');

// LLAMAR A LA FUNCIÓN DE VISITA
visita();

// Obtener los datos necesarios usando las nuevas funciones
$tiposCedula = obtenerTiposCedula($db);
$estadosCiviles = obtenerEstadosCiviless($db);
$tiposVivienda = obtenerTiposVivienda($db);
$tenenciasVivienda = obtenerTenenciaViviendas($db);
$opcionesStatus = obtenerOpcionesStatus($db);
$carreras = obtenerTodasLasCarreras();
$ingresos = obtenerIngresos($db);

// Cargar período activo y sus secciones para el selector de carga masiva inteligente
$periodoActivoMasivo = null;
$seccionesActivasMasivo = [];
$resPerM = $db->query("SELECT id_periodo, nombre_periodo FROM periodos_academicos WHERE activo = 1 ORDER BY id_periodo DESC LIMIT 1");
if ($resPerM && $rPM = $resPerM->fetch_assoc()) {
    $periodoActivoMasivo = $rPM;
    $idPerM = (int)$rPM['id_periodo'];
    $resSecM = $db->query("
        SELECT s.id_seccion, s.codigo_seccion, s.capacidad_maxima, c.nombre_carrera,
               (SELECT COUNT(*) FROM estudiante_seccion es WHERE es.id_seccion = s.id_seccion AND (es.estatus = 'activo' OR es.estatus IS NULL)) AS inscritos
        FROM secciones s
        INNER JOIN carreras c ON c.id_carrera = s.id_carrera
        WHERE s.id_periodo = {$idPerM}
        ORDER BY c.nombre_carrera ASC, s.codigo_seccion ASC
    ");
    if ($resSecM) {
        while ($sRow = $resSecM->fetch_assoc()) {
            $seccionesActivasMasivo[] = $sRow;
        }
    }
}

// Procesar el formulario individual cuando se envía
if ($_SERVER["REQUEST_METHOD"] == "POST") {
    $validacion = validarEstudiante($_POST);
    if ($validacion === true) {
        $resultado = insertarEstudiante($_POST);
        if ($resultado['success']) {
            $success_message = $resultado['message'];
        } else {
            $error_message = $resultado['message'];
        }
    } else {
        $error_message = implode("<br>", $validacion);
    }
}

include("includes/head.php");
?>

<div class="container-fluid px-4 py-4">
    <div class="row">
        <div class="col-12">
            <div class="card border-0 shadow-sm">
                <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center flex-wrap">
                    <h5 class="mb-0 text-primary font-weight-bold"><i class="fas fa-user-graduate mr-2"></i>Agregar Nuevo Estudiante</h5>
                    <a href="estudiantes.php" class="btn btn-outline-secondary btn-sm">
                        <i class="fas fa-list mr-1"></i> Volver al Listado
                    </a>
                </div>
                <div class="card-body">
                    <?php if (isset($success_message)): ?>
                        <div class="alert alert-success alert-dismissible fade show" role="alert">
                            <?php echo $success_message; ?>
                            <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                                <span aria-hidden="true">&times;</span>
                            </button>
                        </div>
                    <?php endif; ?>
                    
                    <?php if (isset($error_message)): ?>
                        <div class="alert alert-danger alert-dismissible fade show" role="alert">
                            <?php echo $error_message; ?>
                            <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                                <span aria-hidden="true">&times;</span>
                            </button>
                        </div>
                    <?php endif; ?>
                    
                    <!-- Pestañas (Vanilla JS, compatible con Bootstrap 4 y 5) -->
                    <ul class="nav nav-tabs mb-4" id="estudianteTabs" role="tablist">
                        <li class="nav-item">
                            <a class="nav-link active font-weight-bold" id="individual-tab" href="#individual" role="tab" data-target-pane="individual">
                                <i class="fas fa-user mr-1"></i> Registro Individual
                            </a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link font-weight-bold" id="masivo-tab" href="#masivo" role="tab" data-target-pane="masivo">
                                <i class="fas fa-file-excel mr-1 text-success"></i> Carga Masiva (Excel / CSV)
                            </a>
                        </li>
                    </ul>
                    
                    <div class="tab-content" id="estudianteTabsContent">
                        <!-- Formulario individual -->
                        <div class="tab-pane fade show active" id="individual" role="tabpanel">
                            <?php
                            $esModal = false;
                            include('_formulario_estudiante.php');
                            ?>
                        </div>
                        
                        <!-- Carga Masiva Inteligente (Excel .xlsx y CSV) -->
                        <div class="tab-pane fade" id="masivo" role="tabpanel" style="display:none;">
                            <div class="alert alert-light border shadow-sm mb-4">
                                <div class="d-flex justify-content-between align-items-center flex-wrap" style="gap:10px;">
                                    <div>
                                        <h6 class="font-weight-bold text-primary mb-1">
                                            <i class="fas fa-magic mr-1"></i>Carga Masiva Inteligente (Excel <code>.xlsx</code> o <code>.csv</code>)
                                        </h6>
                                        <p class="small text-muted mb-0">
                                            Solo son obligatorias las columnas <strong>Cédula</strong> y <strong>Nombre Completo</strong>. La edad se calcula automáticamente desde la fecha de nacimiento, y el sistema previsualiza todo antes de guardar.
                                        </p>
                                    </div>
                                    <div class="d-flex flex-wrap" style="gap:8px;">
                                        <a href="ajax_carga_masiva_estudiantes.php?plantilla=xlsx" class="btn btn-success btn-sm font-weight-bold">
                                            <i class="fas fa-file-excel mr-1"></i> Descargar Plantilla Excel (.xlsx)
                                        </a>
                                        <a href="ajax_carga_masiva_estudiantes.php?plantilla=csv" class="btn btn-outline-secondary btn-sm">
                                            <i class="fas fa-file-csv mr-1"></i> Plantilla CSV (.csv)
                                        </a>
                                    </div>
                                </div>
                            </div>

                            <form id="formCargaMasiva" enctype="multipart/form-data">
                                <div class="row">
                                    <div class="col-md-4 mb-3">
                                        <label class="font-weight-bold small">1. Archivo Excel (.xlsx) o CSV (.csv) <span class="text-danger">*</span></label>
                                        <input type="file" class="form-control form-control-sm" id="archivoMasivo" name="archivo" accept=".xlsx,.csv" required>
                                        <small class="text-muted">Compatible con Microsoft Excel, LibreOffice Calc y Google Sheets.</small>
                                    </div>

                                    <div class="col-md-4 mb-3">
                                        <label class="font-weight-bold small">2. ¿Cómo asignar a secciones? (Período: <?= htmlspecialchars($periodoActivoMasivo['nombre_periodo'] ?? 'Sin activo') ?>)</label>
                                        <select name="modo_seccion" id="modoSeccionMasivo" class="form-control form-control-sm">
                                            <option value="inteligente" selected>Inteligente (usa columna Sección o busca cupo por carrera)</option>
                                            <option value="unica">Enviar TODOS a una misma sección</option>
                                            <option value="ninguna">Solo registrar estudiantes (sin asignar sección)</option>
                                        </select>
                                    </div>

                                    <div class="col-md-4 mb-3" id="boxSeccionFija" style="display:none;">
                                        <label class="font-weight-bold small">Sección destino única:</label>
                                        <select name="id_seccion_fija" id="idSeccionFija" class="form-control form-control-sm">
                                            <option value="0">-- Seleccione sección activa --</option>
                                            <?php foreach ($seccionesActivasMasivo as $secM): ?>
                                                <option value="<?= (int)$secM['id_seccion'] ?>">
                                                    <?= htmlspecialchars($secM['codigo_seccion']) ?> — <?= htmlspecialchars($secM['nombre_carrera']) ?> (<?= (int)$secM['inscritos'] ?>/<?= (int)$secM['capacidad_maxima'] ?>)
                                                </option>
                                            <?php endforeach; ?>
                                        </select>
                                    </div>

                                    <div class="col-md-4 mb-3" id="boxCarreraDefecto">
                                        <label class="font-weight-bold small">3. Carrera por defecto (si el archivo no la trae):</label>
                                        <select name="id_carrera_defecto" id="idCarreraDefecto" class="form-control form-control-sm">
                                            <option value="0">-- Detectar desde la columna Carrera del archivo --</option>
                                            <?php foreach ($carreras as $c): ?>
                                                <?php if ((int)$c['id_carrera'] <= 0) continue; ?>
                                                <option value="<?= (int)$c['id_carrera'] ?>"><?= htmlspecialchars($c['nombre_carrera']) ?></option>
                                            <?php endforeach; ?>
                                        </select>
                                    </div>
                                </div>

                                <div class="d-flex align-items-center flex-wrap" style="gap:10px;">
                                    <button type="submit" class="btn btn-primary font-weight-bold" id="btnPrevisualizarMasivo">
                                        <i class="fas fa-eye mr-1"></i> Previsualizar Archivo (Sin guardar aún)
                                    </button>
                                    <button type="button" class="btn btn-outline-secondary btn-sm" id="btnLimpiarPreview" style="display:none;">
                                        <i class="fas fa-times mr-1"></i> Limpiar
                                    </button>
                                </div>
                            </form>

                            <div id="alertaMasiva" class="mt-3"></div>

                            <!-- Zona de Previsualización -->
                            <div id="zonaPreviewMasiva" class="mt-4" style="display:none;">
                                <div class="row mb-3 text-center">
                                    <div class="col-6 col-md-3 mb-2">
                                        <div class="border rounded p-2 bg-light">
                                            <div class="h5 mb-0 font-weight-bold text-dark" id="prevTotal">0</div>
                                            <small class="text-muted">Total filas</small>
                                        </div>
                                    </div>
                                    <div class="col-6 col-md-3 mb-2">
                                        <div class="border rounded p-2 bg-light">
                                            <div class="h5 mb-0 font-weight-bold text-success" id="prevNuevos">0</div>
                                            <small class="text-muted">Nuevos a crear</small>
                                        </div>
                                    </div>
                                    <div class="col-6 col-md-3 mb-2">
                                        <div class="border rounded p-2 bg-light">
                                            <div class="h5 mb-0 font-weight-bold text-info" id="prevExistentes">0</div>
                                            <small class="text-muted">Ya existen (se reactivan/asignan)</small>
                                        </div>
                                    </div>
                                    <div class="col-6 col-md-3 mb-2">
                                        <div class="border rounded p-2 bg-light">
                                            <div class="h5 mb-0 font-weight-bold text-danger" id="prevErrores">0</div>
                                            <small class="text-muted">Con errores (se omiten)</small>
                                        </div>
                                    </div>
                                </div>

                                <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap" style="gap:8px;">
                                    <h6 class="font-weight-bold mb-0"><i class="fas fa-table mr-1 text-primary"></i>Vista Previa antes de Guardar</h6>
                                    <button type="button" class="btn btn-success font-weight-bold" id="btnConfirmarMasivo">
                                        <i class="fas fa-check-circle mr-1"></i> Confirmar y Cargar Estudiantes
                                    </button>
                                </div>

                                <div class="table-responsive" style="max-height:420px;overflow-y:auto;">
                                    <table class="table table-bordered table-hover table-sm mb-0">
                                        <thead class="thead-light" style="position:sticky;top:0;z-index:1;">
                                            <tr>
                                                <th>Fila</th>
                                                <th>Estado</th>
                                                <th>Cédula</th>
                                                <th>Nombre Completo</th>
                                                <th>Carrera</th>
                                                <th>Fecha Nac. (Edad)</th>
                                                <th>Sección Destino</th>
                                                <th>Observación</th>
                                            </tr>
                                        </thead>
                                        <tbody id="tbodyPreviewMasiva"></tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function() {
    // 1. Control de pestañas en Vanilla JS (sin depender de jQuery antes del footer)
    const tabLinks = document.querySelectorAll('#estudianteTabs a[data-target-pane]');
    const panes = {
        individual: document.getElementById('individual'),
        masivo: document.getElementById('masivo')
    };

    function activarTab(nombre) {
        tabLinks.forEach(function(a) {
            const esActivo = a.getAttribute('data-target-pane') === nombre;
            a.classList.toggle('active', esActivo);
        });
        Object.keys(panes).forEach(function(key) {
            const el = panes[key];
            if (!el) return;
            const visible = (key === nombre);
            el.style.display = visible ? 'block' : 'none';
            el.classList.toggle('show', visible);
            el.classList.toggle('active', visible);
        });
    }

    tabLinks.forEach(function(a) {
        a.addEventListener('click', function(e) {
            e.preventDefault();
            activarTab(a.getAttribute('data-target-pane'));
        });
    });

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('tab') === 'masivo') {
        activarTab('masivo');
    }

    // 2. Mostrar/ocultar selector de sección fija según el modo elegido
    const selModo = document.getElementById('modoSeccionMasivo');
    const boxSeccionFija = document.getElementById('boxSeccionFija');
    if (selModo && boxSeccionFija) {
        selModo.addEventListener('change', function() {
            boxSeccionFija.style.display = (selModo.value === 'unica') ? 'block' : 'none';
        });
    }

    // 3. Previsualización AJAX (Excel .xlsx / CSV)
    const formMasiva = document.getElementById('formCargaMasiva');
    const alertaDiv = document.getElementById('alertaMasiva');
    const zonaPreview = document.getElementById('zonaPreviewMasiva');
    const tbodyPreview = document.getElementById('tbodyPreviewMasiva');
    const btnPreview = document.getElementById('btnPrevisualizarMasivo');
    const btnConfirmar = document.getElementById('btnConfirmarMasivo');
    const btnLimpiar = document.getElementById('btnLimpiarPreview');

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function mostrarAlertaMasiva(tipo, html) {
        alertaDiv.innerHTML = '<div class="alert alert-' + tipo + ' py-2 mb-0">' + html + '</div>';
    }

    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', function() {
            zonaPreview.style.display = 'none';
            btnLimpiar.style.display = 'none';
            tbodyPreview.innerHTML = '';
            alertaDiv.innerHTML = '';
            formMasiva.reset();
            if (boxSeccionFija) boxSeccionFija.style.display = 'none';
        });
    }

    if (formMasiva) {
        formMasiva.addEventListener('submit', function(e) {
            e.preventDefault();
            const fd = new FormData(formMasiva);
            fd.append('action', 'preview');

            btnPreview.disabled = true;
            btnPreview.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Analizando archivo...';
            alertaDiv.innerHTML = '';

            fetch('ajax_carga_masiva_estudiantes.php', { method: 'POST', body: fd })
                .then(function(r) { return r.json(); })
                .then(function(res) {
                    btnPreview.disabled = false;
                    btnPreview.innerHTML = '<i class="fas fa-eye mr-1"></i> Previsualizar Archivo (Sin guardar aún)';

                    if (!res.ok) {
                        zonaPreview.style.display = 'none';
                        mostrarAlertaMasiva('danger', '<i class="fas fa-exclamation-triangle mr-1"></i> ' + esc(res.error || 'Error al analizar el archivo.'));
                        return;
                    }

                    document.getElementById('prevTotal').textContent = res.stats.total;
                    document.getElementById('prevNuevos').textContent = res.stats.nuevos;
                    document.getElementById('prevExistentes').textContent = res.stats.existentes;
                    document.getElementById('prevErrores').textContent = res.stats.errores;

                    let html = '';
                    (res.rows || []).forEach(function(r) {
                        let badge = '<span class="badge badge-success">Nuevo</span>';
                        let rowCls = '';
                        if (r.estado === 'existente') {
                            badge = '<span class="badge badge-info">Ya existe</span>';
                        } else if (r.estado === 'error') {
                            badge = '<span class="badge badge-danger">Error</span>';
                            rowCls = 'table-danger';
                        }
                        const fnTxt = r.fecha_nac_fmt ? (esc(r.fecha_nac_fmt) + ' <small class="text-muted">(' + esc(r.edad) + ' años)</small>') : '<span class="text-muted small">--</span>';
                        const secTxt = r.codigo_seccion
                            ? ('<strong>' + esc(r.codigo_seccion) + '</strong>' + (r.motivo_seccion ? '<br><small class="text-muted">' + esc(r.motivo_seccion) + '</small>' : ''))
                            : '<span class="text-muted small">Sin sección</span>';
                        const obs = (r.errores && r.errores.length)
                            ? '<span class="text-danger small">' + esc(r.errores.join('; ')) + '</span>'
                            : (r.estado === 'existente' ? '<span class="text-info small">Se reactiva y actualiza</span>' : '<span class="text-success small">Listo para crear</span>');

                        html += '<tr class="' + rowCls + '">'
                            + '<td class="small">' + esc(r.fila) + '</td>'
                            + '<td>' + badge + '</td>'
                            + '<td class="small font-weight-bold text-nowrap">' + esc(r.cedula) + '</td>'
                            + '<td class="small">' + esc(r.nombre) + '</td>'
                            + '<td class="small">' + esc(r.nombre_carrera) + '</td>'
                            + '<td class="small text-nowrap">' + fnTxt + '</td>'
                            + '<td class="small">' + secTxt + '</td>'
                            + '<td>' + obs + '</td>'
                            + '</tr>';
                    });

                    tbodyPreview.innerHTML = html;
                    zonaPreview.style.display = 'block';
                    btnLimpiar.style.display = 'inline-block';

                    const validos = (res.stats.nuevos || 0) + (res.stats.existentes || 0);
                    btnConfirmar.disabled = (validos === 0);
                    btnConfirmar.innerHTML = '<i class="fas fa-check-circle mr-1"></i> Confirmar y Cargar ' + validos + ' Estudiante(s)';
                })
                .catch(function(err) {
                    btnPreview.disabled = false;
                    btnPreview.innerHTML = '<i class="fas fa-eye mr-1"></i> Previsualizar Archivo (Sin guardar aún)';
                    mostrarAlertaMasiva('danger', 'Error de conexión al analizar el archivo: ' + esc(err.message));
                });
        });
    }

    // 4. Confirmar y guardar en BD
    if (btnConfirmar) {
        btnConfirmar.addEventListener('click', function() {
            if (!confirm('¿Confirmas procesar e importar estos estudiantes al sistema?')) return;
            btnConfirmar.disabled = true;
            btnConfirmar.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Guardando estudiantes...';

            const fd = new FormData();
            fd.append('action', 'confirm');

            fetch('ajax_carga_masiva_estudiantes.php', { method: 'POST', body: fd })
                .then(function(r) { return r.json(); })
                .then(function(res) {
                    if (!res.ok) {
                        btnConfirmar.disabled = false;
                        btnConfirmar.innerHTML = '<i class="fas fa-check-circle mr-1"></i> Reintentar Carga';
                        mostrarAlertaMasiva('danger', '<i class="fas fa-times-circle mr-1"></i> ' + esc(res.error || 'No se pudo completar la carga.'));
                        return;
                    }
                    zonaPreview.style.display = 'none';
                    formMasiva.reset();
                    mostrarAlertaMasiva('success',
                        '<strong><i class="fas fa-check-circle mr-1"></i> ¡Carga masiva completada!</strong> '
                        + 'Creados: <strong>' + res.creados + '</strong> | '
                        + 'Existentes actualizados/reactivados: <strong>' + res.actualizados + '</strong> | '
                        + 'Asignados a sección: <strong>' + res.asignados_seccion + '</strong>'
                        + (res.secciones_creadas > 0 ? ' | Secciones nuevas creadas: <strong>' + res.secciones_creadas + '</strong>' : '')
                        + (res.omitidos > 0 ? ' | Omitidos con error: <strong>' + res.omitidos + '</strong>' : '')
                        + ' <a href="estudiantes.php" class="btn btn-sm btn-outline-success ml-2">Ver Estudiantes</a>'
                    );
                })
                .catch(function(err) {
                    btnConfirmar.disabled = false;
                    mostrarAlertaMasiva('danger', 'Error de conexión al guardar: ' + esc(err.message));
                });
        });
    }
});
</script>

<?php include("includes/footer.php"); ?>