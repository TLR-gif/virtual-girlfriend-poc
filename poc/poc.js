(function() {
  "use strict";
  const version = "VG-POC-0.1.0";
  const DB = "vgapp_poc_010_db";
  const STORE = "probe";
  const KEY = "persist-marker";
  const $ = id => document.getElementById(id);
  let initialized = false;
  function openDatabase() {
    return new Promise((resolve,reject) => {
      if(!window.indexedDB) {reject(new Error("IndexedDB no disponible"));return;}
      const req = indexedDB.open(DB, 1);
      const timer = setTimeout(()=>reject(new Error("Apertura IndexedDB: tiempo agotado")),10000);
      req.onupgradeneeded = () => {if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
      req.onerror = () => {clearTimeout(timer);reject(req.error || new Error("Error de apertura"));};
      req.onblocked = () => {clearTimeout(timer);reject(new Error("IndexedDB bloqueada"));};
      req.onsuccess = () => {clearTimeout(timer);resolve(req.result);};
    });
  }
  async function writeRecord(record) {
    const db = await openDatabase();
    try {
      await new Promise((resolve,reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = () => reject(tx.error || new Error("Transacción fallida"));
        tx.objectStore(STORE).put(record,KEY);
      });
    } finally {db.close();}
  }
  async function readRecord() {
    const db = await openDatabase();
    try {
      return await new Promise((resolve,reject)=>{
        const tx = db.transaction(STORE,"readonly");
        const req = tx.objectStore(STORE).get(KEY);
        req.onsuccess = ()=>resolve(req.result);
        req.onerror = ()=>reject(req.error || new Error("Lectura fallida"));
        tx.onabort = ()=>reject(tx.error || new Error("Lectura abortada"));
      });
    } finally {db.close();}
  }
  function init(bridge) {
    if(initialized) return;
    initialized = true;
    const {set,timeout,launch} = bridge;
    const err = e=>e?.message || String(e);
    const bind = (id,handler) => {
      const btn = $(id);
      btn.disabled=false;
      btn.addEventListener("click",async()=>{
        btn.disabled=true;
        try {await handler();} finally {btn.disabled=false;}
      });
    };
    bind("vgDice",()=>{
      try {
        const rolls = Array.from({length:100},()=>1+Math.floor(Math.random()*6));
        const count = Array(6).fill(0);
        rolls.forEach(n=>{if(!Number.isInteger(n)||n<1||n>6)throw new Error("Dado fuera de rango");count[n-1]++;});
        set("dice","ok","100 tiradas, todas entre 1 y 6. Frecuencias: "+count.map((n,i)=>(i+1)+": "+n).join(" | ")+" (sin uso de IA; no es una prueba de uniformidad).");
      } catch(e) {set("dice","fail",err(e));}
    });
    bind("vgText",async()=>{
      set("text","waiting","Petición a Perchance…");
      try {
        const result = await timeout(bridge.text({instruction:"Respond exactly with: VG-TEXT-OK"}),90000,"Motor de texto");
        const response = String(result?.generatedText ?? result?.text ?? result).trim();
        if(!response || !/VG-TEXT-OK/i.test(response)) throw new Error("Respuesta inesperada: "+response.slice(0,500));
        set("text","ok",response.slice(0,500));
      } catch(e) {set("text","fail",err(e));}
    });
    bind("vgImage",()=>{
      set("image","waiting","Solicitud al plugin de imágenes…");
      try {
        bridge.image();
        $("vgImageOK").disabled=false;
        $("vgImageFail").disabled=false;
        set("image","manual","Espera a que aparezca la fotografía de una taza roja. El iframe del plugin puede ser de otro origen: crear el iframe no demuestra que la IA haya generado la imagen.");
      } catch(e) {set("image","fail",err(e));}
    });
    function settleImage(state,detail) {
      $("vgImageOK").disabled=true;
      $("vgImageFail").disabled=true;
      set("image",state,detail);
    }
    $("vgImageOK").addEventListener("click",()=>settleImage("ok","Imagen visible confirmada manualmente por el usuario."));
    $("vgImageFail").addEventListener("click",()=>settleImage("fail","El usuario informa que no aparece la imagen esperada o se muestra un error."));
    bind("vgDBWrite",async()=>{
      set("db","waiting","Guardando registro de prueba…");
      try {
        const record = {token:"VG-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10),launch,createdAt:new Date().toISOString(),version};
        await timeout(writeRecord(record),15000,"Escritura");
        const saved = await timeout(readRecord(),15000,"Lectura");
        if(saved?.token!==record.token || saved?.launch!==launch) throw new Error("El registro recuperado no coincide.");
        set("db","ok","Código guardado y leído: "+record.token);
        set("persist","pending","Recarga antes de leer. Conserva el código: "+record.token);
      } catch(e) {set("db","fail",err(e));}
    });
    bind("vgDBRead",async()=>{
      set("persist","waiting","Buscando registro anterior…");
      try {
        const saved=await timeout(readRecord(),15000,"Lectura persistente");
        if(!saved || saved.version!==version || !saved.token) throw new Error("No existe un registro de prueba válido. Guarda uno primero en este generador, en este navegador.");
        if(saved.launch===launch) {set("persist","manual","Código: "+saved.token+". El registro pertenece a esta misma carga. Recarga antes de validar persistencia.");return;}
        set("persist","ok","Registro de una carga anterior recuperado: "+saved.token+" · "+saved.createdAt+". Comprueba que coincide con el código que guardaste.");
      } catch(e) {set("persist","fail",err(e));}
    });
  }
  window.VGPoc={version,init};
})();
