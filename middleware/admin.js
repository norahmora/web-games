var createError = require('http-errors');
var data = require('../data/data');

// Se usa DESPUÉS de auth (router.post(ruta, auth, admin, ...)): auth ya ha
// comprobado que hay sesión; aquí solo se mira el rol.
function admin(req, res, next) {
  if (data.esAdmin(req.session.usuarioId)) {
    return next();
  }
  // 403 = "sé quién eres, pero no tienes permiso" (401 sería "no has iniciado sesión").
  // next(error) lo manda al manejador de errores de app.js, como el 404.
  next(createError(403, 'No tienes permiso para eliminar juegos del catálogo'));
}

module.exports = admin;
