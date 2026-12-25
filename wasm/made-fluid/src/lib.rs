//! MadeFluid: motor WebAssembly en Rust (sin dependencias externas, sin Emscripten ni eval)
//! para acelerar los bucles intensivos de simulación de fluidos de Made3D:
//! - Búsqueda espacial O(1) con tabla hash plana y fuerzas SPH (presión, tensión superficial, viscosidad, FLIP/APIC).
//! - Splatting de partículas a campo escalar 3D + dominio adaptativo + suavizado separable Gaussiano.
//! - Extracción de malla Naive Surface Nets manifold con normales analíticas protegidas y colores de espuma.

use std::alloc::{alloc, dealloc, Layout};

const HASH_SIZE: usize = 16384;
const HASH_MASK: usize = HASH_SIZE - 1;

const CUBE_EDGES: [(usize, usize); 12] = [
    (0, 1), (2, 3), (4, 5), (6, 7),
    (0, 2), (1, 3), (4, 6), (5, 7),
    (0, 4), (1, 5), (2, 6), (3, 7),
];

const CORNER_OFFSETS: [(usize, usize, usize); 8] = [
    (0, 0, 0), (1, 0, 0), (0, 1, 0), (1, 1, 0),
    (0, 0, 1), (1, 0, 1), (0, 1, 1), (1, 1, 1),
];

#[inline]
fn clamp_f32(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo { lo } else if v > hi { hi } else { v }
}

