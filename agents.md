# AGENTS.md — App de Lectura de Sepulturas

## 1. Visión general y Stack
Aplicación web móvil-first en **español** para digitalizar inscripciones de lápidas en cementerios mediante cámara trasera, extracción estructurada con IA y revisión manual antes de guardar.
- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS.
- **Base de datos:** SQLite local mediante Drizzle ORM + `@libsql/client`.
- **Almacenamiento de imágenes:** Sistema de archivos local en `data/photos/`.
- **IA / Visión:** `@google/genai` (modelo por defecto `gemini-2.5-pro`, configurable vía `GEMINI_VISION_MODEL`) con salida JSON estricta (`responseMimeType: "application/json"` + JSON Schema).

---

## 2. Reglas de Negocio Inquebrantables (NO violar)
1. **Cero alucinaciones e invenciones:**
   - Un campo vacío (`null`) es un dato válido y habitual, **nunca** un fallo de lectura.
   - Guardar una ficha solo exige `givenName` o `surnames`. Fechas, edad y epitafio pueden quedar vacíos sin mostrar advertencias ni errores de validación.
   - Nunca inventar letras, completar fechas parciales (si solo hay año, `birthDateIso` / `deathDateIso` es `null`) ni deducir datos ausentes.
2. **Separación estricta de personas en la misma piedra:**
   - Una lápida puede contener varios fallecidos. Cada persona genera una entrada independiente en `people[]`, ordenada en el sentido de lectura de la piedra (de arriba a abajo y, a misma altura, de izquierda a derecha).
   - **Nunca** fusionar dos nombres en una sola ficha.
   - Si una fecha queda entre dos nombres y no se puede atribuir con certeza, ambas fichas la dejan en `null` y se explica la ambigüedad en `uncertainties`.
   - Un verso o dedicatoria general al pie o cabecera de la lápida va a `sharedEpitaph`, **nunca** duplicado dentro de cada persona.
3. **Ubicación aislada de la IA:**
   - `street` (calle) y `number` (número) los introduce el usuario en la sesión de captura.
   - **Nunca** entran en el prompt ni en el contrato de Gemini (para evitar que el modelo invente direcciones a partir del epitafio).
   - Pertenecen a la lápida (`stones`), por lo que todos los fallecidos de una misma foto comparten la misma calle y número. Pueden quedar vacíos.
4. **Persistencia diferida:**
   - `/api/process` solo analiza imágenes y devuelve JSON; **no guarda nada en BD ni en disco**.
   - La lápida, las fotos en `data/photos/` y las fichas (`records`) solo se persisten en `/api/records` tras la confirmación explícita del usuario en la pantalla de revisión.
5. **Gestión de incertidumbres (`uncertainties`):**
   - Solo incluir dudas cuando haya texto visible ilegible o ambigüedad de atribución/corte entre nombre y apellidos.
   - Eliminar cualquier nota que simplemente indique que falta una fecha, edad o epitafio.

---

## 3. Arquitectura y Contratos de Archivos

### Rutas de Interfaz (`app/`)
- `app/page.tsx`: Listado principal. Una fila por fallecido con apellidos, nombre y (si existen) calle y número. Muestra edad/años solo si existen. No reserva espacio para epitafio. Si comparte lápida con otras personas, incluye enlace al resto.
- `app/captura/page.tsx`: Flujo de sesión de captura móvil.
- `app/fichas/[id]/page.tsx`: Detalle completo de una ficha. Muestra ubicación de la sepultura, nombre y apellidos; muestra nacimiento, fallecimiento, edad y epitafio solo si tienen valor, junto con enlaces a las demás personas de la misma piedra y sus fotos.

### Componentes de Captura (`components/capture/`)
- `CaptureSession.tsx`: Máquina de estados en cliente:
  `Encuadre` -> (`disparar`) -> `RevisionFoto` -> (`repetir` vuelve a `Encuadre` | `aceptar` avanza a `DetalleOpcional`) -> `DetalleOpcional` (foto opcional de fechas/epitafio) -> (`continuar`) -> `Procesando` -> (`JSON`) -> `RevisionDatos` -> (`confirmar`) -> `Guardada`.
- `CameraView.tsx`: Usa `getUserMedia` con `facingMode: "environment"`, botón de disparo, recorte al marco guía y fallback a `<input type="file" accept="image/*">` si no hay cámara. Encima del visor incluye los inputs editables de **calle** y **número** que persisten durante toda la sesión. Antes de enviar al servidor, redimensiona en cliente el lado largo a ~1600 px en JPEG de alta calidad.
- `CaptureGuide.tsx`: Marco guía visual y tres indicaciones breves (luz de lado, evitar reflejos en el granito, llenar el marco con el texto).
- `ExtractionReview.tsx`:
  1. Ubicación editable (calle y número).
  2. Tarjetas editables por fallecido (permitir añadir o eliminar tarjetas manualmente). Campos por tarjeta en orden: `givenName`, `surnames`, `birthDate`, `deathDate`, `age`, `epitaph`. Los campos vacíos se muestran como «no figura», sin estilos de error.
  3. Campo `sharedEpitaph` (visible si la piedra trae uno o si el usuario pulsa para añadirlo).
  4. Bloque inferior con `rawInscription` (texto leído) y `uncertainties` (dudas de lectura).

### Procesado e IA (`lib/processing/`)
- `lib/processing/types.ts`:
  ```ts
  export type PersonExtraction = {
    givenName: string | null      // nombre de pila
    surnames: string | null       // apellidos, en el orden grabado
    birthDate: string | null      // tal como está grabado
    birthDateIso: string | null   // YYYY-MM-DD solo si es unívoco
    deathDate: string | null
    deathDateIso: string | null
    age: string | null            // tal como está grabada ("72 años"); null si no figura
    ageYears: number | null       // entero solo si es unívoco
    epitaph: string | null        // solo si el texto es de esa persona
  }

  export type GravestoneExtraction = {
    people: PersonExtraction[]    // uno por fallecido; nunca se fusionan
    sharedEpitaph: string | null  // verso o dedicatoria de toda la piedra
    rawInscription: string | null
    uncertainties: string[]
  }

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
