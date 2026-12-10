// Acceso a los datos de los videojuegos (data/games.json) y de los usuarios (data/users.json)

// fs: módulo de Node para leer archivos
const fs = require('fs');
// path: módulo de Node para construir rutas de archivos
const path = require('path');

// Ruta absoluta al archivo JSON.
// __dirname es la carpeta donde está este archivo (data), así la ruta
// funciona se arranque el servidor desde donde se arranque.
const rutaArchivo = path.join(__dirname, 'games.json');
// Igual para el archivo de usuarios (credenciales + copias de cada uno)
const rutaUsuarios = path.join(__dirname, 'users.json');

//Funcion para validar al usuario
function validarUsuario(username, password) {
  var archivo = JSON.parse(fs.readFileSync(path.join(__dirname, 'users.json'), 'utf8'));
  return archivo.usuarios.find(function (u) {
    return u.usuario === username && u.contrasena === password;
  }) || null;
}

// Lee un archivo JSON y lo convierte en objeto de JavaScript.
// Se lee en cada llamada (y no una sola vez con require) para que, si se
// cambia el JSON, el cambio se vea sin reiniciar el servidor.
function leerJSON(ruta) {
  const texto = fs.readFileSync(ruta, 'utf8');
  return JSON.parse(texto);
}


// función que devuelve el listado de películas con metadatos completos (título, género, año, descripción, director, etc.).
// es lo que se verá cuando le des a ver todos los juegos en el route /juegos
function obtenerJuegos() {
  return leerJSON(rutaArchivo).juegos;
}

// función que devuelve un juego por id
//cuando en el catalogo hagas clic en uno de los juegos route /juego/id
function obtenerJuegoPorId(id) {
  // Lo que llega de la URL (req.params.id) es un texto ("3"), y en el JSON
  // el id es un número (3). Con === no serían iguales, por eso Number(id).
  // Si no existe, find devuelve undefined: la ruta debería responder 404.
  return obtenerJuegos().find(function (juego) {
    return juego.id === Number(id);
  });
}

// Datos que se usan en lugar de los del juego cuando una copia apunta a un
// juego que se ha eliminado del catálogo (la copia se conserva, el juego no).
const JUEGO_ELIMINADO = {
  titulo: 'Juego eliminado',
  plataforma: '—',
  genero: '—',
  anio: '—',
  portada: 'eliminado',
  imagen: ''
};

//funcion que devuelva todos los datos del usuario
//es lo que devuelve cuando entras en perfil de usuario
function obtenerUsuario(id) {
  const usuario = leerJSON(rutaUsuarios).usuarios.find(function (u) {
    return u.id === Number(id);
  });
  if (!usuario) {
    return undefined;
  }
  // Cada copia solo guarda juegoId: se le añaden los datos del juego
  // (título, plataforma, género...) para que la vista los tenga a mano.
  // Es como un JOIN entre las dos "tablas".
  const copias = usuario.copias.map(function (copia) {
  // Si el juego ya no existe, find devuelve undefined y juego.titulo daría
  // error: con || se usan los datos de JUEGO_ELIMINADO en su lugar.
  const juego = obtenerJuegoPorId(copia.juegoId) || JUEGO_ELIMINADO;
  return {
    id: copia.id,
    juegoId: copia.juegoId,
    juegoEliminado: juego === JUEGO_ELIMINADO,
    titulo: juego.titulo,
    plataforma: juego.plataforma,
    genero: juego.genero,
    anio: juego.anio,
    portada: juego.portada,
    imagen: juego.imagen,
    formato: copia.formato,
    edicion: copia.edicion,
    conservacion: copia.conservacion,
    horasJugadas: copia.horasJugadas,
    fechaAgregado: copia.fechaAgregado
  };
});

  return {
    id: usuario.id,
    usuario: usuario.usuario,
    nombre: usuario.nombre,
    correo: usuario.correo,
    rol: usuario.rol,
    totalCopias: copias.length,
    copias: copias
  };
}

// funcion que devuelve las copias que tiene un usuario de un juego concreto
// es lo que se ve debajo del juego en la ficha, route /juego/id
// Devuelve un array: puede estar vacío (no lo tiene) o tener más de una
// copia (por ejemplo, el mismo juego en físico y en digital).
function obtenerCopiasDeJuego(usuarioId, juegoId) {
  const usuario = obtenerUsuario(usuarioId);
  if (!usuario) {
    return [];
  }
  // filter se queda con las copias que cumplen la condición (como un
  // stream().filter() de Java). Number(juegoId) por lo mismo que en
  // obtenerJuegoPorId: lo que llega de la URL es texto.
  return usuario.copias.filter(function (copia) {
    return copia.juegoId === Number(juegoId);
  });
}

