# VG Developer QA 0.2.4 — Instalación controlada

No copiar a main ni cambiar Perchance todavía. Este ZIP es una revisión de integración; el ZIP 0.2.3 queda intacto.

1. Partir de una rama que contenga los motores compartidos del commit `1c5f9f639d2339a9f985c00d2c7283eef2d1cec5` (feature/appearance-context-engine).
2. Incorporar los archivos de `app/` de este ZIP en sus mismas rutas. `tools/` contiene las dependencias de ejecución exactas de ese commit para reproducibilidad; **no sustituir un motor más reciente sin reconciliarlo**. CSS e iconos son las copias sin cambios de la base validada.
3. Ejecutar Node 24: `node --experimental-vm-modules --test app/tests/reconciled-ui.test.cjs app/tests/character-appearance-integration.test.cjs`.
4. Tras revisión y merge autorizado a la rama servida por Pages, comprobar las URLs de los nuevos archivos. No cambiar la URL base `https://tlr-gif.github.io/virtual-girlfriend-poc/app/`.
5. Solo tras confirmar que todos los archivos son accesibles, copiar el contenido de `perchance-production/virtual-girlfriend-main/HTML.txt` en la pestaña HTML del generador principal. Mantener LISTS y proveedores actuales de texto e imagen. El HTML nuevo es incompatible con un despliegue parcial.
6. Comprobar Quick random/predefinido/personalizado, Story Discover (Like no abre chat), fechas/horas, contactos, Test mode, Development tools y exportación/lectura de ropa en Wardrobe Lab. Confirmar PC y móvil reales.
7. Si algo falla, restaurar el HTML de Perchance 0.2.3; los archivos anteriores de UI/core/chat/QA no se sustituyen. No tocar Fuel Tracker.

Lea app/docs/QA-CHARACTER-APPEARANCE-0.2.4.md para alcance, diferencias y limitaciones.
