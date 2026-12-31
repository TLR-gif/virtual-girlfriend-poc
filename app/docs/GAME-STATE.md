# Virtual Girlfriend APP 2.0 — Game State v0.1.0

## Instalación

Copiar las tres carpetas del ZIP en la raíz del repositorio operativo
`TLR-gif/virtual-girlfriend-poc`, conservando las rutas `app/core`, `app/docs` y `app/tests`.
No reemplazar `app/README.md`, `poc/`, `perchance/`, ni los archivos de la raíz.
No instalar nada aún en Perchance.

URL prevista del módulo:
https://tlr-gif.github.io/virtual-girlfriend-poc/app/core/game-state.js

Tras el despliegue, esta URL debe devolver el código fuente del módulo (no una página de error).
No es una página jugable.

## Responsabilidades

- Game State: datos JSON versionados, identidad de participantes, estado de escena,
  reloj, transcripción, referencias a relaciones, estado serializado del chat y
  registro de solicitudes de imagen.
- Chat Engine v1.0: personalidad, interpretación, reglas de relación, tiradas,
  y generación de respuestas. Su sesión serializada es la única fuente de
  valores dinámicos de relación. No se repiten ni recalculan aquí.
- Image Engine: interpreta visualmente la escena y genera imágenes.
- Wardrobe Engine: valida las categorías, compatibilidades y cambios de ropa.
  Game State ya permite registrar el vestuario validado, pero no interpreta texto
  ni valida todavía las reglas de prendas del juego.
- IndexedDB: el futuro adaptador guarda el JSON del estado y los binarios de
  imagen por separado. La serialización ya está implementada, no la base de datos.
- UI: representa el estado, recibe acciones y coordina los adaptadores.

## Carga desde el navegador / Perchance

Módulo clásico, sin importación ES y sin dependencias.

```html
<script src="https://tlr-gif.github.io/virtual-girlfriend-poc/app/core/game-state.js"></script>
```

Disponibiliza `VGGameState`. Desde Node: `require("./app/core/game-state.js")`.
Utilizar el código solo en el generador de integración cuando se prepare el adaptador.

## Contrato de datos v1

| Bloque | Descripción |
|---|---|
| schema | vg-game-1; otros formatos se rechazan hasta disponer de una migración. |
| revision | Contador global que aumenta con cada operación aceptada. |
| player | Perfil del jugador, id estable y nombre. |
| characters | Catálogo de personajes del juego; indexado por id. |
| relationships | Referencias jugador-personaje, no valores duplicados de afinidad. |
| game | Id, modo quick/story y turno pendiente. |
| clock | Fecha inicial virtual (YYYY-MM-DDTHH:mm) y minutos transcurridos. |
| scene | Id, revisión visual, participantes, situación, canal y localización. |
| wardrobe | Estado de ropa por actor. Formato de prendas pendiente del motor especializado. |
| visualState | Estado visual por actor. Formato detallado pendiente del motor especializado. |
| conversations | Una sesión serializada del Chat Engine y una transcripción completa por personaje/jugador. |
| memories | Reservado; no implementa memoria a largo plazo. |
| images | Solicitudes, instantánea original, parámetros y referencia de archivo. |
| calendar | Reservado; no implementa citas ni desplazamientos. |

La primera versión solo permite un jugador y un personaje en una escena activa.
El uso de IDs y participantes como lista facilita ampliar posteriormente esta estructura,
pero no significa que exista ya soporte de chats grupales. Quick y Story son etiquetas:
las reglas específicas de cada modo se implementarán después.

La validación de perfiles es mínima (id y nombre; si existe edad numérica, >=18).
Los catálogos, selección y validación completa de personajes adultos son responsabilidad
del futuro módulo de creación de personajes. No se incluye ningún catálogo del juego.
El reloj utiliza aritmética de calendario sin zona horaria real ni avance automático;
weekday es 0=domingo, …, 6=sábado. La fecha inicial será elegida por la aplicación.

## Ejemplo de creación

```js
const game = VGGameState.createGame({
  player: {id:"player-1", name:"Alex", age:35},
  mode:"quick",
  startAt:"2026-01-03T19:00"
});
game.addCharacter({id:"character-1", name:"Jamie", age:30});
game.startScene({
  characterId:"character-1",
  channel:"in_person",
  situation:"Two acquaintances meet at a cafe.",
  location:"Cafe"
});
const unsubscribe = game.subscribe((snapshot, operation) => {
  // La UI puede volver a renderizar desde esta copia.
});
```

Los datos reales completos del personaje vendrán del Character Studio.
Los cambios de canal admiten chat, in_person y webcam (compatibles con el Chat Engine).

## Conectar el Chat Engine existente (ejemplo para el siguiente paso de integración)

La sesión debe construirse mediante `chatEngine.createSession` con un perfil válido
para ese motor: nombre, relationship_id, acquaintance_duration_id, personalidad, etc.
No inventar IDs ni modificar reglas para integrar. El ejemplo asume que ya existen
`chatEngine` y `validChatProfile` y no crea ni ejecuta un proveedor de IA.

