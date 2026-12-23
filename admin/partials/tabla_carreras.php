<?php 
require_once(__DIR__.'/../../funciones/functions.php');

// Obtener lista de carreras con manejo de errores
try {
    $carreras = obtenerListaCompletaCarreras();
    if ($carreras === false) {
        throw new Exception("Error al obtener la lista de carreras");
    }
} catch (Exception $e) {
    error_log($e->getMessage());
    $carreras = []; // Array vacío para evitar errores en la vista
    echo '<div class="alert alert-danger">Error al cargar los datos. Por favor intente nuevamente.</div>';
}
// Pre-cargar todas las mallas con su conteo de materias en una sola consulta
$mallasPorCarrera = [];
$resMallas = $db->query("
    SELECT ml.id_malla, ml.id_carrera, ml.codigo_malla, ml.anio, ml.descripcion,
           COUNT(mm.id) AS total_materias
    FROM mallas ml
    LEFT JOIN malla_materia mm ON mm.id_malla = ml.id_malla
    GROUP BY ml.id_malla, ml.id_carrera, ml.codigo_malla, ml.anio, ml.descripcion
    ORDER BY (ml.codigo_malla LIKE '%-PNF') DESC, total_materias DESC, ml.anio DESC
");
if ($resMallas) {
    while ($mRow = $resMallas->fetch_assoc()) {
        $cid = (int)$mRow['id_carrera'];
        $mallasPorCarrera[$cid][] = $mRow;
    }
}
?>

<div class="table-responsive">
    <table class="table table-striped table-hover align-middle">
        <thead class="thead-dark">
            <tr>
                <th>ID</th>
                <th>Nombre</th>
                <th>Código</th>
                <th>Mallas Curriculares</th>
                <th>Estado</th>
                <th>Acciones</th>
            </tr>
        </thead>
        <tbody>
            <?php if (!empty($carreras)): ?>
                <?php foreach ($carreras as $carrera): ?>
                <?php
                    $cid = (int)$carrera['id_carrera'];
                    $mallasCar = $mallasPorCarrera[$cid] ?? [];
                    $mallaPrincipalId = !empty($mallasCar) ? (int)$mallasCar[0]['id_malla'] : 0;
                ?>
                <tr>
                    <td><?= htmlspecialchars($carrera['id_carrera']) ?></td>
                    <td class="font-weight-bold"><?= htmlspecialchars($carrera['nombre_carrera']) ?></td>
                    <td>
                        <?= htmlspecialchars($carrera['cod_carrera']) ?>
                        <?php if (!empty($carrera['cod_pensum'])): ?>
                            <span class="badge badge-light border ml-1"><?= htmlspecialchars($carrera['cod_pensum']) ?></span>
                        <?php endif; ?>
                    </td>
                    <td style="min-width:250px;">
                        <?php if (!empty($mallasCar)): ?>
                            <form method="POST" action="ver_pensum.php" class="m-0 d-flex align-items-center" style="gap:6px;">
                                <input type="hidden" name="id_carrera" value="<?= $cid ?>">
                                <select name="id_malla" class="form-control form-control-sm" onchange="if(this.value) this.form.submit();">
                                    <option value="">-- Ver malla (<?= count($mallasCar) ?> disp.) --</option>
                                    <?php foreach ($mallasCar as $ml): ?>
                                        <option value="<?= (int)$ml['id_malla'] ?>">
                                            <?= htmlspecialchars($ml['codigo_malla']) ?>
                                            <?= !empty($ml['anio']) ? ' (' . (int)$ml['anio'] . ')' : '' ?>
                                            — <?= (int)$ml['total_materias'] ?> mat.
                                        </option>
                                    <?php endforeach; ?>
                                </select>
                            </form>
                        <?php else: ?>
                            <span class="text-muted small">Sin mallas registradas</span>
                        <?php endif; ?>
                    </td>
                    <td>
                        <span class="badge badge-<?= $carrera['activa'] ? 'success' : 'secondary' ?>">
                            <?= $carrera['activa'] ? 'Activa' : 'Inactiva' ?>
                        </span>
                    </td>
                    <td class="text-nowrap">

                    <?php if (tienePermiso('gestionar_carrera')): ?>
                        <button class="btn btn-sm btn-warning btn-editar" 
                                data-id="<?= $cid ?>" 
                                onclick="cargarModalEditar(this)">
                            <i class="fas fa-edit"></i> Editar
                        </button>
                    <?php endif; ?>
                        
                        <?php if ($carrera['activa']): ?>
                            <?php if (tienePermiso('gestionar_carrera')): ?>
                            <button class="btn btn-sm btn-danger btn-cambiar-estado" 
                                    data-id="<?= $cid ?>" 
                                    data-accion="desactivar">
                                <i class="fas fa-toggle-off"></i> Desactivar
                            </button>
                            <?php endif; ?>
                        <?php else: ?>
                            <button class="btn btn-sm btn-success btn-cambiar-estado" 
                                    data-id="<?= $cid ?>" 
                                    data-accion="activar">
                                <i class="fas fa-toggle-on"></i> Activar
                            </button>
                        <?php endif; ?>
                        
                        <!-- Ver Pensum (malla principal oficial) vía POST -->
                        <form method="POST" action="ver_pensum.php" class="d-inline m-0">
                            <input type="hidden" name="id_carrera" value="<?= $cid ?>">
                            <?php if ($mallaPrincipalId > 0): ?>
                                <input type="hidden" name="id_malla" value="<?= $mallaPrincipalId ?>">
                            <?php endif; ?>
                            <button type="submit" class="btn btn-sm btn-info" title="Ver Malla / Pensum Principal">
                                <i class="fas fa-book"></i> Ver Pensum
                            </button>
                        </form>

                        <a href="duplicar_carrera.php?id=<?= $cid ?>" 
                           class="btn btn-sm btn-outline-primary ml-1" title="Crear nueva malla/versión de esta carrera">
                            <i class="fas fa-copy"></i> Duplicar
                        </a>
                    </td>
                </tr>
                <?php endforeach; ?>
            <?php else: ?>
                <tr>
                    <td colspan="6" class="text-center">No hay carreras registradas</td>
                </tr>
            <?php endif; ?>
        </tbody>
    </table>
</div>

<script>
function cargarModalEditar(button) {
    const idCarrera = $(button).data('id');
    console.log("ID obtenido del botón:", idCarrera);
    
    if (!idCarrera || isNaN(idCarrera) || idCarrera <= 0) {
        console.error("ID inválido:", idCarrera);
        mostrarAlerta('danger', "Error: ID de carrera inválido");
        return;
    }

    $.ajax({
        url: 'partials/editar_carrera_modal.php',
        type: 'GET',
        data: { id: idCarrera },
        dataType: 'html',
        beforeSend: function() {
            console.log("Enviando ID válido:", idCarrera);
            // Mostrar spinner de carga
            $('#modalEditarCarrera .modal-content').html(`
                <div class="modal-body text-center py-4">
                    <div class="spinner-border text-primary" role="status">
                        <span class="sr-only">Cargando...</span>
                    </div>
                    <p class="mt-2">Cargando información de la carrera...</p>
                </div>
            `);
            $('#modalEditarCarrera').modal('show');
        },
        success: function(data) {
            $('#modalEditarCarrera .modal-content').html(data);
        },
        error: function(xhr, status, error) {
            console.error("Error en la solicitud:", {
                status: status,
                error: error,
                response: xhr.responseText
            });
            $('#modalEditarCarrera .modal-content').html(`
                <div class="modal-body">
                    <div class="alert alert-danger">
                        Error al cargar los datos. Por favor intente nuevamente.
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-dismiss="modal">Cerrar</button>
                </div>
            `);
        }
    });
}

function mostrarAlerta(tipo, mensaje) {
    // Cerrar alertas existentes
    $('.alert-dismissible').alert('close');
    
    // Crear nueva alerta
    var alerta = `
        <div class="alert alert-${tipo} alert-dismissible fade show" role="alert">
            ${mensaje}
            <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                <span aria-hidden="true">&times;</span>
            </button>
        </div>
    `;
    
    // Insertar la alerta en el contenedor principal
    $('.container').prepend(alerta);
    
    // Cerrar automáticamente después de 5 segundos
    setTimeout(function() {
        $('.alert-dismissible').alert('close');
    }, 5000);
}
</script>