#[inline]
fn smooth_edge(edge0: f32, edge1: f32, x: f32) -> f32 {
    let t = clamp_f32((x - edge0) / (edge1 - edge0).max(1e-5), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline]
fn cell_hash(cx: i32, cy: i32, cz: i32) -> usize {
    let h = cx
        .wrapping_mul(73856093)
        ^ cy.wrapping_mul(19349663)
        ^ cz.wrapping_mul(83492791);
    (h as usize) & HASH_MASK
}

pub struct FluidEngine {
    // Particle buffers (reused across all substeps & frames)
    pub px: Vec<f32>,
    pub py: Vec<f32>,
    pub pz: Vec<f32>,
    pub vx: Vec<f32>,
    pub vy: Vec<f32>,
    pub vz: Vec<f32>,
    pub density: Vec<f32>,
    near_density: Vec<f32>,
    pressure: Vec<f32>,
    near_pressure: Vec<f32>,
    pub vis: Vec<f32>,
    pub foam: Vec<f32>,
    pub life: Vec<f32>,
    pub max_life: Vec<f32>,

    // Flat spatial-hash linked list (zero per-step heap allocations)
    hash_head: Vec<i32>,
    hash_next: Vec<i32>,

    // 3D scalar grids
    pub nx: usize,
    pub ny: usize,
    pub nz: usize,
    pub field: Vec<f32>,
    pub foam_field: Vec<f32>,
    tmp: Vec<f32>,
    cell_vert: Vec<i32>,

    // Reusable Surface Nets output buffers
    out_positions: Vec<f32>,
    out_normals: Vec<f32>,
    out_colors: Vec<f32>,
    out_indices: Vec<u32>,
    foam_vals: Vec<f32>,
    face_norms: Vec<f32>,
}

impl FluidEngine {
    pub fn new(max_particles: usize, nx: usize, ny: usize, nz: usize) -> Self {
        let cap = max_particles.max(1);
        let grid_len = nx.max(2) * ny.max(2) * nz.max(2);
        Self {
            px: vec![0.0; cap],
            py: vec![0.0; cap],
            pz: vec![0.0; cap],
            vx: vec![0.0; cap],
            vy: vec![0.0; cap],
            vz: vec![0.0; cap],
            density: vec![1.0; cap],
            near_density: vec![0.0; cap],
            pressure: vec![0.0; cap],
            near_pressure: vec![0.0; cap],
            vis: vec![0.05; cap],
            foam: vec![0.0; cap],
            life: vec![0.0; cap],
            max_life: vec![1.0; cap],
            hash_head: vec![-1; HASH_SIZE],
            hash_next: vec![-1; cap],
            nx: nx.max(2),
            ny: ny.max(2),
            nz: nz.max(2),
            field: vec![0.0; grid_len],
            foam_field: vec![0.0; grid_len],
            tmp: vec![0.0; grid_len],
            cell_vert: vec![-1; grid_len],
            out_positions: Vec::with_capacity(4096 * 3),
            out_normals: Vec::with_capacity(4096 * 3),
            out_colors: Vec::with_capacity(4096 * 3),
            out_indices: Vec::with_capacity(8192 * 3),
            foam_vals: Vec::with_capacity(4096),
            face_norms: Vec::with_capacity(4096 * 3),
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn sph_step(
        &mut self,
        p_count: usize,
        h: f32,
        dt: f32,
        stiffness: f32,
        rest_density: f32,
        st_scale: f32,
        pic_blend: f32,
        is_ch_sim: bool,
        is_gas: bool,
        is_apic: bool,
        ch_drop_z: f32,
    ) {
        let n = p_count.min(self.px.len());
        if n == 0 {
            return;
        }
        let inv_h = 1.0 / h.max(1e-5);
        let h2 = h * h;

        self.hash_head.fill(-1);
        for i in 0..n {
            self.density[i] = 1.0;
            self.near_density[i] = 0.0;
            let cx = (self.px[i] * inv_h).floor() as i32;
            let cy = (self.py[i] * inv_h).floor() as i32;
            let cz = (self.pz[i] * inv_h).floor() as i32;
            let slot = cell_hash(cx, cy, cz);
            self.hash_next[i] = self.hash_head[slot];
            self.hash_head[slot] = i as i32;
        }

        let use_ddr = !is_ch_sim && !is_gas;
        if use_ddr {
            // Pass 1: symmetric density & near-density accumulation (Clavet et al. Double-Density Relaxation)
            let k_near = stiffness * 2.25;
            let neg_cap = -rest_density * 0.08;
            for i in 0..n {
                let ix = self.px[i];
                let iy = self.py[i];
                let iz = self.pz[i];
                let cx = (ix * inv_h).floor() as i32;
                let cy = (iy * inv_h).floor() as i32;
                let cz = (iz * inv_h).floor() as i32;
                let mut rho = 1.0f32;
                let mut near_rho = 0.0f32;
                for dz in -1..=1 {
                    for dy in -1..=1 {
                        for dx in -1..=1 {
                            let mut j_idx = self.hash_head[cell_hash(cx + dx, cy + dy, cz + dz)];
                            while j_idx >= 0 {
                                let j = j_idx as usize;
                                j_idx = self.hash_next[j];
                                if j == i {
                                    continue;
                                }
                                let rx = ix - self.px[j];
                                let ry = iy - self.py[j];
                                let rz = iz - self.pz[j];
                                let d_sq = rx * rx + ry * ry + rz * rz;
                                if d_sq >= h2 || d_sq < 1e-7 {
                                    continue;
                                }
                                let q = 1.0 - d_sq.sqrt() * inv_h;
                                let q2 = q * q;
                                rho += q2;
                                near_rho += q2 * q;
                            }
                        }
                    }
                }
                self.density[i] = rho;
                self.near_density[i] = near_rho;
                self.pressure[i] = stiffness * (rho - rest_density).max(neg_cap);
                self.near_pressure[i] = k_near * near_rho;
            }
        }

        let v_base = if is_ch_sim { 0.42 } else { 0.28 };
        let v_scale = if is_ch_sim { 2.8 } else { 2.4 };
        let method_mul = if is_apic { 1.25 } else { 0.85 };
        let do_pic = pic_blend > 0.005;
        let max_push = stiffness * 4.5;
        let max_pull = -stiffness * 1.4;

        // Pass 2: symmetric pressure, near-pressure, surface tension, viscosity & FLIP/APIC blend
        for i in 0..n {
            let ix = self.px[i];
            let iy = self.py[i];
            let iz = self.pz[i];
            let ivx = self.vx[i];
            let ivy = self.vy[i];
            let ivz = self.vz[i];
            let cx = (ix * inv_h).floor() as i32;
            let cy = (iy * inv_h).floor() as i32;
            let cz = (iz * inv_h).floor() as i32;

            let mut fx = 0.0f32;
            let mut fy = 0.0f32;
            let mut fz = 0.0f32;
            let mut avg_vx = 0.0f32;
            let mut avg_vy = 0.0f32;
            let mut avg_vz = 0.0f32;
            let mut w_sum = 0.0f32;
            let mut rho = self.density[i];
            let pi = self.pressure[i];
            let npi = self.near_pressure[i];
            let visc = self.vis[i];
            let in_upper = is_ch_sim && iz < ch_drop_z;
            let v_k = v_base + visc * v_scale;

            for dz in -1..=1 {
                for dy in -1..=1 {
                    for dx in -1..=1 {
                        let mut j_idx = self.hash_head[cell_hash(cx + dx, cy + dy, cz + dz)];
                        while j_idx >= 0 {
                            let j = j_idx as usize;
                            j_idx = self.hash_next[j];
                            if j == i {
                                continue;
                            }
                            let rx = ix - self.px[j];
                            let ry = iy - self.py[j];
                            let rz = iz - self.pz[j];
                            let d_sq = rx * rx + ry * ry + rz * rz;
                            if d_sq >= h2 || d_sq < 1e-7 {
                                continue;
                            }
                            let d = d_sq.sqrt();
                            let q = 1.0 - d * inv_h;
                            let inv_d = 1.0 / d;
                            if use_ddr {
                                let p_sym = 0.5 * (pi + self.pressure[j]) * q;
                                let np_sym = 0.5 * (npi + self.near_pressure[j]) * q * q;
                                let coh = if q <= 0.36 {
                                    q * (0.36 - q) * stiffness * st_scale * (1.0 - visc * 0.25)
                                } else {
                                    0.0
                                };
                                let net = clamp_f32(p_sym + np_sym - coh, max_pull, max_push);
                                fx += rx * inv_d * net;
                                fy += ry * inv_d * net * 0.84;
                                fz += rz * inv_d * net;
                            } else {
                                rho += q * q;
                                let p_mul = if rho > rest_density { 1.18 } else { 0.58 };
                                let pressure = q * stiffness * p_mul;
                                fx += rx * inv_d * pressure;
                                fy += ry * inv_d * pressure * (if in_upper { 0.18 } else { 0.65 });
                                fz += rz * inv_d * pressure * (if in_upper { 0.35 } else { 0.85 });
                            }
                            let v_blend = q * v_k;
                            fx += (self.vx[j] - ivx) * v_blend;
                            fy += (self.vy[j] - ivy) * v_blend;
                            fz += (self.vz[j] - ivz) * v_blend;
                            if do_pic {
                                avg_vx += self.vx[j] * q;
                                avg_vy += self.vy[j] * q;
                                avg_vz += self.vz[j] * q;
                                w_sum += q;
                            }
                        }
                    }
                }
            }

            if !use_ddr {
                self.density[i] = rho;
            }
            let mut nvx = ivx + fx * dt;
            let mut nvy = ivy + fy * dt;
            let mut nvz = ivz + fz * dt;
            if do_pic && w_sum > 1e-4 {
                let inv_w = 1.0 / w_sum;
                let p_factor = (pic_blend * method_mul * dt * 12.0).min(0.65);
                nvx += (avg_vx * inv_w - nvx) * p_factor;
                nvy += (avg_vy * inv_w - nvy) * p_factor;
                nvz += (avg_vz * inv_w - nvz) * p_factor;
            }
            self.vx[i] = nvx;
            self.vy[i] = nvy;
            self.vz[i] = nvz;
        }
    }

    fn smooth_scalar(src: &mut [f32], tmp: &mut [f32], nx: usize, ny: usize, nz: usize) {
        let s_y = nx;
        let s_z = nx * ny;
        // Pass X: src -> tmp
        for z in 0..nz {
            let zo = z * s_z;
            for y in 0..ny {
                let yo = zo + y * s_y;
                for x in 0..nx {
                    let xm = if x > 0 { x - 1 } else { 0 };
                    let xp = if x + 1 < nx { x + 1 } else { nx - 1 };
                    tmp[yo + x] = (src[yo + xm] + src[yo + x] * 2.0 + src[yo + xp]) * 0.25;
                }
            }
        }
        // Pass Y: tmp -> src
        for z in 0..nz {
            let zo = z * s_z;
            for y in 0..ny {
                let ym = if y > 0 { y - 1 } else { 0 };
                let yp = if y + 1 < ny { y + 1 } else { ny - 1 };
                let yo = zo + y * s_y;
                let ymo = zo + ym * s_y;
                let ypo = zo + yp * s_y;
                for x in 0..nx {
                    src[yo + x] = (tmp[ymo + x] + tmp[yo + x] * 2.0 + tmp[ypo + x]) * 0.25;
                }
            }
        }
        // Pass Z: src -> tmp -> src
        for z in 0..nz {
            let zm = if z > 0 { z - 1 } else { 0 };
            let zp = if z + 1 < nz { z + 1 } else { nz - 1 };
            let zo = z * s_z;
            let zmo = zm * s_z;
            let zpo = zp * s_z;
            for i in 0..s_z {
                tmp[zo + i] = (src[zmo + i] + src[zo + i] * 2.0 + src[zpo + i]) * 0.25;
            }
        }
        src.copy_from_slice(tmp);
    }

    fn zero_border(field: &mut [f32], nx: usize, ny: usize, nz: usize) {
        let s_y = nx;
        let s_z = nx * ny;
        for z in 0..nz {
            let z_edge = z == 0 || z == nz - 1;
            let zo = z * s_z;
            for y in 0..ny {
                let y_edge = y == 0 || y == ny - 1;
                let yo = zo + y * s_y;
                if z_edge || y_edge {
                    field[yo..yo + nx].fill(0.0);
                } else {
                    field[yo] = 0.0;
                    field[yo + nx - 1] = 0.0;
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn splat_and_smooth(
        &mut self,
        p_count: usize,
        origin_x: f32,
        origin_y: f32,
        origin_z: f32,
        cell_size: f32,
        splat_r: f32,
        dom_min_x: f32,
        dom_max_x: f32,
        dom_min_y: f32,
        dom_max_y: f32,
        dom_min_z: f32,
        dom_max_z: f32,
        is_channel: bool,
        drop_off_z: f32,
        edge_margin: f32,
        smooth_passes: u32,
        extra_diff_smooth: bool,
        is_gas: bool,
        adaptive_domain: bool,
        adaptive_margin: i32,
    ) {
        let n = p_count.min(self.px.len());
        let nx = self.nx;
        let ny = self.ny;
        let nz = self.nz;
        let s_y = nx;
        let s_z = nx * ny;
        let inv_cell = 1.0 / cell_size.max(1e-5);
        let splat_r2 = splat_r * splat_r;
        let splat_cells = (splat_r * inv_cell).ceil() as i32;

        let mut ad_min_x = 1i32;
        let mut ad_max_x = (nx as i32) - 2;
        let mut ad_min_y = 1i32;
        let mut ad_max_y = (ny as i32) - 2;
        let mut ad_min_z = 1i32;
        let mut ad_max_z = (nz as i32) - 2;

        if is_gas && adaptive_domain && n > 0 {
            let mut p_min_x = f32::INFINITY;
            let mut p_max_x = f32::NEG_INFINITY;
            let mut p_min_y = f32::INFINITY;
            let mut p_max_y = f32::NEG_INFINITY;
            let mut p_min_z = f32::INFINITY;
            let mut p_max_z = f32::NEG_INFINITY;
            for i in 0..n {
                p_min_x = p_min_x.min(self.px[i]);
                p_max_x = p_max_x.max(self.px[i]);
                p_min_y = p_min_y.min(self.py[i]);
                p_max_y = p_max_y.max(self.py[i]);
                p_min_z = p_min_z.min(self.pz[i]);
                p_max_z = p_max_z.max(self.pz[i]);
            }
            ad_min_x = ad_min_x.max(((p_min_x - origin_x) * inv_cell).floor() as i32 - adaptive_margin);
            ad_max_x = ad_max_x.min(((p_max_x - origin_x) * inv_cell).ceil() as i32 + adaptive_margin);
            ad_min_y = ad_min_y.max(((p_min_y - origin_y) * inv_cell).floor() as i32 - adaptive_margin);
            ad_max_y = ad_max_y.min(((p_max_y - origin_y) * inv_cell).ceil() as i32 + adaptive_margin);
            ad_min_z = ad_min_z.max(((p_min_z - origin_z) * inv_cell).floor() as i32 - adaptive_margin);
            ad_max_z = ad_max_z.min(((p_max_z - origin_z) * inv_cell).ceil() as i32 + adaptive_margin);
        }

        self.field.fill(0.0);
        self.foam_field.fill(0.0);

        for i in 0..n {
            let life_t = self.life[i] / self.max_life[i].max(1e-4);
            let age_in = if life_t < 0.08 { life_t / 0.08 } else { 1.0 };
            let age_out = if life_t > 0.68 {
                (1.0 - (life_t - 0.68) / 0.32).max(0.0)
            } else {
                1.0
            };
            let p_weight = if is_channel {
                let tx = (self.px[i] - dom_min_x).min(dom_max_x - self.px[i]);
                let tz = (self.pz[i] - dom_min_z).min(dom_max_z - self.pz[i]);
                let ty_top = dom_max_y - self.py[i];
                let ty_bot = self.py[i] - dom_min_y;
                let edge_fade = smooth_edge(0.0, edge_margin * 0.95, tx)
                    * smooth_edge(0.0, edge_margin * 1.1, tz)
                    * smooth_edge(0.0, edge_margin * 0.65, ty_top)
                    * smooth_edge(0.0, cell_size * 0.9, ty_bot);
                age_in * age_out * edge_fade * (if self.pz[i] > drop_off_z { 0.96 } else { 0.90 })
            } else {
                age_in * age_out
            };
            if p_weight <= 0.05 {
                continue;
            }

            let gx = (self.px[i] - origin_x) * inv_cell;
            let gy = (self.py[i] - origin_y) * inv_cell;
            let gz = (self.pz[i] - origin_z) * inv_cell;
            let ix0 = ad_min_x.max((gx - splat_cells as f32).floor() as i32);
            let ix1 = ad_max_x.min((gx + splat_cells as f32).ceil() as i32);
            let iy0 = ad_min_y.max((gy - splat_cells as f32).floor() as i32);
            let iy1 = ad_max_y.min((gy + splat_cells as f32).ceil() as i32);
            let iz0 = ad_min_z.max((gz - splat_cells as f32).floor() as i32);
            let iz1 = ad_max_z.min((gz + splat_cells as f32).ceil() as i32);
            let pf = self.foam[i];

            for iz in iz0..=iz1 {
                let dz = (iz as f32 - gz) * cell_size;
                let dz2 = dz * dz;
                let zo = (iz as usize) * s_z;
                for iy in iy0..=iy1 {
                    let dy = (iy as f32 - gy) * cell_size;
                    let dyz2 = dz2 + dy * dy;
                    if dyz2 >= splat_r2 {
                        continue;
                    }
                    let yo = zo + (iy as usize) * s_y;
                    for ix in ix0..=ix1 {
                        let dx = (ix as f32 - gx) * cell_size;
                        let d2 = dyz2 + dx * dx;
                        if d2 >= splat_r2 {
                            continue;
                        }
                        let w = 1.0 - d2 / splat_r2;
                        let k = w * w * p_weight;
                        let idx = yo + (ix as usize);
                        self.field[idx] += k;
                        self.foam_field[idx] += k * pf;
                    }
                }
            }
        }

        for _ in 0..smooth_passes {
            Self::smooth_scalar(&mut self.field, &mut self.tmp, nx, ny, nz);
            Self::smooth_scalar(&mut self.foam_field, &mut self.tmp, nx, ny, nz);
        }
        if extra_diff_smooth {
            Self::smooth_scalar(&mut self.field, &mut self.tmp, nx, ny, nz);
        }
        Self::zero_border(&mut self.field, nx, ny, nz);
    }

    #[inline]
    fn sample_field(field: &[f32], nx: usize, ny: usize, nz: usize, x: i32, y: i32, z: i32) -> f32 {
        let cx = x.clamp(0, (nx as i32) - 1) as usize;
        let cy = y.clamp(0, (ny as i32) - 1) as usize;
        let cz = z.clamp(0, (nz as i32) - 1) as usize;
        field[cz * nx * ny + cy * nx + cx]
    }

    #[inline]
    fn trilinear_sample(field: &[f32], nx: usize, ny: usize, nz: usize, gx: f32, gy: f32, gz: f32) -> f32 {
        let x0 = gx.floor() as i32;
        let y0 = gy.floor() as i32;
        let z0 = gz.floor() as i32;
        let fx = gx - x0 as f32;
        let fy = gy - y0 as f32;
        let fz = gz - z0 as f32;
        let c000 = Self::sample_field(field, nx, ny, nz, x0, y0, z0);
        let c100 = Self::sample_field(field, nx, ny, nz, x0 + 1, y0, z0);
        let c010 = Self::sample_field(field, nx, ny, nz, x0, y0 + 1, z0);
        let c110 = Self::sample_field(field, nx, ny, nz, x0 + 1, y0 + 1, z0);
        let c001 = Self::sample_field(field, nx, ny, nz, x0, y0, z0 + 1);
        let c101 = Self::sample_field(field, nx, ny, nz, x0 + 1, y0, z0 + 1);
        let c011 = Self::sample_field(field, nx, ny, nz, x0, y0 + 1, z0 + 1);
        let c111 = Self::sample_field(field, nx, ny, nz, x0 + 1, y0 + 1, z0 + 1);
        let c00 = c000 + (c100 - c000) * fx;
        let c10 = c010 + (c110 - c010) * fx;
        let c01 = c001 + (c101 - c001) * fx;
        let c11 = c011 + (c111 - c011) * fx;
        let c0 = c00 + (c10 - c00) * fy;
        let c1 = c01 + (c11 - c01) * fy;
        c0 + (c1 - c0) * fz
    }

    pub fn extract_surface_nets(
        &mut self,
        iso: f32,
        origin_x: f32,
        origin_y: f32,
        origin_z: f32,
        cell_size: f32,
        clear_water: bool,
    ) -> u32 {
        let nx = self.nx;
        let ny = self.ny;
        let nz = self.nz;
        let s_y = nx;
        let s_z = nx * ny;

        self.cell_vert.fill(-1);
        self.out_positions.clear();
        self.out_normals.clear();
        self.out_colors.clear();
        self.out_indices.clear();
        self.foam_vals.clear();

        let mut corner_vals = [0.0f32; 8];
        let mut vert_count = 0i32;

        for z in 0..(nz - 1) {
            for y in 0..(ny - 1) {
                for x in 0..(nx - 1) {
                    let mut inside_mask = 0u8;
                    for c in 0..8 {
                        let (ox, oy, oz) = CORNER_OFFSETS[c];
                        let v = self.field[(z + oz) * s_z + (y + oy) * s_y + (x + ox)];
                        corner_vals[c] = v;
                        if v >= iso {
                            inside_mask |= 1u8 << c;
                        }
                    }
                    if inside_mask == 0 || inside_mask == 255 {
                        continue;
                    }

                    let mut ax = 0.0f32;
                    let mut ay = 0.0f32;
                    let mut az = 0.0f32;
                    let mut edge_count = 0u32;
                    for &(a, b) in &CUBE_EDGES {
                        let va = corner_vals[a];
                        let vb = corner_vals[b];
                        if (va >= iso) == (vb >= iso) {
                            continue;
                        }
                        let denom = vb - va;
                        let t = if denom.abs() > 1e-6 {
                            clamp_f32((iso - va) / denom, 0.0, 1.0)
                        } else {
                            0.5
                        };
                        let (ax0, ay0, az0) = CORNER_OFFSETS[a];
                        let (bx0, by0, bz0) = CORNER_OFFSETS[b];
                        ax += ax0 as f32 + (bx0 as f32 - ax0 as f32) * t;
                        ay += ay0 as f32 + (by0 as f32 - ay0 as f32) * t;
                        az += az0 as f32 + (bz0 as f32 - az0 as f32) * t;
                        edge_count += 1;
                    }
                    if edge_count == 0 {
                        continue;
                    }
                    let inv = 1.0 / edge_count as f32;
                    self.out_positions.push(origin_x + (x as f32 + ax * inv) * cell_size);
                    self.out_positions.push(origin_y + (y as f32 + ay * inv) * cell_size);
                    self.out_positions.push(origin_z + (z as f32 + az * inv) * cell_size);

                    let idx0 = z * s_z + y * s_y + x;
                    let idx1 = idx0 + 1;
                    let f0 = self.field[idx0];
                    let f1 = self.field[idx1];
                    let sf0 = if f0 > 1e-5 { self.foam_field[idx0] / f0 } else { 0.0 };
                    let sf1 = if f1 > 1e-5 { self.foam_field[idx1] / f1 } else { 0.0 };
                    self.foam_vals.push(clamp_f32(sf0 * 0.5 + sf1 * 0.5, 0.0, 1.0));

                    self.cell_vert[idx0] = vert_count;
                    vert_count += 1;
                }
            }
        }

        if vert_count == 0 {
            return 0;
        }

        let pos = &self.out_positions;
        let indices = &mut self.out_indices;
        let mut push_quad = |i0: i32, i1: i32, i2: i32, i3: i32, outward_pos: bool| {
            if i0 < 0 || i1 < 0 || i2 < 0 || i3 < 0 {
                return;
            }
            let q0 = i0 as usize;
            let q1 = (if outward_pos { i1 } else { i3 }) as usize;
            let q2 = i2 as usize;
            let q3 = (if outward_pos { i3 } else { i1 }) as usize;
            let dx02 = pos[q2 * 3] - pos[q0 * 3];
            let dy02 = pos[q2 * 3 + 1] - pos[q0 * 3 + 1];
            let dz02 = pos[q2 * 3 + 2] - pos[q0 * 3 + 2];
            let dx13 = pos[q3 * 3] - pos[q1 * 3];
            let dy13 = pos[q3 * 3 + 1] - pos[q1 * 3 + 1];
            let dz13 = pos[q3 * 3 + 2] - pos[q1 * 3 + 2];
            if dx02 * dx02 + dy02 * dy02 + dz02 * dz02 <= dx13 * dx13 + dy13 * dy13 + dz13 * dz13 {
                indices.push(q0 as u32);
                indices.push(q1 as u32);
                indices.push(q2 as u32);
                indices.push(q0 as u32);
                indices.push(q2 as u32);
                indices.push(q3 as u32);
            } else {
                indices.push(q0 as u32);
                indices.push(q1 as u32);
                indices.push(q3 as u32);
                indices.push(q1 as u32);
                indices.push(q2 as u32);
                indices.push(q3 as u32);
            }
        };

        for z in 0..(nz - 1) {
            for y in 0..(ny - 1) {
                for x in 0..(nx - 1) {
                    let s0 = self.field[z * s_z + y * s_y + x] >= iso;
                    if y > 0 && z > 0 {
                        let sx = self.field[z * s_z + y * s_y + (x + 1)] >= iso;
                        if s0 != sx {
                            let c0 = self.cell_vert[(z - 1) * s_z + (y - 1) * s_y + x];
                            let c1 = self.cell_vert[(z - 1) * s_z + y * s_y + x];
                            let c2 = self.cell_vert[z * s_z + y * s_y + x];
                            let c3 = self.cell_vert[z * s_z + (y - 1) * s_y + x];
                            push_quad(c0, c1, c2, c3, s0);
                        }
                    }
                    if x > 0 && z > 0 {
                        let sy = self.field[z * s_z + (y + 1) * s_y + x] >= iso;
                        if s0 != sy {
                            let c0 = self.cell_vert[(z - 1) * s_z + y * s_y + (x - 1)];
                            let c1 = self.cell_vert[z * s_z + y * s_y + (x - 1)];
                            let c2 = self.cell_vert[z * s_z + y * s_y + x];
                            let c3 = self.cell_vert[(z - 1) * s_z + y * s_y + x];
                            push_quad(c0, c1, c2, c3, s0);
                        }
                    }
                    if x > 0 && y > 0 {
                        let sz = self.field[(z + 1) * s_z + y * s_y + x] >= iso;
                        if s0 != sz {
                            let c0 = self.cell_vert[z * s_z + (y - 1) * s_y + (x - 1)];
                            let c1 = self.cell_vert[z * s_z + (y - 1) * s_y + x];
                            let c2 = self.cell_vert[z * s_z + y * s_y + x];
                            let c3 = self.cell_vert[z * s_z + y * s_y + (x - 1)];
                            push_quad(c0, c1, c2, c3, s0);
                        }
                    }
                }
            }
        }

        let vc = vert_count as usize;
        self.face_norms.clear();
        self.face_norms.resize(vc * 3, 0.0);
        for t in (0..self.out_indices.len()).step_by(3) {
            let a = self.out_indices[t] as usize;
            let b = self.out_indices[t + 1] as usize;
            let c = self.out_indices[t + 2] as usize;
            let ax = self.out_positions[a * 3];
            let ay = self.out_positions[a * 3 + 1];
            let az = self.out_positions[a * 3 + 2];
            let e1x = self.out_positions[b * 3] - ax;
            let e1y = self.out_positions[b * 3 + 1] - ay;
            let e1z = self.out_positions[b * 3 + 2] - az;
            let e2x = self.out_positions[c * 3] - ax;
            let e2y = self.out_positions[c * 3 + 1] - ay;
            let e2z = self.out_positions[c * 3 + 2] - az;
            let fnx = e1y * e2z - e1z * e2y;
            let fny = e1z * e2x - e1x * e2z;
            let fnz = e1x * e2y - e1y * e2x;
            self.face_norms[a * 3] += fnx;
            self.face_norms[a * 3 + 1] += fny;
            self.face_norms[a * 3 + 2] += fnz;
            self.face_norms[b * 3] += fnx;
            self.face_norms[b * 3 + 1] += fny;
            self.face_norms[b * 3 + 2] += fnz;
            self.face_norms[c * 3] += fnx;
            self.face_norms[c * 3 + 1] += fny;
            self.face_norms[c * 3 + 2] += fnz;
        }

        self.out_normals.reserve(vc * 3);
        self.out_colors.reserve(vc * 3);
        let inv_cell = 1.0 / cell_size.max(1e-5);
        let eps = 0.75f32;

        for i in 0..vc {
            let o = i * 3;
            let gx = (self.out_positions[o] - origin_x) * inv_cell;
            let gy = (self.out_positions[o + 1] - origin_y) * inv_cell;
            let gz = (self.out_positions[o + 2] - origin_z) * inv_cell;
            let mut nxv = Self::trilinear_sample(&self.field, nx, ny, nz, gx - eps, gy, gz)
                - Self::trilinear_sample(&self.field, nx, ny, nz, gx + eps, gy, gz);
            let mut nyv = Self::trilinear_sample(&self.field, nx, ny, nz, gx, gy - eps, gz)
                - Self::trilinear_sample(&self.field, nx, ny, nz, gx, gy + eps, gz);
            let mut nzv = Self::trilinear_sample(&self.field, nx, ny, nz, gx, gy, gz - eps)
                - Self::trilinear_sample(&self.field, nx, ny, nz, gx, gy, gz + eps);
            let len = (nxv * nxv + nyv * nyv + nzv * nzv).sqrt();
            if len > 1e-6 {
                nxv /= len;
                nyv /= len;
                nzv /= len;
            } else {
                nxv = 0.0;
                nyv = 1.0;
                nzv = 0.0;
            }
            let fxv = self.face_norms[o];
            let fyv = self.face_norms[o + 1];
            let fzv = self.face_norms[o + 2];
            let flen = (fxv * fxv + fyv * fyv + fzv * fzv).sqrt();
            if flen > 1e-8 {
                let fux = fxv / flen;
                let fuy = fyv / flen;
                let fuz = fzv / flen;
                if nxv * fux + nyv * fuy + nzv * fuz < 0.35 {
                    nxv = fux;
                    nyv = fuy;
                    nzv = fuz;
                }
            }
            self.out_normals.push(nxv);
            self.out_normals.push(nyv);
            self.out_normals.push(nzv);

            let raw_foam = clamp_f32(self.foam_vals[i], 0.0, 1.0);
            let foam_t = if raw_foam <= 0.30 {
                0.0
            } else {
                ((raw_foam - 0.30) / 0.44).min(1.0)
            };
            let foam_smooth = foam_t * foam_t * (3.0 - 2.0 * foam_t);
            let edge_glow = (1.0 - nyv.abs()).max(0.0).powi(2) * (if clear_water { 0.24 } else { 0.09 });
            let base_r = if clear_water { 0.09 + edge_glow * 0.48 } else { 0.044 + edge_glow * 0.24 };
            let base_g = if clear_water { 0.48 + edge_glow * 0.78 } else { 0.155 + edge_glow * 0.44 };
            let base_b = if clear_water { 0.76 + edge_glow * 0.88 } else { 0.295 + edge_glow * 0.58 };
            self.out_colors.push((base_r + (0.96 - base_r) * foam_smooth).min(1.0));
            self.out_colors.push((base_g + (0.99 - base_g) * foam_smooth).min(1.0));
            self.out_colors.push((base_b + (1.00 - base_b) * foam_smooth).min(1.0));
        }

        vert_count as u32
    }
}

// ---------- C ABI / WebAssembly exports ----------

#[no_mangle]
pub extern "C" fn mf_version() -> u32 {
    1
}

#[no_mangle]
pub unsafe extern "C" fn mf_alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    let layout = Layout::from_size_align_unchecked(len, 8);
    alloc(layout)
}

#[no_mangle]
pub unsafe extern "C" fn mf_free(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    let layout = Layout::from_size_align_unchecked(len, 8);
    dealloc(ptr, layout);
}

#[no_mangle]
pub extern "C" fn mf_engine_new(max_particles: u32, nx: u32, ny: u32, nz: u32) -> *mut FluidEngine {
    Box::into_raw(Box::new(FluidEngine::new(
        max_particles as usize,
        nx as usize,
        ny as usize,
        nz as usize,
    )))
}

#[no_mangle]
pub unsafe extern "C" fn mf_engine_free(ptr: *mut FluidEngine) {
    if !ptr.is_null() {
        drop(Box::from_raw(ptr));
    }
}

#[no_mangle]
pub unsafe extern "C" fn mf_px_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).px.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_py_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).py.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_pz_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).pz.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_vx_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).vx.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_vy_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).vy.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_vz_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).vz.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_density_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).density.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_vis_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).vis.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_foam_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).foam.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_life_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).life.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_max_life_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).max_life.as_mut_ptr() }

