# Virtual Girlfriend — integración QA, personajes y vestuario 0.2.4
Fecha: 2027-01-02. Revisión respecto al ZIP Developer QA 0.2.3.
Base de motores compartidos: `1c5f9f639d2339a9f985c00d2c7283eef2d1cec5`, rama feature/appearance-context-engine de TLR-gif/virtual-girlfriend-poc. Character Engine 1.2.0, Appearance Engine 1.0, Wardrobe Core 0.5.0; Wardrobe Lab v0.6.0. No se modifican esos motores ni los laboratorios aprobados.

## Incompatibilidades y correcciones
| Incompatibilidad 0.2.3 | Corrección 0.2.4 |
|---|---|
| Perfiles provisionales, tiradas uniformes, 4 escenas | Generador canónico, sus dados/modificadores, preferencias e informe; catálogo de 291 escenas compatibles. |
| La elección de situación alteraba la relación | El personaje conserva relación y tiempo de conocimiento; lógica ponderada compartida, roles y log conservados en escena. |
| Formato de rasgos, preferencias, apariencia y relación distinto del generador | Perfil canónico: personality (incluido Discipline), preferences con id/label/secretiveness, relationship y known_for completos, claves físicas camelCase, estilo general y profesión. |
| Prendas de QA por slot como texto | Mismo schema vg-wardrobe-1 que Wardrobe Lab; historial, estados, posición, visibilidad y reglas de capas. |
| Apariencia independiente del vestuario | Apariencia de interacción centrada en Game State; identidad estable, contexto, ropa actual, inventario; sin segunda copia de prendas activas. |
| Conversación no recibía el estado real de ropa | Contexto actual incorporado al prompt; cambios voluntarios ordinarios mediante un campo opcional tipado y validado, commit atómico junto al turno. No se interpreta el texto narrativo como una orden de mutación. |
| Carencias de catálogo podían causar ropa inventada | Fallback del motor de apariencia, conservación de prendas si no hay interpretación, registro de taxonomía y exportación específica en Development tools. |
| Agenda ausente | Perfil lleva agenda base generada por motor canónico. Automatización desactivada hasta definir Engagement. |
| Riesgo de regresiones de interfaz/QA | Se conserva plantilla v0.2.3, CSS e iconos; hora, Discover, modo tester natural aislado, captura opt-in, evaluaciones posteriores, monitor en tiempo real. |

## Decisiones confirmadas
- Quick: tres opciones (predefinida, ponderada aleatoria, personalizada). La personalizada usa el clasificador de situación actual de Story, con timeout 2.5 s y fallback. Las probabilidades de relación son las del generador: Quick cinco grupos equiprobables; Story 90/9/1.
- Engagement: no se inventa el cuarto medidor. No se activa disponibilidad automática, cambios de agenda por afinidad ni decisiones autónomas. Las citas de QA son fixtures independientes, no una agenda de producción.
- El modo Test usa lenguaje natural, sin comandos especiales ni tiradas de personalidad/afinidad. No modifica la partida normal. Los cambios de ropa son operaciones del mismo Wardrobe Core.
- La agenda, apariencia y selección se generan por JavaScript; IA solo interpreta contextos no predefinidos y genera conversación/plan de QA cuando corresponde.

## Restricciones de esta versión
- La creación de imágenes todavía no está conectada al nuevo estado de apariencia; los proveedores de Perchance no se han probado en vivo en esta revisión. La interfaz mantiene sus placeholders existentes. La API bridge.appearanceFor(snapshot, actor) entrega identidad, contexto y ropa para la siguiente integración de imagen.
- Story inicializa interacciones remotas con fallback cuando no se conoce el entorno. El clasificador está conectado al inicio personalizado de Quick y preparado para nuevas escenas Story; no se ejecuta en cada mensaje. El juego todavía no dispone de un flujo productivo completo para citas/cambios de localización; el tester sí permite simularlos.
- No se cambia el reloj de dos minutos por turno ni se implementa persistencia/IndexedDB, importación general de partidas antiguas, migración de antiguos slots de ropa, avatares o memoria a largo plazo. Estado en memoria. Export Game State se puede abrir en Wardrobe Lab y contiene vg-wardrobe-1. No se permite cargar un esquema de ropa antiguo de manera silenciosa.
- La UI de desarrollo es cliente: no equivale a autenticación de rol. No hay revisión IA automática. Las trazas o exportaciones completas pueden contener diálogo y perfil; catalog gaps solo contiene categorías/tokens y contadores. El proveedor puede omitir el campo opcional de prendas; no se infieren cambios desde texto libre. Si devuelve datos inválidos se conserva la ropa y se registra la carencia; una respuesta narrativa del proveedor aún puede contradecir el estado.
- Los perfiles manuales editados se validan frente al catálogo y regeneran su agenda base. La ropa inicial del jugador es una representación casual provisional, no su vestuario persistente.
- Pantallas verificadas mediante DOM simulado (1396 px / 384 px), no en navegadores físicos ni con IA real. No publicar directamente en producción.

## Comprobaciones
- 20 pruebas automatizadas del ZIP anterior conservadas.
- 14 pruebas nuevas de integración: 48 semillas, variedad de situaciones, selección explícita, compatibilidad del esquema, continuidad, commit conjunto, rechazo de cambios inválidos, QA aislado, contextos desconocidos, reintento con mismos dados, pantallas y controles, reglas opt-in, Quick personalizado.
- Suite original de Character Engine: 0 errores. Suite original de Appearance Engine: 0 errores, continuidad, fallback, gap log, importación Wardrobe Lab y timeout verificados.
- Para reproducir con Node 24:
  `node --experimental-vm-modules --test app/tests/reconciled-ui.test.cjs app/tests/character-appearance-integration.test.cjs`
