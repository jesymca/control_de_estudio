# Política de No Duplicación de Código (Principio DRY)

> **Regla obligatoria para todo el equipo y asistentes de IA:**
> **ESTÁ PROHIBIDO duplicar código o crear funciones repetidas en este proyecto.**

---

## 1. Reglas estrictas para `funciones/functions.php` y servicios (`funciones/services/`)

1. **Buscar antes de crear:**
   Antes de escribir cualquier función nueva en `funciones/functions.php`, es obligatorio buscar si ya existe una función igual o similar:
   ```bash
   grep -n "function nombre" funciones/functions.php
   ```
   También revisar `funciones/services/*.php`.

2. **Prohibido usar `if (!function_exists(...))` para ocultar duplicados:**
   No envolver una función en `if (!function_exists(...))` como excusa para copiar y pegar otra versión de la misma función en otra parte del archivo. Si la función necesita un comportamiento adicional, se **extiende o parametriza la función existente**.

3. **Prohibido copiar funciones cambiando solo la tabla, columna o rol:**
   Si dos o más funciones comparten la misma estructura (consultas a catálogos, eliminaciones por ID, verificación de perfil/rol, listados de mensajes, consultas de `notas_pendientes` vs `notas_definitivas`, renderizado de alertas o `<option>`), se debe:
   - Extraer un **helper interno parametrizado** (ej. `_obtenerCatalogoSimple(...)`, `_eliminarRegistroPorId(...)`, `_requirePerfil(...)`, `_obtenerInfoGrupoPorTabla(...)`).
   - Hacer que las funciones públicas deleguen en ese helper en una sola línea si se requiere mantener compatibilidad de firma.

4. **Mantener una única fuente de verdad:**
   - No crear funciones con nombres distintos que hagan lo mismo (ej. `display_error` vs `display_error2`, `obtenerCarreras` vs `obtener_carreras`).
   - Cuando se detecte código muerto o duplicado, debe eliminarse o consolidarse en un único punto.

---

## 2. Reglas generales para el resto del proyecto

- **Módulos y vistas (`admin/`, `super_user/`, `director_de_carrera/`, `docente/`, `estudiante/`):** evitar copiar archivos completos o bloques extensos de lógica PHP/SQL entre carpetas; extraer lógica común a funciones o servicios compartidos.
- **Validación obligatoria después de cada refactor:** ejecutar `php -l <archivo.php>` para garantizar cero errores de sintaxis y verificar que no existan nombres de funciones duplicadas.
