# Virtual Girlfriend APP · prueba de concepto 0.1.0

Objetivo: validar únicamente la integración técnica de Perchance con GitHub Pages, los plugins oficiales de IA y el almacenamiento local. No contiene el juego, sus datos ni claves. No modifica Fuel Tracker.

## 1. GitHub

1. Crear (o utilizar si ya lo creaste) un repositorio **independiente** llamado `virtual-girlfriend-app`. Nunca utilizar el repositorio de Fuel Tracker.
2. En esta prueba, usar un repositorio público si tu plan de GitHub Pages lo requiere. No incluir datos/partidas personales.
3. Subir al nuevo repositorio la estructura de archivos descomprimida, de modo que `index.html`, `poc/`, `perchance/` y este README estén en la raíz de la rama `main`. No subir la carpeta contenedora como un nivel adicional. Si ya hay README, puedes conservarlo y añadir estas instrucciones aparte.
4. En Settings > Pages, elegir Deploy from a branch, rama main, /(root), Save. Esperar al despliegue. Abrir:
   - `https://TU-USUARIO.github.io/virtual-girlfriend-app/`
   - `https://TU-USUARIO.github.io/virtual-girlfriend-app/poc/poc.json`
5. Deben aparecer el index de diagnóstico y el JSON respectivamente. Si obtienes 404, revisar rama, carpeta y despliegue.

No habilitar GitHub Pages en el repositorio Fuel Tracker ni cambiar sus ajustes, Firebase o dominios. La POC no instala service workers y usa una base y clave propias.

## 2. Perchance

Utilizar los generadores nuevos (no sustituir el juego anterior):

| URL propuesta | LISTS | HTML |
| --- | --- | --- |
| https://perchance.org/vg-ai-text | perchance/vg-ai-text/LISTS.txt | perchance/vg-ai-text/HTML.txt |
| https://perchance.org/vg-ai-image | perchance/vg-ai-image/LISTS.txt | perchance/vg-ai-image/HTML.txt |
| https://perchance.org/vg-app-main | perchance/vg-app-main/LISTS.txt | perchance/vg-app-main/HTML.txt |

Crear y guardar primero los dos auxiliares. Si alguno de esos nombres no está disponible, utiliza otro nombre exclusivo y sustituye los nombres correspondientes de los imports del LISTS de vg-app-main. Copiar todo el texto de cada archivo en su panel correspondiente (sin comillas ni cercas de código). Guardar cada generador. Los dos testers existentes no son necesarios para esta prueba.

En vg-app-main, introducir la URL exacta de GitHub Pages terminada en `/virtual-girlfriend-app/poc/` y pulsar Cargar GitHub. No utilizar un enlace github.com de vista de código ni el de Fuel Tracker. El validador de la POC exige esa ruta para evitar cargar accidentalmente otro proyecto.

## 3. Ejecutar en PC y móvil

1. Abrir la URL publicada de vg-app-main en un navegador normal, no solo el editor. Cargar GitHub. JS verifica una firma ejecutada; CSS una propiedad aplicada; JSON comprueba los datos recibidos. Los tres deben mostrar CORRECTO.
2. Probar 100 tiradas de dado D6 (opcional, demuestra lógica JavaScript sin IA).
3. Generar texto: se espera VG-TEXT-OK.
4. Generar imagen: esperar a ver una fotografía de una taza roja; pulsar el botón de confirmación visual solo si realmente aparece. Si no, pulsar el botón de error. Una etiqueta iframe por sí sola no acredita generación de imagen.
5. Guardar y comprobar registro IndexedDB. Anotar el código que aparece, copiar el informe y recargar la misma página. Si se pierde la URL de GitHub, volver a escribirla.
6. Cargar GitHub otra vez. Pulsar Leer registro anterior **antes de guardar uno nuevo**. Comprobar que el código coincide con el anterior. Un código de la misma carga no valida persistencia. El informe de después de recargar será independiente del anterior.
7. Copiar los informes antes y después de recargar. Repetir en móvil y PC. Los registros son locales por navegador/origen; no se espera sincronización entre dispositivos.

## 4. Si falla la importación de IA

- Si el editor principal da un error de importación, comprobar que los generadores auxiliares existen, están guardados y se llaman como en LISTS. Prueba también sus páginas individuales. Esas páginas llaman a los plugins oficiales directamente (no prueban el import entre generadores).
- Para aislar el fallo, sustituir SOLAMENTE el LISTS del principal por `perchance/vg-app-main/LISTS.direct-diagnostic.txt`. Conservar HTML, guardar, recargar y repetir texto e imagen. El informe indicará `direct-diagnostic`; no cuenta como éxito del wrapper.
- Si el directo funciona y el wrapper falla, la estrategia alternativa es usar plugins directamente en el principal, dejando la lógica y los adaptadores en GitHub. Restaurar el LISTS normal al probar nuevamente wrappers.
- Si tampoco funciona el directo, copiar el texto exacto del error, los informes y una captura de la consola si es posible. Revisar bloqueos del navegador, anuncios/captcha o disponibilidad del servicio; no forzar peticiones repetidas.
- Si JS/CSS/JSON fallan, probar las tres URLs desde el mismo dispositivo; si abren pero la aplicación falla, revisar la consola y posible política de origen cruzado. La prueba no usa proxies ni elude restricciones.
- IndexedDB puede depender del origen o partición de almacenamiento en Perchance; una prueba desde otra URL/iframe o en modo privado podría no compartir datos. El informe registra el origen.

Cada prueba de IA usa contenido neutro y no se inicia hasta pulsar su botón. No se guardan chats ni imágenes reales. Solo se crea la clave `vgapp_poc_010_pages` y la base de prueba `vgapp_poc_010_db`; no se borra almacenamiento ajeno.

## 5. Criterio de aceptación

En PC y móvil: JS, CSS y JSON correctos; texto correcto; imagen visible; lectura/escritura correcta y mismo código recuperado tras recargar. Modo wrapper para demostrar la arquitectura de tres generadores. El modo directo solo indica una alternativa viable si el wrapper falla. El dado es una prueba suplementaria, no de distribución estadística.

Pruebas de sintaxis locales no sustituyen las pruebas reales en tus URLs; es necesario instalar y ejecutar la POC.

Documentación:
- https://docs.github.com/es/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://perchance.org/ai-text-plugin
- https://perchance.org/text-to-image-plugin
