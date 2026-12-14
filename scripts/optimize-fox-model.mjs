#!/usr/bin/env node
/**
 * 小狐狸模型优化器（养成系统 · GrowBuddy）
 *
 * 直接操作 GLB 二进制，在不破坏骨骼 / 动画 / 节点结构的前提下：
 *   1. 对 Fox 网格的 5 个 primitive 各做 1 次 Loop 细分（≈4× 三角面），
 *      新顶点插值骨骼权重，重算平滑法线 → 光影更细腻；
 *   2. 删除 `AnimalArmature|` 前缀的重复动画（原 24 段实为 12 段重复）→ 体积下降；
 *   3. 修正材质 PBR 参数：metallic→0（毛皮无金属感），roughness→0.72（哑光），
 *      眼部略光泽 0.42；
 *   4. 重排 buffer，剔除失效动画引用的未用数据，4 字节对齐 → 干净、可直接接入。
 *
 * 不引入 meshopt / draco 压缩（需要 loader 侧配置解码器），保证 PetViewer 零改动加载。
 *
 * 用法：  node scripts/optimize-fox-model.mjs
 * 输出：
 *   src/renderer/public/pets/pets/fox/animal-fox.glb   （原地替换，运行时资产）
 *   art/fox/animal-fox-original.glb                    （原始备份）
 *   art/fox/animal-fox-optimized.glb                   （标准格式交付）
 *   art/fox/animal-fox-optimized.gltf + .bin           （可编辑源文件）
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { dirname, join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const FOX_DIR = join(ROOT, 'src', 'renderer', 'public', 'pets', 'pets', 'fox')
const FOX_GLB = join(FOX_DIR, 'animal-fox.glb')
const ART_DIR = join(ROOT, 'art', 'fox')

mkdirSync(ART_DIR, { recursive: true })

// ---------- GLB 读写 ----------
function readGlb(file) {
  const buf = readFileSync(file)
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a GLB: ' + file)
  let off = 12
  let json = null
  let bin = Buffer.alloc(0)
  while (off < buf.length) {
    const len = buf.readUInt32LE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    off += 8
    const data = buf.subarray(off, off + len)
    off += len
    if (type === 'JSON') json = JSON.parse(data.toString('utf8'))
    else if (type === 'BIN\0') bin = Buffer.from(data)
  }
  if (!json) throw new Error('GLB has no JSON chunk')
  return { json, bin }
}

function writeGlb(json, bin, file) {
  const jsonStr = JSON.stringify(json)
  // JSON chunk padded to 4 bytes with spaces (0x20)
  const jsonPad = (4 - (jsonStr.length % 4)) % 4
  const jsonBuf = Buffer.alloc(jsonStr.length + jsonPad, 0x20)
  jsonBuf.write(jsonStr, 0, 'utf8')
  // BIN chunk padded to 4 bytes with zeros
  const binPad = (4 - (bin.length % 4)) % 4
  const binBuf = Buffer.alloc(bin.length + binPad, 0)
  bin.copy(binBuf, 0)
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length
  const out = Buffer.alloc(total)
  out.write('glTF', 0, 'ascii')
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(total, 8)
  out.writeUInt32LE(jsonBuf.length, 12)
  out.write('JSON', 16, 'ascii')
  jsonBuf.copy(out, 20)
  let p = 20 + jsonBuf.length
  out.writeUInt32LE(binBuf.length, p)
  out.write('BIN\0', p + 4, 'ascii')
  binBuf.copy(out, p + 8)
  writeFileSync(file, out)
}

// ---------- 访问器读取 ----------
const COMP = {
  5120: { size: 1, Ctor: Int8Array },
  5121: { size: 1, Ctor: Uint8Array },
  5122: { size: 2, Ctor: Int16Array },
  5123: { size: 2, Ctor: Uint16Array },
  5125: { size: 4, Ctor: Uint32Array },
  5126: { size: 4, Ctor: Float32Array }
}
const TYPE_N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }

function readAccessor(json, bin, idx) {
  const a = json.accessors[idx]
  const info = COMP[a.componentType]
  const n = TYPE_N[a.type]
  const bv = a.bufferView != null ? json.bufferViews[a.bufferView] : null
  const byteOffset = (bv ? bv.byteOffset || 0 : 0) + (a.byteOffset || 0)
  const total = a.count * n
  const view = new info.Ctor(bin.buffer, bin.byteOffset + byteOffset, total)
  return {
    array: info.Ctor.from(view),
    componentType: a.componentType,
    type: a.type,
    count: a.count,
    normalized: !!a.normalized,
    hasMinMax: a.min !== undefined
  }
}

// ---------- 顶点焊接 ----------
// 平面着色模型的相邻面顶点是重复拷贝，需按位置合并为共享顶点，
// 网格才能成为流形结构，Loop 细分与平滑法线才能正确生效。
function weldVertices(pos, nor, jnt, wgt, idx, precision = 1e6) {
  const n = pos.length / 3
  const map = new Map()
  const remap = new Int32Array(n)
  const oPos = []
  const oNor = []
  const oJnt = []
  const oWgt = []
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3],
      y = pos[v * 3 + 1],
      z = pos[v * 3 + 2]
    const key = Math.round(x * precision) + '_' + Math.round(y * precision) + '_' + Math.round(z * precision)
    let m = map.get(key)
    if (m === undefined) {
      m = oPos.length / 3
      map.set(key, m)
      oPos.push(x, y, z)
      oNor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2])
      oJnt.push(jnt[v * 4], jnt[v * 4 + 1], jnt[v * 4 + 2], jnt[v * 4 + 3])
      oWgt.push(wgt[v * 4], wgt[v * 4 + 1], wgt[v * 4 + 2], wgt[v * 4 + 3])
    }
    remap[v] = m
  }
  const oIdx = new idx.constructor(idx.length)
  for (let i = 0; i < idx.length; i++) oIdx[i] = remap[idx[i]]
  return {
    pos: Float32Array.from(oPos),
    nor: Float32Array.from(oNor),
    jnt: Uint16Array.from(oJnt),
    wgt: Float32Array.from(oWgt),
    idx: oIdx
  }
}

// ---------- Loop 细分（保留蒙皮权重，重算法线） ----------
function subdivideLoop(pos, nor, jnt, wgt, idx) {
  // 先焊接重复顶点，确保流形结构
  const w = weldVertices(pos, nor, jnt, wgt, idx)
  pos = w.pos
  nor = w.nor
  jnt = w.jnt
  wgt = w.wgt
  idx = w.idx
  const nV = pos.length / 3
  const nF = idx.length / 3
  const faces = []
  for (let f = 0; f < nF; f++) faces.push([idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]])

  const edgeMap = new Map()
  const edgeKey = (a, b) => (a < b ? a + '_' + b : b + '_' + a)
  const neighbors = Array.from({ length: nV }, () => new Set())

  for (const [a, b, c] of faces) {
    const e = [
      [a, b, c],
      [b, c, a],
      [c, a, b]
    ]
    for (const [x, y, opp] of e) {
      const k = edgeKey(x, y)
      let e2 = edgeMap.get(k)
      if (!e2) {
        e2 = { a: x, b: y, opp: [] }
        edgeMap.set(k, e2)
      }
      e2.opp.push(opp)
      neighbors[x].add(y)
      neighbors[y].add(x)
    }
  }

  const isBoundary = new Array(nV).fill(false)
  for (const e of edgeMap.values()) {
    if (e.opp.length === 1) {
      isBoundary[e.a] = true
      isBoundary[e.b] = true
    }
  }

  const beta = (nv) => (1 / nv) * (5 / 8 - Math.pow(3 / 8 + 0.25 * Math.cos((2 * Math.PI) / nv), 2))

  // 新顶点位置：先复制旧顶点
  const newPos = Array.from(pos)
  // 更新旧顶点位置
  for (let v = 0; v < nV; v++) {
    if (isBoundary[v]) {
      const bn = []
      for (const nb of neighbors[v]) {
        const e = edgeMap.get(edgeKey(v, nb))
        if (e && e.opp.length === 1) bn.push(nb)
      }
      if (bn.length >= 2) {
        newPos[v * 3] = pos[v * 3] * (6 / 8) + (pos[bn[0] * 3] + pos[bn[1] * 3]) * (1 / 8)
        newPos[v * 3 + 1] = pos[v * 3 + 1] * (6 / 8) + (pos[bn[0] * 3 + 1] + pos[bn[1] * 3 + 1]) * (1 / 8)
        newPos[v * 3 + 2] = pos[v * 3 + 2] * (6 / 8) + (pos[bn[0] * 3 + 2] + pos[bn[1] * 3 + 2]) * (1 / 8)
      }
    } else {
      const nb = [...neighbors[v]]
      const nv = nb.length
      const b = beta(nv)
      let sx = 0,
        sy = 0,
        sz = 0
      for (const u of nb) {
        sx += pos[u * 3]
        sy += pos[u * 3 + 1]
        sz += pos[u * 3 + 2]
      }
      newPos[v * 3] = pos[v * 3] * (1 - nv * b) + sx * b
      newPos[v * 3 + 1] = pos[v * 3 + 1] * (1 - nv * b) + sy * b
      newPos[v * 3 + 2] = pos[v * 3 + 2] * (1 - nv * b) + sz * b
    }
  }

  // 旧顶点的骨骼权重保持不变
  const newJoints = []
  const newWeights = []
  for (let v = 0; v < nV; v++) {
    newJoints.push(jnt[v * 4], jnt[v * 4 + 1], jnt[v * 4 + 2], jnt[v * 4 + 3])
    newWeights.push(wgt[v * 4], wgt[v * 4 + 1], wgt[v * 4 + 2], wgt[v * 4 + 3])
  }

  // 边中点新顶点
  const edgeNewIndex = new Map()
  for (const [k, e] of edgeMap) {
    const id = nV + edgeNewIndex.size
    edgeNewIndex.set(k, id)
    const { a, b, opp } = e
    let px, py, pz
    if (opp.length >= 2) {
      const c = opp[0]
      const d = opp[1]
      px = (pos[a * 3] + pos[b * 3]) * (3 / 8) + (pos[c * 3] + pos[d * 3]) * (1 / 8)
      py = (pos[a * 3 + 1] + pos[b * 3 + 1]) * (3 / 8) + (pos[c * 3 + 1] + pos[d * 3 + 1]) * (1 / 8)
      pz = (pos[a * 3 + 2] + pos[b * 3 + 2]) * (3 / 8) + (pos[c * 3 + 2] + pos[d * 3 + 2]) * (1 / 8)
    } else {
      px = (pos[a * 3] + pos[b * 3]) / 2
      py = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2
      pz = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2
    }
    newPos.push(px, py, pz)
    // 合并两端骨骼影响：同关节权重相加，取权重最高的 4 个并归一化
    const m = new Map()
    const add = (j, w) => {
      if (w > 0) m.set(j, (m.get(j) || 0) + w)
    }
    for (let k2 = 0; k2 < 4; k2++) {
      add(jnt[a * 4 + k2], wgt[a * 4 + k2])
      add(jnt[b * 4 + k2], wgt[b * 4 + k2])
    }
    const arr = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4)
    let sum = 0
    arr.forEach((x) => (sum += x[1]))
    const j4 = [0, 0, 0, 0]
    const w4 = [0, 0, 0, 0]
    arr.forEach((x, i) => {
      j4[i] = x[0]
      w4[i] = sum > 0 ? x[1] / sum : 0
    })
    newJoints.push(...j4)
    newWeights.push(...w4)
  }

  const nVnew = nV + edgeMap.size
  // 新面：每个原三角面 → 4 个
  const newIdx = []
  for (const [a, b, c] of faces) {
    const e01 = edgeNewIndex.get(edgeKey(a, b))
    const e12 = edgeNewIndex.get(edgeKey(b, c))
    const e20 = edgeNewIndex.get(edgeKey(c, a))
    newIdx.push(a, e01, e20, b, e12, e01, c, e20, e12, e01, e12, e20)
  }

  // 重算面积加权平滑法线
  const nx = new Float32Array(nVnew * 3)
  for (let i = 0; i < newIdx.length; i += 3) {
    const i0 = newIdx[i]
    const i1 = newIdx[i + 1]
    const i2 = newIdx[i + 2]
    const ax = newPos[i0 * 3],
      ay = newPos[i0 * 3 + 1],
      az = newPos[i0 * 3 + 2]
    const bx = newPos[i1 * 3],
      by = newPos[i1 * 3 + 1],
      bz = newPos[i1 * 3 + 2]
    const cx = newPos[i2 * 3],
      cy = newPos[i2 * 3 + 1],
      cz = newPos[i2 * 3 + 2]
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az
    const vx = cx - ax,
      vy = cy - ay,
      vz = cz - az
    const nxn = uy * vz - uz * vy
    const nyn = uz * vx - ux * vz
    const nzn = ux * vy - uy * vx
    nx[i0 * 3] += nxn
    nx[i0 * 3 + 1] += nyn
    nx[i0 * 3 + 2] += nzn
    nx[i1 * 3] += nxn
    nx[i1 * 3 + 1] += nyn
    nx[i1 * 3 + 2] += nzn
    nx[i2 * 3] += nxn
    nx[i2 * 3 + 1] += nyn
    nx[i2 * 3 + 2] += nzn
  }
  for (let v = 0; v < nVnew; v++) {
    const x = nx[v * 3],
      y = nx[v * 3 + 1],
      z = nx[v * 3 + 2]
    const l = Math.hypot(x, y, z) || 1
    nx[v * 3] = x / l
    nx[v * 3 + 1] = y / l
    nx[v * 3 + 2] = z / l
  }

  return {
    positions: Float32Array.from(newPos),
    normals: nx,
    joints: Uint16Array.from(newJoints),
    weights: Float32Array.from(newWeights),
    indices: nVnew > 65535 ? Uint32Array.from(newIdx) : Uint16Array.from(newIdx)
  }
}

// ---------- 主流程 ----------
function main() {
  if (!existsSync(FOX_GLB)) throw new Error('找不到模型文件: ' + FOX_GLB)

  // 1. 备份原始
  const originalBackup = join(ART_DIR, 'animal-fox-original.glb')
  copyFileSync(FOX_GLB, originalBackup)

  const { json, bin } = readGlb(FOX_GLB)
  const origTris = countTriangles(json)
  const origAnims = json.animations.length

  // 2. 删除重复动画（保留短名集合，移除 AnimalArmature| 前缀副本）
  json.animations = json.animations.filter((a) => !a.name.startsWith('AnimalArmature|'))

  // 3. 细分 Fox 网格的所有 primitive
  const mesh = json.meshes.find((m) => m.name === 'Fox')
  if (!mesh) throw new Error('未找到 Fox 网格')
  const newGeom = {} // oldAccessorIndex -> 新数据
  let newTris = 0
  let newVerts = 0
  for (const prim of mesh.primitives) {
    const pos = readAccessor(json, bin, prim.attributes.POSITION)
    const nor = readAccessor(json, bin, prim.attributes.NORMAL)
    const jnt = readAccessor(json, bin, prim.attributes.JOINTS_0)
    const wgt = readAccessor(json, bin, prim.attributes.WEIGHTS_0)
    const ind = readAccessor(json, bin, prim.indices)
    const sub = subdivideLoop(pos.array, nor.array, jnt.array, wgt.array, ind.array)
    newGeom[prim.attributes.POSITION] = { array: sub.positions, componentType: 5126, type: 'VEC3', count: sub.positions.length / 3 }
    newGeom[prim.attributes.NORMAL] = { array: sub.normals, componentType: 5126, type: 'VEC3', count: sub.normals.length / 3 }
    newGeom[prim.attributes.JOINTS_0] = { array: sub.joints, componentType: 5123, type: 'VEC4', count: sub.joints.length / 4 }
    newGeom[prim.attributes.WEIGHTS_0] = { array: sub.weights, componentType: 5126, type: 'VEC4', count: sub.weights.length / 4 }
    newGeom[prim.indices] = {
      array: sub.indices,
      componentType: sub.indices instanceof Uint32Array ? 5125 : 5123,
      type: 'SCALAR',
      count: sub.indices.length
    }
    newTris += sub.indices.length / 3
    newVerts += sub.positions.length / 3
  }

  // 4. 修正材质 PBR 参数
  for (const m of json.materials) {
    const pbr = m.pbrMetallicRoughness || (m.pbrMetallicRoughness = {})
    pbr.metallicFactor = 0
    const nm = (m.name || '').toLowerCase()
    if (nm.includes('eye')) pbr.roughnessFactor = 0.42
    else pbr.roughnessFactor = 0.72
  }

  // 5. 收集仍被引用的 accessor，重排 buffer
  const usedAcc = new Set()
  for (const m of json.meshes) {
    for (const p of m.primitives) {
      for (const k in p.attributes) usedAcc.add(p.attributes[k])
      if (p.indices != null) usedAcc.add(p.indices)
    }
  }
  for (const s of json.skins) {
    if (s.inverseBindMatrices != null) usedAcc.add(s.inverseBindMatrices)
  }
  for (const a of json.animations) {
    for (const s of a.samplers) {
      usedAcc.add(s.input)
      usedAcc.add(s.output)
    }
  }

  const oldToNew = new Array(json.accessors.length).fill(-1)
  const keptList = []
  json.accessors.forEach((a, i) => {
    if (usedAcc.has(i)) {
      oldToNew[i] = keptList.length
      keptList.push(i)
    }
  })

  const newBufferViews = []
  const newAccessors = []
  const chunks = []
  let offset = 0
  for (let ni = 0; ni < keptList.length; ni++) {
    const oi = keptList[ni]
    const oa = json.accessors[oi]
    let data
    let count = oa.count
    let componentType = oa.componentType
    let type = oa.type
    let computeMinMax = false
    if (newGeom[oi]) {
      data = newGeom[oi].array
      count = newGeom[oi].count
      componentType = newGeom[oi].componentType
      type = newGeom[oi].type
      if (oa.min !== undefined) computeMinMax = true
    } else {
      data = readAccessor(json, bin, oi).array
    }
    // 4 字节对齐
    const pad = (4 - (offset % 4)) % 4
    if (pad) {
      chunks.push(Buffer.alloc(pad))
      offset += pad
    }
    const bvIndex = newBufferViews.length
    newBufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.byteLength })
    const acc = { bufferView: bvIndex, componentType, count, type }
    if (oa.normalized) acc.normalized = true
    if (oa.min) acc.min = oa.min
    if (oa.max) acc.max = oa.max
    if (computeMinMax) {
      const mn = [Infinity, Infinity, Infinity]
      const mx = [-Infinity, -Infinity, -Infinity]
      for (let v = 0; v < data.length; v += 3) {
        for (let k = 0; k < 3; k++) {
          if (data[v + k] < mn[k]) mn[k] = data[v + k]
          if (data[v + k] > mx[k]) mx[k] = data[v + k]
        }
      }
      acc.min = mn
      acc.max = mx
    }
    chunks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength))
    offset += data.byteLength
    newAccessors.push(acc)
  }
  const newBin = Buffer.concat(chunks)

  // 6. 重写引用
  for (const m of json.meshes) {
    for (const p of m.primitives) {
      for (const k in p.attributes) p.attributes[k] = oldToNew[p.attributes[k]]
      if (p.indices != null) p.indices = oldToNew[p.indices]
    }
  }
  for (const s of json.skins) {
    if (s.inverseBindMatrices != null) s.inverseBindMatrices = oldToNew[s.inverseBindMatrices]
  }
  for (const a of json.animations) {
    for (const s of a.samplers) {
      s.input = oldToNew[s.input]
      s.output = oldToNew[s.output]
    }
  }
  // 材质贴图若有引用也重写（本模型无贴图，保留通用处理）
  for (const t of json.textures || []) {
    if (t.source != null) t.source = oldToNew[t.source]
  }

  json.accessors = newAccessors
  json.bufferViews = newBufferViews
  json.buffers = [{ byteLength: newBin.length }]
  if (json.extensionsUsed) json.extensionsUsed = json.extensionsUsed.filter((e) => e !== 'KHR_draco_mesh_compression' && e !== 'EXT_meshopt_compression')
  if (json.extensionsRequired && json.extensionsRequired.length === 0) delete json.extensionsRequired

  // 7. 写出 GLB（运行时资产原地替换 + 交付副本）
  writeGlb(json, newBin, FOX_GLB)
  writeGlb(json, newBin, join(ART_DIR, 'animal-fox-optimized.glb'))

  // 8. 写出 unpacked glTF（可编辑源文件）
  const gltf = JSON.parse(JSON.stringify(json))
  gltf.buffers = [{ uri: 'animal-fox-optimized.bin', byteLength: newBin.length }]
  writeFileSync(join(ART_DIR, 'animal-fox-optimized.gltf'), JSON.stringify(gltf, null, 2))
  writeFileSync(join(ART_DIR, 'animal-fox-optimized.bin'), newBin)

  const kb = (p) => (require_size(p) / 1024).toFixed(1)
  console.log('小狐狸模型优化完成')
  console.log(`  三角面：${origTris} → ${newTris}（×${(newTris / origTris).toFixed(2)}）`)
  console.log(`  顶点：  ${newVerts}（细分后）`)
  console.log(`  动画：  ${origAnims} → ${json.animations.length}（去除 ${origAnims - json.animations.length} 段重复）`)
  console.log(`  材质：  ${json.materials.length}（metallic→0, roughness→哑光）`)
  console.log(`  体积：  原始 ${kb(originalBackup)} KB → 优化后 ${kb(FOX_GLB)} KB`)
  console.log(`  输出：  ${FOX_GLB}`)
  console.log(`  交付：  ${ART_DIR}`)
}

function countTriangles(json) {
  let tri = 0
  for (const m of json.meshes) {
    for (const p of m.primitives) {
      if (p.indices != null) tri += json.accessors[p.indices].count / 3
      else tri += json.accessors[p.attributes.POSITION].count / 3
    }
  }
  return Math.round(tri)
}

function require_size(p) {
  return statSync(p).size
}

main()