#[no_mangle]
pub unsafe extern "C" fn mf_field_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).field.as_mut_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_foam_field_ptr(ptr: *mut FluidEngine) -> *mut f32 { (*ptr).foam_field.as_mut_ptr() }

#[no_mangle]
pub unsafe extern "C" fn mf_out_positions_ptr(ptr: *const FluidEngine) -> *const f32 { (*ptr).out_positions.as_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_out_normals_ptr(ptr: *const FluidEngine) -> *const f32 { (*ptr).out_normals.as_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_out_colors_ptr(ptr: *const FluidEngine) -> *const f32 { (*ptr).out_colors.as_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_out_indices_ptr(ptr: *const FluidEngine) -> *const u32 { (*ptr).out_indices.as_ptr() }
#[no_mangle]
pub unsafe extern "C" fn mf_out_vertex_count(ptr: *const FluidEngine) -> u32 { ((*ptr).out_positions.len() / 3) as u32 }
#[no_mangle]
pub unsafe extern "C" fn mf_out_index_count(ptr: *const FluidEngine) -> u32 { (*ptr).out_indices.len() as u32 }

#[no_mangle]
pub unsafe extern "C" fn mf_sph_step(
    ptr: *mut FluidEngine,
    p_count: u32,
    h: f32,
    dt: f32,
    stiffness: f32,
    rest_density: f32,
    st_scale: f32,
    pic_blend: f32,
    is_ch_sim: u32,
    is_gas: u32,
    is_apic: u32,
    ch_drop_z: f32,
) {
    (*ptr).sph_step(
        p_count as usize,
        h,
        dt,
        stiffness,
        rest_density,
        st_scale,
        pic_blend,
        is_ch_sim != 0,
        is_gas != 0,
        is_apic != 0,
        ch_drop_z,
    );
}

#[no_mangle]
pub unsafe extern "C" fn mf_splat_and_smooth(
    ptr: *mut FluidEngine,
    p_count: u32,
    origin_x: f32,
    origin_y: f32,
    origin_z: f32,
    cell_size: f32,
    splat_r: f32,
    dom_min_x: f32,
    dom_max_x: f32,
    dom_min_y: f32,
    dom_max_y: f32,
    dom_min_z: f32,
    dom_max_z: f32,
    is_channel: u32,
    drop_off_z: f32,
    edge_margin: f32,
    smooth_passes: u32,
    extra_diff_smooth: u32,
    is_gas: u32,
    adaptive_domain: u32,
    adaptive_margin: i32,
) {
    (*ptr).splat_and_smooth(
        p_count as usize,
        origin_x,
        origin_y,
        origin_z,
        cell_size,
        splat_r,
        dom_min_x,
        dom_max_x,
        dom_min_y,
        dom_max_y,
        dom_min_z,
        dom_max_z,
        is_channel != 0,
        drop_off_z,
        edge_margin,
        smooth_passes,
        extra_diff_smooth != 0,
        is_gas != 0,
        adaptive_domain != 0,
        adaptive_margin,
    );
}

#[no_mangle]
pub unsafe extern "C" fn mf_extract_surface_nets(
    ptr: *mut FluidEngine,
    iso: f32,
    origin_x: f32,
    origin_y: f32,
    origin_z: f32,
    cell_size: f32,
    clear_water: u32,
) -> u32 {
    (*ptr).extract_surface_nets(
        iso,
        origin_x,
        origin_y,
        origin_z,
        cell_size,
        clear_water != 0,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn sphere_surface_nets_is_manifold_and_outward() {
        let n = 16usize;
        let mut eng = FluidEngine::new(16, n, n, n);
        let c = (n - 1) as f32 * 0.5;
        for z in 0..n {
            for y in 0..n {
                for x in 0..n {
                    let d = ((x as f32 - c).powi(2) + (y as f32 - c).powi(2) + (z as f32 - c).powi(2)).sqrt();
                    let val = (1.0 - d / 5.2).max(0.0);
                    let i = z * n * n + y * n + x;
                    eng.field[i] = val;
                    eng.foam_field[i] = val * 0.4;
                }
            }
        }
        let vc = eng.extract_surface_nets(0.35, -4.0, -4.0, -4.0, 0.5, true) as usize;
        assert!(vc > 40);
        let tc = eng.out_indices.len() / 3;
        assert!(tc > 60);

        let mut edges: HashMap<(u32, u32), i32> = HashMap::new();
        for t in 0..tc {
            let a = eng.out_indices[t * 3];
            let b = eng.out_indices[t * 3 + 1];
            let c = eng.out_indices[t * 3 + 2];
            for (u, v) in [(a, b), (b, c), (c, a)] {
                let (lo, hi, dir) = if u < v { (u, v, 1) } else { (v, u, -1) };
                *edges.entry((lo, hi)).or_insert(0) += dir;
            }
        }
        assert!(edges.values().all(|&v| v == 0), "mesh must be closed manifold");

        let center = -4.0 + c * 0.5;
        let mut outward = 0usize;
        for i in 0..vc {
            let o = i * 3;
            let dot = (eng.out_positions[o] - center) * eng.out_normals[o]
                + (eng.out_positions[o + 1] - center) * eng.out_normals[o + 1]
                + (eng.out_positions[o + 2] - center) * eng.out_normals[o + 2];
            if dot > 0.0 {
                outward += 1;
            }
        }
        assert!(outward as f32 / vc as f32 > 0.95);
    }

    #[test]
    fn sph_step_repels_overlapping_particles() {
        let mut eng = FluidEngine::new(16, 8, 8, 8);
        eng.px[0] = 0.0; eng.py[0] = 0.0; eng.pz[0] = 0.0;
        eng.px[1] = 0.2; eng.py[1] = 0.0; eng.pz[1] = 0.0;
        eng.sph_step(2, 1.0, 0.02, 12.0, 5.0, 1.0, 0.05, false, false, false, 0.0);
        assert!(eng.vx[0] < 0.0 && eng.vx[1] > 0.0, "overlapping particles should push apart");
        assert!(eng.density[0] > 1.0 && eng.density[1] > 1.0);
    }
}
