# Sistemas de Computación · FCEFyN · UNC

Sitio estático de la materia (HTML puro, sin compilar nada). Se publica con GitHub Pages.

## Estructura
- `index.html`: portada con la lista de clases.
- `clases/01-introduccion/index.html`: la clase 1 como artículo para leer con scroll.
- `clases/01-introduccion/diapositivas.html`: la misma clase como diapositivas (flechas, índice, pantalla completa, PDF).
- `clases/01-introduccion/img/`: imágenes de la clase.
- `clases/_plantilla/index.html`: esqueleto para una clase nueva, con ejemplos de cada componente.
- `assets/clase.css` y `assets/clase.js`: estilo y comportamiento compartidos por todas las clases (artículo).
- `assets/site.css`: estilo de la portada. `assets/viewer.*`: visor de diapositivas.

## Agregar una clase
1. Copiar `clases/_plantilla/` como `clases/02-nombre/` y completar el contenido.
2. Poner las imágenes en `clases/02-nombre/img/`.
3. En `index.html` (portada), cambiar la tarjeta "Próximamente" de la clase 02 por una tarjeta enlazada, copiando la de la clase 01.
4. Completar las 10 preguntas en `autoevaluacion.html` (bloque `quiz-data`) y sumar el enlace "Autoevaluación" en la tarjeta de la portada.
5. En la clase anterior, actualizar el enlace "Clase siguiente" al pie.
6. (Opcional) Si la clase también tiene diapositivas, agregar `diapositivas.html` como en la clase 01.

## Publicar en GitHub Pages
Settings → Pages → Source: "Deploy from a branch" → rama `main`, carpeta `/ (root)`.
