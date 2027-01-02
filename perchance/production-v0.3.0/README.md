# Virtual Girlfriend · Producción v0.3.0
No instalar hasta que GitHub Pages haya publicado esta versión de main.
Base única: https://tlr-gif.github.io/virtual-girlfriend-poc/app/
1. Guarda una copia de LISTS y HTML actuales de los tres generadores.
2. En https://perchance.org/virtual-girlfriend-ai-text#edit pega LISTS.txt y HTML.txt de su carpeta. Guarda. El contrato de proveedor no cambia.
3. En https://perchance.org/virtual-girlfriend-ai-image#edit pega LISTS.txt y HTML.txt de su carpeta. Guarda. El contrato de proveedor no cambia.
4. En https://perchance.org/virtual-girlfriend-main#edit pega LISTS.txt en Lists y HTML.txt en HTML. Guarda. No usar LISTS.direct-diagnostic.txt ni cambiar la base.
5. Abre https://perchance.org/virtual-girlfriend-main, recarga y verifica PC y móvil.
6. Comprueba Quick aleatorio / escena personalizada, Story Discover (Like no abre el chat), foto de perfil, reloj, chat/webcam, perfil con las cuatro barras, eliminar contacto, cita Story, guardado/recuperación y tester desde Development tools.
7. Si algo falla, conserva el mensaje exacto, estado exportado y traza solo si activaste el monitor. No borres la base IndexedDB sin exportar antes.
Rollback: conserva los generadores de prueba y las copias anteriores; si requiere volver a los motores anteriores, revertir el commit de consolidación en GitHub sin forzar main (tras confirmar) y restaurar el cargador correspondiente. No cargar un guardado nuevo en una versión antigua.

Las pruebas automatizadas simulan los proveedores y los tamaños de pantalla; falta comprobación visual en navegador real y Perchance. La generación de tres fotos con elección manual queda para el siguiente paso. No instalar archivos de ramas QA antiguas.
