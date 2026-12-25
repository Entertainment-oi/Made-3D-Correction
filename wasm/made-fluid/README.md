# MadeFluid (WASM)

Motor WebAssembly propio en Rust (cero dependencias externas, sin Emscripten ni `eval`) para acelerar el horneado de fluidos en Made3D:

- `mf_sph_step`: tabla hash espacial plana O(1) + fuerzas SPH (presión, cohesión/tensión superficial, viscosidad y mezcla FLIP/APIC).
- `mf_splat_and_smooth`: splatting de partículas a campo escalar 3D (con dominio adaptativo para gas y bordes suaves para canales) + suavizado separable Gaussiano.
- `mf_extract_surface_nets`: extracción Naive Surface Nets manifold con winding CCW exterior, normales analíticas protegidas por normales de cara y colores de agua/espuma.

## Compilar

```bash
chmod +x build.sh
./build.sh
```

Genera `dist/made_fluid.wasm` y copia el binario listo a `src/libs/made-fluid/made_fluid.wasm`.
