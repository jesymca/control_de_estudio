<?php
/**
 * Punto de entrada protegido para el módulo de Certificaciones y Grados PNF.
 * Integra la cabecera y pie de página del sistema (admin / super_user) y ejecuta
 * las peticiones API directamente contra app.py mediante cgi_bridge.py.
 */
require_once __DIR__ . '/../funciones/functions.php';

if (!isLoggedIn()) {
    $_SESSION['msg'] = "Debe iniciar sesión primero";
    header('Location: ../login.php');
    exit;
}

$perfilActual = $_SESSION['current_profile'] ?? '';
if (!in_array($perfilActual, ['admin', 'super_user'], true) || (!isAdmin() && !isSuperUser())) {
    $_SESSION['error'] = "Acceso denegado: Se requieren privilegios de administrador o superusuario";
    $redirect = $perfilActual !== '' ? '../' . $perfilActual . '/home.php' : '../index.php';
    header('Location: ' . $redirect);
    exit;
}

$route = $_GET['__route__'] ?? '/';

if ($route === '/' || $route === '/index.html') {
    $html = file_get_contents(__DIR__ . '/static/index.html');
    if ($html === false) {
        http_response_code(500);
        echo 'No se pudo cargar la interfaz del módulo.';
        exit;
    }

    // Extraer CSS y cuerpo interno de static/index.html sin romper Bootstrap ni el navbar/footer
    $styleBlock = '';
    if (preg_match('/<style>(.*?)<\/style>/s', $html, $mStyle)) {
        $css = $mStyle[1];
        $css = str_replace('* { box-sizing: border-box; margin: 0; padding: 0; }', '.pnf-cert-wrapper * { box-sizing: border-box; }', $css);
        $css = preg_replace('/\bbody\s*\{/', '.pnf-cert-wrapper {', $css, 1);
        $css = preg_replace('/\bheader\b/', '.pnf-cert-wrapper header', $css);
        $css = preg_replace('/\bmain\b/', '.pnf-cert-wrapper main', $css);
        $styleBlock = "<style>\n" . $css . "\n.pnf-cert-wrapper { margin: -10px 0 30px 0; }\n</style>\n";
    }

    $bodyInner = $html;
    if (preg_match('/<body>(.*?)<\/body>/s', $html, $mBody)) {
        $bodyInner = $mBody[1];
    }

    $titulopag = "Certificaciones y Grados PNF";
    $includesDir = __DIR__ . '/../' . $perfilActual . '/includes';

    ob_start();
    include $includesDir . '/head.php';
    $headHtml = ob_get_clean();

    ob_start();
    include $includesDir . '/footer.php';
    $footerHtml = ob_get_clean();

    // Asegurar que enlaces relativos del menú (ej. en super_user) apunten a su carpeta de rol
    $fixRelativeLinks = function (string $chunk) use ($perfilActual): string {
        return preg_replace(
            '/href="([a-zA-Z0-9_-]+\.php(?:\?[^"]*)?)"/',
            'href="../' . $perfilActual . '/$1"',
            $chunk
        );
    };

    echo $fixRelativeLinks($headHtml);
    echo $styleBlock;
    echo '<div class="pnf-cert-wrapper">' . "\n" . $bodyInner . "\n</div>\n";
    echo $fixRelativeLinks($footerHtml);
    exit;
}

$params = $_GET;
unset($params['__route__']);
$qs = http_build_query($params);
$fullPath = $route . ($qs !== '' ? '?' . $qs : '');

$rawBody = ($_SERVER['REQUEST_METHOD'] === 'POST') ? file_get_contents('php://input') : '';
$payload = json_encode([
    'method' => $_SERVER['REQUEST_METHOD'] ?? 'GET',
    'path' => $fullPath,
    'content_type' => $_SERVER['CONTENT_TYPE'] ?? 'application/json',
    'body_b64' => $rawBody !== '' ? base64_encode($rawBody) : '',
]);

$descriptors = [
    0 => ['pipe', 'r'],
    1 => ['pipe', 'w'],
    2 => ['pipe', 'w'],
];

$proc = proc_open('/usr/bin/python3 ' . escapeshellarg(__DIR__ . '/cgi_bridge.py'), $descriptors, $pipes, __DIR__);
if (!is_resource($proc)) {
    http_response_code(500);
    echo 'No se pudo ejecutar el motor de Certificaciones PNF.';
    exit;
}

fwrite($pipes[0], $payload);
fclose($pipes[0]);

$stdout = stream_get_contents($pipes[1]);
$stderr = stream_get_contents($pipes[2]);
fclose($pipes[1]);
fclose($pipes[2]);
$exitCode = proc_close($proc);

if ($exitCode !== 0 || $stdout === false || strpos($stdout, "\n") === false) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Error ejecutando el motor PNF', 'detail' => trim((string)$stderr)]);
    exit;
}

[$metaLine, $body] = explode("\n", $stdout, 2);
$meta = json_decode($metaLine, true);
$status = (int)($meta['status'] ?? 200);
$headers = $meta['headers'] ?? [];

http_response_code($status);
foreach ($headers as $k => $v) {
    if (in_array(strtolower($k), ['content-type', 'content-disposition'], true)) {
        header($k . ': ' . $v);
    }
}
echo $body;
