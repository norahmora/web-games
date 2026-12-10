var express = require('express');
var router = express.Router();
var data = require('../data/data');
var auth = require('../middleware/auth');
var admin = require('../middleware/admin');

// Paginación reutilizable (perfil y colección).
// Recibe la lista completa y lo que llega en la URL (req.query.pagina) y
// devuelve solo los elementos de esa página, la página actual y el total.
function paginar(lista, paginaPedida, porPagina) {
  // Math.ceil redondea hacia arriba: 26 / 12 = 2,16 → 3 páginas.
  // Math.max(1, ...) para que haya al menos 1 página aunque la lista esté vacía.
  var totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));

  // Llega como texto ("2"); parseInt lo pasa a número. Si no hay o no es
  // un número (?pagina=hola), es la 1.
  var paginaActual = parseInt(paginaPedida) || 1;
  // Fuera de rango (?pagina=0 o ?pagina=99): se ajusta a la primera o la última.
  if (paginaActual < 1) {
    paginaActual = 1;
  }
  if (paginaActual > totalPaginas) {
    paginaActual = totalPaginas;
  }

  // slice(inicio, fin) corta el array sin modificarlo (fin no incluido):
  // página 1 → slice(0, 12), página 2 → slice(12, 24)...
  var inicio = (paginaActual - 1) * porPagina;

  return {
    elementos: lista.slice(inicio, inicio + porPagina),
    paginaActual: paginaActual,
    totalPaginas: totalPaginas
  };
}


/* Inicio */
router.get('/', function (req, res) {
  res.render('index', { title: 'Inicio', pagina: 'inicio', juegos: data.obtenerJuegos().slice(0, 6) });
});

/* Ficha de un juego: /juego/3, /juego/15... */
// ":id" es un parámetro: Express guarda lo que venga en esa parte de la URL
// en req.params.id (como texto, "3"; obtenerJuegoPorId ya lo pasa a número).
router.get('/juego/:id', auth, function (req, res, next) {
  var juego = data.obtenerJuegoPorId(req.params.id);

  // Las copias que tiene el usuario de este juego, para mostrarlas debajo.
  // De momento el usuario es el 1 (usuario123) a mano: cuando haya login,
  // se cambiará por el id del usuario que ha iniciado sesión.
  var copias = data.obtenerCopiasDeJuego(1, req.params.id);

  // Si no existe el juego NI tienes copias suyas (/juego/999 o /juego/hola),
  // next() pasa la petición al siguiente manejador; como ninguna otra ruta
  // coincide, acaba en el "Not Found" que ya tiene app.js.
  // Si el juego se eliminó pero conservas copias, la ficha se sigue mostrando
  // (con juego = null) para que puedas verlas o eliminarlas.
  if (!juego && copias.length === 0) {
    return next();
  }

  res.render('juego', {
    title: juego ? juego.titulo : 'Juego eliminado',
    pagina: 'juego',
    juego: juego || null,
    copias: copias,
    // Para mostrar u ocultar la × de "Eliminar juego"
    esAdmin: data.esAdmin(req.session.usuarioId)
  });
});

/* Eliminar un juego del catálogo */
// POST y no DELETE: un <form> de HTML solo sabe enviar GET o POST.
// auth: hay sesión → admin: el usuario tiene rol "admin" (si no, 403).
router.post('/juego/:id/eliminar', auth, admin, function (req, res, next) {
  var eliminado = data.eliminarJuego(req.params.id);
  if (!eliminado) {
    return next();
  }
  // El juego ya no existe: se vuelve a Inicio.
  res.redirect('/');
});

/* Eliminar una copia de tu colección */
router.post('/copia/:id/eliminar', function (req, res, next) {
  // Usuario 1 a mano hasta que haya login: solo puede borrar SUS copias.
  var eliminada = data.eliminarCopia(1, req.params.id);
  if (!eliminada) {
    return next();
  }

  // Se vuelve a la ficha del juego si todavía existe (o si te quedan copias
  // suyas); si no, esa ficha daría 404, así que se vuelve al perfil.
  var juegoId = eliminada.juegoId;
  if (data.obtenerJuegoPorId(juegoId) || data.obtenerCopiasDeJuego(1, juegoId).length > 0) {
    return res.redirect('/juego/' + juegoId + '#copias-titulo');
  }
  res.redirect('/perfil#coleccion-titulo');
});

