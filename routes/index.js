var express = require('express');
var router = express.Router();
var data = require('../data/data');


/* Inicio */
router.get('/', function (req, res) {
  res.render('index', { title: 'Inicio', pagina: 'inicio', juegos: data.obtenerJuegos().slice(0, 6) });
});

/* Login */
router.get('/login', function (req, res) {
  res.render('login', { title: 'Iniciar sesión', pagina: 'login' });
});

// Simulación de login
router.post('/login', function (req, res) {
  res.render('login', { title: 'Iniciar sesión', pagina: 'login', enviado: true });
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