```js
const scene = game.getSnapshot().scene;
const session = chatEngine.createSession({
  profile:validChatProfile,
  channel:scene.channel,
  situation:scene.situation,
  mode:"combined"
});
game.registerConversation("character-1", chatEngine.serializeSession(session));

// Al pulsar Enviar (el coordinador deberá serializar las escrituras en IndexedDB):
const pending = game.beginTurn({characterId:"character-1",playerMessage:"Hello!"});
const currentSession = chatEngine.restoreSession(
  game.getConversation("character-1").engineSession
);
const request = chatEngine.send(currentSession,pending.playerMessage,{
  channel:scene.channel,situation:scene.situation
});
// Capturar el resultado/rechazo antes de persistir, para que ambos se puedan
// manejar por separado del error de almacenamiento o de validación.
const outcome = request.then(
  turn => ({ok:true,turn}),
  error => ({ok:false,error})
);
// El motor v1.0 prepara la tirada y session.pending antes de su primer await.
if (currentSession.pending) {
  game.checkpointTurn(pending.id,chatEngine.serializeSession(currentSession));
  // Persistir game.serialize() en IndexedDB (adaptador posterior).
}
const result = await outcome;
if (result.ok) {
  game.commitChatTurn(pending.id,{
    turn:result.turn,
    serializedSession:chatEngine.serializeSession(currentSession)
  });
  // Persistir el nuevo game.serialize().
} else {
  game.saveFailedTurn(pending.id,chatEngine.serializeSession(currentSession));
  // Persistir estado pendiente y ofrecer Retry / Discard.
}
```

El coordinador productivo separará el manejo de errores de proveedor del de
validación/commit y almacenamiento; este fragmento ilustra el contrato,
no es todavía el coordinador listo para instalar.

Cuando un motor termina correctamente, `commitChatTurn` comprueba respuesta,
historial, sesión y contador. Avanza el reloj global por la diferencia de
`elapsed_minutes` (2 por turno en el motor actual), nunca por un segundo cálculo
independiente. El motor controla la evolución relacional; el estado no altera
las tiradas ni indicadores. `getRelationship(characterId)` devuelve una copia.

Ante fallo: guardar la sesión pendiente con `saveFailedTurn`. Tras restaurar el
estado, recuperar la sesión mediante el motor y utilizar retry si contiene pending;
si no llegó a comenzar, volver a enviar el mensaje conservado. Para descartar,
llamar primero a `chatEngine.discardPending` cuando corresponda y a
`game.discardPendingTurn` con la sesión resultante. No crear una sesión nueva por turno.
Un estado restaurado puede contener un turno awaiting sin solicitud viva: el
coordinador deberá ofrecer recuperación, no lanzar otro mensaje automáticamente.

El historial de contexto del motor puede ser corto; `transcript` conserva todos
los intercambios completados de la partida. No registra intentos fallidos como
mensajes completados. Un turno pendiente bloquea cambios de escena, de reloj,
vestuario y otro envío, pero no la finalización de imágenes previas.

## Vestuario, visuales e imágenes

```js
game.setWardrobe("character-1",{top:{item:"blue sweater",worn:true}},game.getSceneToken());
game.setVisualState("character-1",{pose:"seated"},game.getSceneToken());
const task = game.beginSceneImage({parameters:{seed:43001,guidance:9}});
// Generar con los datos del snapshot; seleccionar solo los campos físicos y de escena
// necesarios. No enviar el perfil entero a un proveedor de imágenes.
// Guardar el binario en IndexedDB y entregar su clave:
const result = game.finishSceneImage(task.id,{assetRef:"image-asset-001"});
if(result.isCurrent) {
  // Mostrar como imagen de la escena actual.
}
```

Una solicitud conserva fecha, revisión de escena y copia de los datos utilizados.
Si se completa después de cambiar la escena, ropa, pose, hora o turno, se conserva
como fotografía histórica y no sustituye la imagen actual. `getCurrentImages()`
solo devuelve imágenes listas de la revisión actual. No almacenar binarios ni
data URLs de gran tamaño dentro del JSON del Game State.

El coordinador deberá completar los cambios de escena y vestuario antes de
solicitar una nueva imagen. El motor de chat v1.0 no devuelve eventos de vestuario
estructurados; su extracción y validación se incorporarán posteriormente.

## Guardado y pruebas

```js
const serialized = game.serialize();
const restored = VGGameState.restoreGame(serialized);
restored.getClock();
```

Prueba local, desde la raíz del repositorio (Node.js 18+):

```bash
node --test app/tests/game-state.test.cjs
```

Las pruebas usan sesiones simuladas con el contrato vg-chat-1 contrastado con
el código vigente del Chat Engine. Validan estado, casos de error, reloj, turnos,
persistencia JSON, vestuario registrado, imágenes tardías y exportación global.
No prueban llamadas reales a Perchance, IndexedDB, interfaz in situ,
ni las reglas completas de los motores especializados.

## Estado de entrega

Paso 3: núcleo implementado y probado localmente. Pendiente de publicación en GitHub,
conexión a Perchance, validación de los adaptadores reales y pruebas de regresión.
No se modifican archivos del repositorio existente ni los generadores de test.