/* Catálogo completo de juegos (games.json), 12 por página */
router.get('/coleccion', auth, function (req, res) {
  var paginado = paginar(data.obtenerJuegos(), req.query.pagina, 12);

  res.render('coleccion', {
    title: 'Catálogo',
    pagina: 'coleccion',
    juegos: paginado.elementos,
    totalJuegos: data.obtenerJuegos().length,
    paginaActual: paginado.paginaActual,
    totalPaginas: paginado.totalPaginas,
    // Estilos de portada para el desplegable del modal "Añadir juego"
    portadas: data.PORTADAS
  });
});

/* Añadir un juego al catálogo (el formulario del modal de /coleccion) */
// POST porque GUARDA datos en games.json.
router.post('/agregar-juego', function (req, res) {
  // req.body: { titulo, plataforma, genero, anio, portada, imagen }
  var juego = data.agregarJuego(req.body);

  // Si faltan datos o ya existe ese juego en esa plataforma, se reabre el modal.
  if (!juego) {
    return res.redirect('/coleccion#nuevo-juego');
  }

  // Se lleva a la ficha del juego recién creado.
  res.redirect('/juego/' + juego.id);
});

/* Perfil del usuario */
router.get('/perfil', auth, function (req, res, next) {
  // De momento el usuario es el 1 (usuario123) a mano: cuando haya login,
  // se cambiará por el id del usuario que ha iniciado sesión.
  var usuario = data.obtenerUsuario(1);

  if (!usuario) {
    return next();
  }

  // --- Paginación: últimas copias agregadas, 12 por página ---
  var paginado = paginar(data.obtenerJuegosUsuarioPorFecha(1), req.query.pagina, 12);

  // OJO: "pagina" ya se usa para marcar el menú ('perfil'),
  // por eso el número de página va en "paginaActual".
  res.render('perfil', {
    title: 'Mi perfil',
    pagina: 'perfil',
    usuario: usuario,
    copias: paginado.elementos,
    paginaActual: paginado.paginaActual,
    totalPaginas: paginado.totalPaginas,
    // Para el desplegable del modal "Añadir copia", ordenados de la A a la Z
    juegos: data.obtenerJuegos().sort(function (a, b) {
      return a.titulo.localeCompare(b.titulo);
    })
  });
});

/* Añadir una copia (el formulario del modal del perfil) */
// POST y no GET porque GUARDA datos en users.json.
router.post('/agregar-copia', function (req, res) {
  // req.body trae los campos del formulario por su "name":
  // { juegoId: '3', formato: 'Físico', edicion: '...', conservacion: '...', horasJugadas: '5' }
  // Usuario 1 a mano hasta que haya login.
  var copia = data.agregarCopia(1, req.body);

  // Si no se pudo guardar (el juego no existe), se vuelve a abrir el modal.
  if (!copia) {
    return res.redirect('/perfil#nueva-copia');
  }

  // redirect y no render: si se hiciera render, al pulsar F5 el navegador
  // volvería a enviar el formulario y crearía la copia dos veces.
  // La copia nueva es la más reciente, así que sale la primera de la página 1.
  res.redirect('/perfil#coleccion-titulo');
});

/* Login */
router.get('/login', function (req, res) {
  // Si ya hay sesión iniciada, no tiene sentido mostrar el formulario
  if (req.session.usuarioId) {
    return res.redirect('/coleccion');
  }
  res.render('login', { title: 'Iniciar sesión', pagina: 'login' });
});

// Simulación de login
router.post('/login', function (req, res) {
  // Evita iniciar sesión de nuevo si ya hay una activa
  if (req.session.usuarioId) {
    return res.redirect('/coleccion');
  }

  var usuario = data.validarUsuario(req.body.username, req.body.password);

  if (!usuario) {
    return res.render('login', { title: 'Iniciar sesión', pagina: 'login', error: true });
  }

  req.session.usuarioId = usuario.id;
  res.redirect('/coleccion');
});

//* Logout */
router.get('/logout', function (req, res) {
  req.session.destroy(function () {
    res.redirect('/');
  });
});

/* Contacto */
router.get('/contacto', function (req, res) {
  res.render('contacto', { title: 'Contacto', pagina: 'contacto' });
});

// Simulación del envío del formulario de contacto.
router.post('/contacto', function (req, res) {
  res.render('contacto', { title: 'Contacto', pagina: 'contacto', enviado: true });
});

module.exports = router;