// funcion que devuelva los juegos del usuario por fecha
// De la más reciente a la más antigua: sirve para "Agregados recientemente"
// (en la ruta se pueden coger solo las primeras con .slice(0, 6)).
function obtenerJuegosUsuarioPorFecha(usuarioId) {
  const usuario = obtenerUsuario(usuarioId);
  if (!usuario) {
    return [];
  }
  // sort ordena el array comparando de dos en dos (como un Comparator de Java).
  // Las fechas están en formato "AAAA-MM-DD", así que se pueden comparar como
  // texto: "2026-11-28" va después que "2026-09-12".
  // b con a (y no a con b) para que el orden sea descendente.
  return usuario.copias.sort(function (a, b) {
    return b.fechaAgregado.localeCompare(a.fechaAgregado);
  });
}


// funcion para guardar una nueva versión del juego en su perfil (de los ya existentes)
// Añade una copia de un juego que ya está en games.json al usuario.
// "datos" es lo que llega del formulario (req.body): juegoId, formato, edicion,
// conservacion y horasJugadas. Devuelve la copia nueva, o undefined si el
// usuario o el juego no existen.
function agregarCopia(usuarioId, datos) {
  const contenido = leerJSON(rutaUsuarios);
  const usuario = contenido.usuarios.find(function (u) {
    return u.id === Number(usuarioId);
  });
  if (!usuario || !obtenerJuegoPorId(datos.juegoId)) {
    return undefined;
  }
  // El id de la copia tiene que ser único entre TODOS los usuarios (la ficha
  // se abre por id de copia), así que se busca el mayor y se le suma 1.
  let mayorId = 0;
  for (const u of contenido.usuarios) {
    for (const copia of u.copias) {
      if (copia.id > mayorId) {
        mayorId = copia.id;
      }
    }
  }

  // Lo que llega de un formulario siempre es texto: los números se convierten.
  const copiaNueva = {
    id: mayorId + 1,
    juegoId: Number(datos.juegoId),
    formato: datos.formato,
    edicion: datos.edicion,
    conservacion: datos.formato === 'Digital' ? 'No aplica' : datos.conservacion,
    horasJugadas: Number(datos.horasJugadas) || 0,
    // Fecha de hoy en formato "AAAA-MM-DD"
    fechaAgregado: new Date().toISOString().slice(0, 10)
  };

  usuario.copias.push(copiaNueva);
  guardarJSON(rutaUsuarios, contenido);
  return copiaNueva;
}


// Estilos de portada que existen en el CSS (.portada--neon, .portada--kitty...)
const PORTADAS = ['neon', 'kitty', 'star', 'bubble', 'dungeon', 'skate'];

// funcion para agregar un nuevo juego a la comunidad
// Añade un juego a games.json para que cualquier usuario pueda tener copias de él.
// "datos": titulo, plataforma, genero, anio, portada e imagen (enlace, opcional).
// Devuelve el juego nuevo, o undefined si faltan datos o si ya existe uno con
// el mismo título en la misma plataforma.
function agregarJuego(datos) {
  // trim() quita los espacios del principio y el final: "  " no cuenta como título
  const titulo = (datos.titulo || '').trim();
  const plataforma = (datos.plataforma || '').trim();
  const genero = (datos.genero || '').trim();
  if (!titulo || !plataforma || !genero) {
    return undefined;
  }

  const contenido = leerJSON(rutaArchivo);
  datos.titulo = titulo;
  datos.plataforma = plataforma;

  const repetido = contenido.juegos.find(function (juego) {
    return juego.titulo.toLowerCase() === datos.titulo.toLowerCase() &&
      juego.plataforma === datos.plataforma;
  });
  if (repetido) {
    return undefined;
  }

  let mayorId = 0;
  for (const juego of contenido.juegos) {
    if (juego.id > mayorId) {
      mayorId = juego.id;
    }
  }
  // También se miran los juegoId de las copias: si se elimina el juego 30 y
  // alguien conserva una copia suya, el siguiente juego nuevo no puede volver
  // a ser el 30, o esa copia pasaría a "ser" de un juego que no es el suyo.
  for (const u of leerJSON(rutaUsuarios).usuarios) {
    for (const copia of u.copias) {
      if (copia.juegoId > mayorId) {
        mayorId = copia.juegoId;
      }
    }
  }

  const juegoNuevo = {
    id: mayorId + 1,
    titulo: datos.titulo,
    plataforma: datos.plataforma,
    genero: genero,
    anio: Number(datos.anio),
    // Si el estilo no es uno de los que existen en el CSS, se usa el primero
    portada: PORTADAS.includes(datos.portada) ? datos.portada : PORTADAS[0],
    // Solo se guardan enlaces web (http:// o https://); si no, se queda vacío
    // y la portada se pinta con el estilo de CSS.
    imagen: /^https?:\/\//.test(datos.imagen || '') ? datos.imagen.trim() : ''
  };

  contenido.juegos.push(juegoNuevo);
  guardarJSON(rutaArchivo, contenido);
  return juegoNuevo;
}


