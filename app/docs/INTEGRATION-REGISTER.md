# Virtual Girlfriend APP — Registro de integración y regresiones
**Fecha:** 02/01/2027 (Europe/Madrid). **Repositorio exclusivo:** TLR-gif/virtual-girlfriend-poc.
**Estado de auditoría:** v0.3.0 consolidado y publicado en main de GitHub. Perchance no editado; HTML de GitHub Pages comprobado en navegador, validación real de Perchance pendiente.
**Base auditada:** main `bddb5d0c0b9349218b6d90ed449c29463222bcbe`. Revalidar HEAD antes de publicar: otros chats trabajan en paralelo.
**Documento relacionado:** checklist maestro de cierre 02/01/2027 (B001–B007, C001–C004, T01–T25). No se sustituyen sus IDs.
**Instrucción de trabajo:** todo lo desarrollado se considera validado funcionalmente por el usuario, no equivale a integrado o probado en conjunto. Si aparece una decisión incompatible, duplicidad o regresión, parar, registrar evidencia y consultar al usuario antes de resolverla. No tocar Fuel Tracker ni los testers aprobados; no editar Perchance directamente.

## 1. Decisiones y discrepancias
| ID | Hallazgo verificable | Decisión / estado |
|---|---|---|
| D01 | QA v0.2.4 carga game-state.appearance.v0.1.1.js y chat-engine.catalog.v1.0.1.js; omite memoria, Engagement y módulos modernos y mantiene montaje sin controlador de escenas. | **Aprobado:** base main actual; trasladar mejoras útiles de generación, apariencia y diseño sin reemplazar los motores actuales. |
| D02 | Existe app/app/chat/chat-engine.js (blob idéntico al de app/chat/chat-engine.js en main); además hay coordinadores distintos y dos sistemas de trazas. | **Aprobado:** una fuente canónica de Chat Engine y trazas; tester y revisión retrospectiva separados como consumidores. Mantener compatibilidad histórica si hay referencias, nunca cargar ambos motores. |
| D03 | Wardrobe Engine antiguo en feature/wardrobe-paper-doll y Core moderno usado por Appearance. QA guarda metadatos de apariencia en visualState, Scene Integration en sceneRuntime.appearance. | **Aprobado:** Wardrobe Core reciente como autoridad única de las prendas; reutilizar Paper Doll validado. Sin segunda copia editable de vestuario/estado; reconciliar metadatos en el contrato canónico. |
| D04 | Contact removal cancela citas pendientes; Movement posee el estado físico. | **Aprobado:** al cancelar una cita en desplazamiento por eliminar contacto, devolver el personaje a su casa. No teletransportar ni perder el historial. |
| D05 | QA permite Quick con 291 escenas predefinidas, aleatorias o personalizadas. selectQuickSituation devuelve contexto de apariencia (category/channel), no contexto espacial. Scene Integration requiere placeId mapeado para cualquier escena presencial; faltan lugares de escenas del catálogo. | **Aprobado:** Quick es independiente del mapa; Story utiliza mapa para citas y desplazamientos. Implementación local en pruebas. |
| D06 | startJourneys en engine.mjs solo permite origen estacionario; actorPosition durante viaje devuelve location=null y progress, y el validador exige una ruta completa reproducible entre dos ubicaciones. No se puede iniciar un retorno directo con la API existente. | **Aprobado:** no se cambia destino a mitad de trayecto; cancelar la cita es la única excepción, teletransporte a casa sin revertir el reloj. Implementación local en pruebas. |

| D07 | Save & Load (app/storage/save-load.js, lista fields, comentario Excludes relationship) guarda perfiles independientes sin relationship ni known_for; Character Engine/UI QA valida ambos para cargar y seleccionar una situación Quick compatible. | **Aprobado y probado:** guardar relación inicial y Known for como configuración reutilizable, sin afinidad, memoria ni relación evolucionada. |

| D08 | El motor Schedule / Appointment estaba validado, pero la interfaz de producción no registraba acuerdos del chat. | **Aprobado:** conectar antes de Perchance. Un único resultado estructurado de la respuesta existente; evidencia exacta, control de lugar/hora/agenda, efectos y memoria canónicos; sin IA adicional ni decisiones offline. |
| D09 | La interfaz aprobada mostraba retratos, pero QA tenía la generación de perfiles pendiente. | **Aprobado:** avatar automático para Discover y Quick 100% aleatorio; no elegir por el usuario en Character Studio. Tres fotografías y selección manual aplazadas. |

