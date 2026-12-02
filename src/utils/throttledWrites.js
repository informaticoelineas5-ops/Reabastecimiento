// Ejecuta muchas escrituras a la API sin pasarse del límite (REAB: 120 escrituras por usuario y minuto).
//  · Nunca empieza más de `perMinute` tareas en una ventana de 60 s (100 por defecto: deja margen para otras escrituras).
//  · Hasta `concurrency` a la vez.
//  · Si el servidor responde 429, espera y repite esa misma tarea (hasta `maxRetries` veces).
//  · Cualquier otro error detiene el resto y se lanza al terminar las que ya estaban en curso.
// Con menos de `perMinute` tareas no espera nada. Las tareas deben ser idempotentes (un PATCH con el mismo valor lo es).
//
//   await runThrottled(items.map(it => () => api.update(it.id, { ... })), { onProgress: (hechas, total) => ... });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function runThrottled(tasks, { perMinute = 100, concurrency = 4, maxRetries = 5, onProgress } = {}) {
  const starts = [];                         // instantes en que empezaron las tareas de la última ventana
  const results = new Array(tasks.length);
  let next = 0, done = 0, failure = null;

  const waitSlot = async () => {
    for (;;) {
      const now = Date.now();
      while (starts.length && now - starts[0] >= 60_000) starts.shift();
      if (starts.length < perMinute) { starts.push(now); return; }
      await sleep(starts[0] + 60_000 - now + 50);
    }
  };

  const worker = async () => {
    while (!failure) {
      const i = next++;
      if (i >= tasks.length) return;
      for (let attempt = 0; ; attempt++) {
        await waitSlot();
        try {
          results[i] = await tasks[i]();
          break;
        } catch (err) {
          if (err?.status === 429 && attempt < maxRetries) { await sleep(Math.min(20_000, 4_000 * (attempt + 1))); continue; }
          failure = failure ?? err;
          return;
        }
      }
      done++;
      onProgress?.(done, tasks.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  if (failure) throw failure;
  return results;
}