// funcion para eliminar un juego del catálogo (games.json)
// PENDIENTE (roles): cuando haya sesiones, solo un usuario con rol "admin"
// debería poder hacerlo, porque el juego desaparece para TODOS los usuarios.
// Por ahora lo puede hacer cualquiera.
// Las copias de los usuarios NO se borran: se quedan en users.json con su
// juegoId, y obtenerUsuario las muestra como "Juego eliminado".
// Devuelve el juego eliminado, o undefined si no existía.
function eliminarJuego(id) {
  const contenido = leerJSON(rutaArchivo);

  // findIndex devuelve la posición en el array, o -1 si no lo encuentra
  // (como indexOf en Java, pero con una condición).
  const posicion = contenido.juegos.findIndex(function (juego) {
    return juego.id === Number(id);
  });
  if (posicion === -1) {
    return undefined;
  }

  // splice(posicion, 1) quita 1 elemento a partir de esa posición y lo
  // devuelve dentro de un array; [0] es ese elemento.
  const eliminado = contenido.juegos.splice(posicion, 1)[0];
  guardarJSON(rutaArchivo, contenido);
  return eliminado;
}


// funcion para eliminar una copia de la colección de un usuario (users.json)
// Solo busca entre las copias de ESE usuario: así nadie puede borrar copias
// de otro aunque cambie el número en la URL.
// Devuelve la copia eliminada, o undefined si no existía o no era suya.
function eliminarCopia(usuarioId, copiaId) {
  const contenido = leerJSON(rutaUsuarios);
  const usuario = contenido.usuarios.find(function (u) {
    return u.id === Number(usuarioId);
  });
  if (!usuario) {
    return undefined;
  }

  const posicion = usuario.copias.findIndex(function (copia) {
    return copia.id === Number(copiaId);
  });
  if (posicion === -1) {
    return undefined;
  }

  const eliminada = usuario.copias.splice(posicion, 1)[0];
  guardarJSON(rutaUsuarios, contenido);
  return eliminada;
}


// Escribe el objeto en el archivo JSON (lo contrario que leerJSON).
// ¿El usuario tiene rol de administrador? Se lee siempre del JSON (y no de la
// sesión) para que, si se le cambia el rol, tenga efecto en la siguiente petición.
function esAdmin(usuarioId) {
  const usuario = obtenerUsuario(usuarioId);
  return Boolean(usuario) && usuario.rol === 'admin';
}

// JSON.stringify(datos, null, 2): el 2 son los espacios de sangría, para que
// el archivo siga siendo legible.
function guardarJSON(ruta, datos) {
  fs.writeFileSync(ruta, JSON.stringify(datos, null, 2), 'utf8');
}


// Se exportan las funciones para usarlas en routes/index.js con:
//   const data = require('../data/data');
//   data.obtenerJuegos(), data.obtenerJuegoPorId(req.params.id), data.obtenerUsuario(1)...
module.exports = {
  
  obtenerJuegos: obtenerJuegos,
  obtenerJuegoPorId: obtenerJuegoPorId,
  obtenerUsuario: obtenerUsuario,
  obtenerCopiasDeJuego: obtenerCopiasDeJuego,
  obtenerJuegosUsuarioPorFecha: obtenerJuegosUsuarioPorFecha,
  agregarCopia: agregarCopia,
  agregarJuego: agregarJuego,
  PORTADAS: PORTADAS,
  eliminarJuego: eliminarJuego,
  eliminarCopia: eliminarCopia,
  validarUsuario: validarUsuario,
  esAdmin: esAdmin
};