## 2. Inventario de ramas auditadas
Las cifras ahead/behind son respecto al SHA base, no indican divergencia funcional por sí solas.
| Rama | ahead/behind | Plan aprobado o situación |
|---|---:|---|
| feature/time-movement-engine | 9/0 | Incorporar segundos, rutas, movimiento y tests; resolver D04/D06. |
| feature/profile-affinity-meters | 10/0 | Perfil con barras y Remove contact (PR #7); incorporar junto a persistencia y movimiento. |
| feature/save-load-v0.2 | 2/0 | Save & Load, IndexedDB, perfiles y Lab; integrar con state y UI canónicos. |
| feature/live-logic-monitor | 1/0 | Monitor opt-in y Lab; conservar captura común y revisión retrospectiva. |
| feature/qa-character-appearance-integration | 14/17 | Trasladar adaptador de catálogo, UI, tester y review selectivamente; no sustituir game-state ni Chat Engine actual. |
| feature/world-map-catalogs | 1/13 | Extraer catálogos de nombres, tipos, mobiliario y arquitectura; verificar paridad del mapa. |
| feature/wardrobe-paper-doll | 8/48 | No fusionar motor antiguo; conservar renderer compatible con Core actual. Lab moderno ya existe. |
| feature/memory-engine | 1/13 | Reemplazado por Memory & Knowledge integrado; verificar único cambio documental antes de descartar. |
| feature/scene-transition-engine | 1/13 | Motor moderno integrado en main; comprobar si existe cambio contractual exclusivo antes de descartar. |
| feature/memory-knowledge-v02-integrated | 0/1 | Ya integrado en main; preservar. |
| Relationship, Engagement, Character Engine, Schedule, Appearance, World Map y Scene Integration | presentes en main | Mantener versiones actuales, no regresar a los ZIP anteriores. |
| Game Orchestrator | no aparece una rama dedicada en la auditoría | Aprovechar Game State, coordinación y Scene Integration; comprobar alcance desarrollado sin fingir implementación adicional. |

## 3. Contratos y zonas de integración
| Autoridad | Contrato / archivos | Vigilancia |
|---|---|---|
| Game State | app/core/game-state.js; snapshot vg-game-1 | Una sola transacción, revisión, scene token y reloj; reintentos conservan checkpoint. Migrar elapsedMinutes anteriores a segundos. |
| Chat + Affinity + Relationship + Memory | app/chat/chat-engine.js; app/chat/chat-coordinator.js | Un único motor; contextos de memoria, disponibilidad y disciplina; rapport, sexual attraction, romantic interest, engagement; no evolución doble por turno. |
| Character Generation | tools/character-engine/generator.mjs, catalogs.json | Quick/Story probabilidades y duración/relación; adaptar perfil con IDs canónicos al Chat Engine; no catálogo divergente incrustado. |
| Schedule / Appointments | tools/character-engine/schedule.mjs, appointments.mjs | Calendario único, confirmaciones, protección, cancelación, historia, ausencia; sin decisiones offline nuevas. |
| Scene + Map + Movement | app/scene/integration.mjs; tools/scene-transition; tools/world-map-engine; app/movement/engine.mjs | Reloj en segundos, posición persistente, mapa y viajes; D05/D06. |
| Appearance + Wardrobe + Paper Doll | tools/appearance-engine/appearance.mjs y wardrobe-core.mjs; adapter QA | El estado de prendas es único; Chat y visualización lo leen. Carencias de catálogo para diagnóstico; no inventar prendas. |
| Save & Load | app/storage/save-load.js; app/ui/ui-state.js | Una DB vgapp_save_load_v2; estado principal y UI sidecar coherentes; marcador de contacto borrado no puede reaparecer por importar/cargar. |
| Monitor y revisión | app/dev/live-logic-monitor.js; app/qa/conversation-review.js | Deshabilitado por defecto; registro acotado y sin costes adicionales salvo análisis solicitado. |
| UI validada | app/ui/look-and-feel.css; base v0.2.1 + cambios QA v0.2.4 | No rediseñar; integrar hooks, preservar desktop/móvil. |
| Perchance | virtual-girlfriend-main, virtual-girlfriend-ai-text, virtual-girlfriend-ai-image | Cargador y contratos de proveedores únicos, base URL https://tlr-gif.github.io/virtual-girlfriend-poc/app/; entrega manual, no tocar testers. |

## 4. Pruebas de regresión obligatorias
Estados P=pendiente de ejecución en la versión consolidada, OK=resultado comprobado con evidencia, F=fallo; anotar SHA, comando/dispositivo y resultado.
| ID | Verificación | Estado |
|---|---|---|
| R01 | Arranque, JS/CSS/JSON y providers, loaders cargan exclusivamente archivos publicados; sin 404. | P |
| R02 | Reloj de inicio 31/12/26 23:55, 1 palabra visible = 1 s; no avance doble en retry/recarga; migración. | P |
| R03 | Quick predefinido, aleatorio, personalizado; Story 90/9/1; variedad y compatibilidad B001. | P |
| R04 | Abrir perfil desde avatar muestra foto, bio, intereses y Loves, cuatro barras reales, horizontal PC al 100%, compacto móvil. | P |
| R05 | Like Discover no abre chat, contactos ordenados, horarios y avatares, no solapamiento cámara/Discover; paleta y diálogos aprobados. | P |
| R06 | Eliminar contacto no afecta otros chats; cancela citas pendientes, conserva recuerdos/historial/afinidad, no reaparece en recarga; no elimina una cita ya en curso; retorno casa según D04/D06. | P |
| R07 | Edad/perfil, personalidad, afinidad, relación y memoria aislada por personaje; citas y cambios se registran una sola vez. | P |
| R08 | Confirmación/cancelación de citas, ausencia, colisiones y transiciones, mapa y localización únicos; sin desplazamientos simultáneos. | P |
| R09 | Vista y cambios de prendas via Wardrobe Core, Paper Doll y estado visual coherentes, gaps no interrumpen chat. | P |
| R10 | Persistencia real IndexedDB PC/móvil, save manual/auto, restore, export/import, recuperación y cuota; migración sin datos perdidos. | P |
| R11 | Test mode en lenguaje natural aislado de partida normal; review y monitor solo activados explícitamente; Test all/retest, no trazas/llamadas extra por defecto. | P |
| R12 | Chat/webcam mismo historial remoto, encuentro presencial separado visualmente; transiciones preservan estado y disponibilidad. | P |
| R13 | Fotos: proveedor real, identidad/semilla, vestuario/escena, regenerar/corregir/borrar; B002 de tres imágenes sigue backlog si no desarrollada. | P |
| R14 | No cambios en Fuel Tracker, no modificaciones Perchance automatizadas ni de testers, HEAD actualizado sin sobreescribir otros chats. | P |
| R15 | Suites unitarias y de integración de Game State, Chat Coordinator, UI, Memory, Relationship, Character, Schedule, World, Scene, Movement, Save & Load, Monitor y Appearance. Ejecutar contra **mismo SHA**. | P |

Evidencia histórica (no equivale a prueba consolidada): POC validada PC/móvil; Contact removal PR #7 34/34 pruebas. Otras pruebas de rama documentadas por sus autores; no sumar como si fueran suites independientes. No se han ejecutado todavía R01–R15 sobre una compilación consolidada.

## 5. Cambios futuros y decisiones de no alcance
- B002 selector de tres imágenes, revisión catálogo initial situations, encuentros aleatorios, consecuencias de despedida, y otros rojos ya declarados no bloqueantes; conservar en checklist.
- Multi-character y autonomía offline aplazados; Inventory independiente y voz sintética descartados.
- No declarar producción totalmente jugable hasta probar el cargador y providers en Perchance real (PC/móvil). Preparar LISTS/HTML exactos correspondientes a GitHub publicado, instrucciones ordenadas, versión y rollback.

## 6. Registro cronológico
- 02/01/2027: inspección main y ramas. Detectadas D01–D04, consultadas y aprobadas por usuario (D04: devolver a casa).
- 02/01/2027: recuperados archivos actuales de main y ramas relevantes para comparación; D05 y D06 detectadas. Consulta enviada. **No se ha alterado GitHub ni Perchance.**
- Próximo paso: registrar respuesta D05/D06; consolidar primero en rama de integración desde HEAD actual, comparar contratos, ejecutar suites, registrar fallos y consultar antes de resolver otros conflictos. Publicar main tras comprobaciones y entregar códigos manuales.

- 02/01/2027 (continuación): D05/D06 aprobadas por usuario: Quick sin mapa; cancelación durante viaje permite retorno instantáneo a casa, sin cambiar el tiempo consumido. Base main comprobada de nuevo, sin cambios. Ramas de movimiento/tiempo, contactos, save/load, monitor y catálogos fusionadas **localmente**, con port selectivo de QA; aún no publicar. Se habilitó el contexto de apariencia en el motor actual y la gestión de prendas usando Wardrobe Core, con metadatos separados; revisión de conversaciones recibe eventos de la misma fuente que el monitor.
- Pruebas iniciales tras consolidación local: suite app/tests, 73/86 superadas, 13 fallos. Fallos detectados: tests de interfaz no importan adaptador QA; expectativas obsoletas de 2 min por turno y Quick con mapas; tests Story de transición espacial deben pasar por Movement; mirror histórico requiere revalidación; falta nueva prueba de cancelación en viaje, persistencia real y verificación de UI final. No se declaran resueltos.
- Suites aisladas: 8/8 Movement; 2350 casos Appearance sin errores; 9 grupos Scene Transition; Appointment Engine y escenario atómico de inicio/fin superados. Todavía no equivalen a ejecución real Perchance.
- D07 identificado al auditar la lista blanca del guardado de perfiles independientes; consulta enviada antes de cambiarla. No se ha tocado GitHub ni Perchance. El código local requiere resolver los fallos de pruebas y validar D07 antes de publicación.

## 7. Consolidación v0.3.0: evidencia final local
- D07, D08, D09 aprobadas por el usuario el 02/01/2027. Se incorporaron sin crear nuevos motores de calendario, afinidad ni vestuario.
- Base GitHub comprobada: bddb5d0c0b9349218b6d90ed449c29463222bcbe. Se conserva ruta histórica de UI v0.2.1; nuevos archivos v0.3.0. El espejo histórico del Chat Engine se genera idéntico al archivo canónico y no es una segunda fuente de lógica. Se conservan los generadores de prueba y el POC.
- **101/101** pruebas automáticas aprobadas con `node --experimental-vm-modules --test app/tests/*.cjs app/tests/*.mjs`. Incluyen DOM simulado 1396/384 px, generación Quick / Story, Like, relojes, memoria, afiliación, relación, captura opt-in, revisión, recuperación, contactos, cancelación de cita en viaje, una sola llamada de texto para acordar cita, entrada/salida presencial, rechazo de citas sin evidencia y ausencia de mapa en Quick.
- Movimiento: 8/8. Scene Transition: 9 grupos. World Map: 6 grupos. Appearance: 2350 casos, cero errores. Schedule/Appointment: ciclo y acciones atómicas verificados. Paper Doll: los 42 tipos de prenda del catálogo moderno tienen SVG en los 49 recursos embebidos del Lab validado.
- Guardado independiente D07: relación inicial y duración se conservan; campos de evolución/memoria no salen de la partida. IndexedDB verificado mediante doble transaccional; no equivale a navegador real.
- Imagen: puente de proveedor, opciones actuales desde ropa y perfil, semilla, referencias SHA-256, regenerar/corregir/borrar, retratos automáticos y estado de UI. Simulación de bytes y comprobaciones del contrato aprobadas; no se ha generado una imagen real en Perchance en esta ejecución.
- Cita Story: se interpreta en la misma respuesta del motor de chat, en horario del juego, con citas de ambos participantes cuando se requiere consentimiento. Si los términos no son viables, se informa en el historial sin reservar. Se comprueba mapa, rutas y conflictos; no se ejecuta decisión autónoma fuera del chat. En caso de extender el tiempo, se usa el evento extend del calendario.
- **Limitaciones de verificación:** Chromium local no se pudo iniciar: el ejecutable está ausente. Por tanto R01/R04/R05/R10/R13 requieren todavía prueba real de GitHub Pages + Perchance en PC/móvil. R02/R03/R06/R07/R08/R09/R11/R12/R15 cubiertas parcialmente o totalmente por automatización descrita, no por inspección visual real. R14: se limita toda escritura al repositorio VG; no se tocará Fuel Tracker ni se editarán generadores Perchance.
- Pendientes no bloqueantes: tres fotos/selector manual, ampliar variedad de initial situations, encuentros aleatorios, despedidas, autonomía offline y multi-character. Test mode se ejecuta con estado aislado y no modifica la partida normal.
- Archivos de instalación: `perchance/production-v0.3.0` con tres parejas LISTS/HTML e instrucciones; no confundir con el POC ni v0.2.4.

## 8. Publicación
- Commit de código consolidado verificado directamente en `main`: `9f3b32e08f07fa20aa5c7c525c02200ad6f350a6`.
- Rama de recuperación/inspección: `feature/production-consolidated-v0.3.0`, apunta al mismo commit de código.
- Árbol de código `3b9d08b4246670f870c755b3ff7df0228e9fa0af`: 127 blobs frente a 88 de base; 58 cambios exactamente coincidentes con los SHA locales, cero eliminaciones y cero cambios no previstos. Actualización fast-forward con precondición de SHA verificada.
- Fuel Tracker intacto; no se ha editado ningún generador Perchance. El proveedor de texto e imagen conserva su contrato validado.
- GitHub Pages: el navegador abrió correctamente https://tlr-gif.github.io/virtual-girlfriend-poc/app/ui/look-and-feel.v0.3.0.html y mostró el fragmento HTML nuevo (sin ejecutar el cargador de Perchance). No hay 404 en el HTML probado. Se corrigieron textos residuales que decían que la persistencia era solo de pestaña, y se habilitó el botón de fotograma en Test mode con el mismo proveedor; 8/8 pruebas UI repetidas tras estos cambios. La comprobación de PC y móvil real con Perchance y los proveedores sigue siendo el paso siguiente.
