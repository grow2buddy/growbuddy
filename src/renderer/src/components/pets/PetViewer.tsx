import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { CareAction } from '@shared/types'
import { getSpecies, stageIndexOf } from '../../lib/pets/catalog'
import { petModelUrl } from '../../lib/pets/modelUrl'
import { reportResourceFailure } from '../../lib/monitor/resourceFailure'

interface PetViewerProps {
  speciesId: string
  exp: number
  className?: string
  /** 照顾动作触发信号：nonce 变化时播放对应反馈动画，播完回到待机循环 */
  careTrigger?: { action: CareAction; nonce: number } | null
}

/**
 * 养成物 3D 展示：加载 catalog 中指定阶段的 GLB 模型。
 * - 植物：单文件含多个阶段子对象，按 meshNames 显隐当前阶段，并慢速自转。
 * - 宠物：单模型，按阶段缩放并播放解锁的动画（idle/walk/dance）。
 * - 模型缺失或 three 初始化失败时降级为大字号 emoji。
 *
 * 渲染美化：
 * - RoomEnvironment 环境贴图提供柔和漫反射，避免纯色平光导致的“塑料方块感”；
 * - 主光投射柔和阴影，地面铺一层半透明投影，让模型有落地感；
 * - 遍历材质统一抬高一点粗糙度、关闭金属感，并适度提亮贴图。
 */
export default function PetViewer({ speciesId, exp, className, careTrigger }: PetViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const [failed, setFailed] = useState(false)
  // 动画控制桥接：模型异步加载完成后挂载 api；careTrigger 在加载前到达时暂存，加载后立即补播
  const apiRef = useRef<{ playCare: (a: CareAction) => void } | null>(null)
  const pendingCareRef = useRef<CareAction | null>(null)

  const species = getSpecies(speciesId)
  const stageIndex = species ? stageIndexOf(species, exp) : 0
  const stage = species?.stages[stageIndex]

  useEffect(() => {
    const mount = mountRef.current
    if (!mount || !species || !stage) return

    let disposed = false
    let renderer: THREE.WebGLRenderer | null = null
    let mixer: THREE.AnimationMixer | null = null
    let model: THREE.Object3D | null = null
    let frameId = 0
    let rotateTimer: ReturnType<typeof setTimeout> | null = null
    let baseY = 0
    const clock = new THREE.Clock()

    const cleanup = () => {
      disposed = true
      cancelAnimationFrame(frameId)
      if (rotateTimer) clearTimeout(rotateTimer)
      if (mixer) mixer.stopAllAction()
      apiRef.current = null
      if (renderer) {
        renderer.dispose()
        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement)
        }
      }
      if (model) {
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh
          if (mesh.geometry) mesh.geometry.dispose()
          const mat = mesh.material
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
          else if (mat) (mat as THREE.Material).dispose()
        })
      }
    }

    try {
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
      camera.position.set(0, 1.2, 3.2)
      camera.lookAt(0, 0.6, 0)

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      const w = mount.clientWidth || 280
      const h = mount.clientHeight || 280
      renderer.setSize(w, h)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      mount.appendChild(renderer.domElement)

      // 柔和室内环境光，替代原来只有三盏直射光的平光
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = envTexture
      pmrem.dispose()

      // 环境补光（保持整体明亮，偏暖）
      const ambient = new THREE.AmbientLight(0xfff6ec, 0.55)
      scene.add(ambient)

      // 主光：带柔和阴影，从右上前方打下
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.6)
      keyLight.position.set(3, 5, 4)
      keyLight.castShadow = true
      keyLight.shadow.mapSize.set(1024, 1024)
      keyLight.shadow.radius = 6
      keyLight.shadow.bias = -0.0005
      keyLight.shadow.camera.near = 0.5
      keyLight.shadow.camera.far = 20
      keyLight.shadow.camera.left = -4
      keyLight.shadow.camera.right = 4
      keyLight.shadow.camera.top = 4
      keyLight.shadow.camera.bottom = -4
      scene.add(keyLight)

      // 冷色补光，提亮暗部
      const fillLight = new THREE.DirectionalLight(0xdde9ff, 0.6)
      fillLight.position.set(-4, 2, -3)
      scene.add(fillLight)

      // 地面：仅用于承接阴影，透明不可见
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.ShadowMaterial({ opacity: 0.18, transparent: true })
      )
      ground.rotation.x = -Math.PI / 2
      ground.position.y = 0
      ground.receiveShadow = true
      scene.add(ground)

      const url = petModelUrl(stage.model)
      const loader = new GLTFLoader()

      loader.load(
        url,
        (gltf) => {
          if (disposed) return
          model = gltf.scene

          // 剥离模型自带的道具/装备节点（如兔子手里的胡萝卜），只保留主体。
          // 先收集匹配节点，遍历结束后再统一移除，避免遍历中途改树导致子节点悬空。
          const discard = stage.discardMeshNames ?? []
          if (discard.length > 0) {
            const matched: THREE.Object3D[] = []
            model.traverse((obj) => {
              if (!obj) return
              if (obj.name && discard.some((d) => obj.name === d || obj.name.toLowerCase().includes(d.toLowerCase()))) {
                matched.push(obj)
              }
            })
            matched.forEach((obj) => obj.parent?.remove(obj))
          }

          // 植物多阶段单文件：只切换「阶段网格」的显隐。
          // 注意：各阶段网格通常挂在一个同名父节点（如 cabbage-crop-stages）下，
          // 若把父节点也设为不可见，整棵子树都会被隐藏，因此只处理名称含 _stageN 的节点。
          if (stage.meshNames && stage.meshNames.length > 0) {
            const targets = stage.meshNames
            const names: string[] = []
            let matched = false
            model.traverse((obj) => {
              if (!obj.name) return
              names.push(obj.name)
              if (!/_stage\d+$/i.test(obj.name)) return
              const hit = targets.some((t) => obj.name === t || obj.name.endsWith(t))
              obj.visible = hit
              if (hit) matched = true
            })
            if (!matched) {
              console.warn('[PetViewer] 未匹配到阶段子网格，回退显示整个模型。实际节点：', names)
              model.traverse((obj) => {
                obj.visible = true
              })
            }
          }

          // 材质美化：统一偏哑光、提亮色彩，开启阴影投射
          model.traverse((obj) => {
            const mesh = obj as THREE.Mesh
            if (!mesh.isMesh) return
            mesh.castShadow = true
            mesh.receiveShadow = true
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            mats.forEach((mat) => {
              const m = mat as THREE.MeshStandardMaterial
              if (!m) return
              // Cube Pets / 作物贴图本身饱和度一般，轻微提高环境反射与粗糙度观感
              m.roughness = Math.min(1, Math.max(0.55, (m.roughness ?? 0.8) * 0.9 + 0.1))
              m.metalness = 0
              if (m.map) {
                m.map.colorSpace = THREE.SRGBColorSpace
                m.map.needsUpdate = true
              }
              m.envMapIntensity = 0.7
              // 成长阶段毛色渐变：按材质名覆盖 baseColor（sRGB→linear，与 GLTFLoader 原色处理一致）
              const tints = stage.materialTints
              if (tints && m.name && tints[m.name]) {
                const [r, g, b] = tints[m.name]
                m.color.setRGB(r, g, b).convertSRGBToLinear()
              }
              m.needsUpdate = true
            })
          })

          // 成长阶段体型比例：按骨骼节点名设置 scale。
          // 取景前先应用一次，使包围盒与相机距离按变形后的体型计算；
          // 后续 animate 每帧在 mixer.update 后再强制一次，避免动画的 scale 轨道覆盖。
          const boneTargets: Array<{ obj: THREE.Object3D; x: number; y: number; z: number }> = []
          if (stage.boneScales) {
            for (const [name, [x, y, z]] of Object.entries(stage.boneScales)) {
              const obj = model.getObjectByName(name)
              if (obj) {
                obj.scale.set(x, y, z)
                boneTargets.push({ obj, x, y, z })
              }
            }
          }

          const scale = stage.scale ?? 1
          model.scale.setScalar(scale)
          if (stage.rootRotationY) model.rotation.y = stage.rootRotationY
          // 用 pivot 包一层：自转围绕视觉中心，避免偏心晃动
          const pivot = new THREE.Group()
          pivot.add(model)
          scene.add(pivot)
          pivot.updateMatrixWorld(true)

          // 统计「可见网格」的世界坐标包围盒，用于落地与自动取景。
          // 注意：蒙皮（骨骼绑定）模型的几何本地包围盒以骨骼为原点、往往退化为 0，
          // 不能用 geometry.boundingBox；必须走 setFromObject 读取变形后的世界坐标，
          // 否则会回退默认尺寸、取景距离过近，把躯干四肢裁出画面。
          model.updateMatrixWorld(true)
          const box = new THREE.Box3()
          model.traverse((obj) => {
            const mesh = obj as THREE.Mesh
            if (!mesh.isMesh || !obj.visible) return
            const meshBox = new THREE.Box3().setFromObject(mesh)
            if (!meshBox.isEmpty()) box.union(meshBox)
          })

          const size = new THREE.Vector3(1, 1, 1)
          if (!box.isEmpty()) {
            const center = new THREE.Vector3()
            box.getCenter(center)
            box.getSize(size)
            model.position.x -= center.x
            model.position.z -= center.z
            model.position.y -= box.min.y
          }
          baseY = model.position.y
          // 按模型实际大小自动取景：小幼苗与大植株都能完整、好看地显示
          const maxDim = Math.max(size.x, size.y, size.z) || 1
          const targetY = size.y * 0.45
          const dist = maxDim * 1.7
          camera.position.set(0, targetY + dist * 0.3, dist)
          camera.lookAt(0, targetY, 0)
          camera.aspect = (mount.clientWidth || 280) / (mount.clientHeight || 280)
          camera.updateProjectionMatrix()

          // 宠物动画系统：
          // 1) 待机轮换：stage.idleAnimations 命中的片段之间随机 crossFade 切换，告别"单一动作"；
          // 2) 照顾反馈：stage.careAnimations 映射 feed/water/play → 一次性动作，播完回待机；
          // 3) 幼年更可爱：轮换更频繁、活泼动作概率更高，并叠加轻微上下浮动。
          // 各模型命名不一致（带 AnimalArmature|/CharacterArmature| 前缀、部分缺片段），
          // 统一用「去前缀短名」匹配；缺失即跳过，绝不兜底到 Attack/Death 等怪异动作。
          if (species.kind === 'pet' && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model)
            const clips = gltf.animations
            const shortName = (n: string) => {
              const parts = n.split('|')
              return parts[parts.length - 1].trim().toLowerCase()
            }
            // 关键词匹配：短名全等 → 短名包含 → 原名包含；命中多个时随机取（实现 hitreact 左右随机等）
            const matchClips = (kw: string): THREE.AnimationClip[] => {
              const k = kw.toLowerCase()
              const exact = clips.filter((c) => shortName(c.name) === k)
              if (exact.length > 0) return exact
              const sub = clips.filter((c) => shortName(c.name).includes(k))
              if (sub.length > 0) return sub
              return clips.filter((c) => c.name.toLowerCase().includes(k))
            }
            const pickOne = (kw: string) => {
              const list = matchClips(kw)
              return list.length > 0 ? list[Math.floor(Math.random() * list.length)] : null
            }
            const pickMany = (kws: string[]) => {
              const out: THREE.AnimationClip[] = []
              const seen = new Set<string>()
              for (const kw of kws) {
                const c = pickOne(kw)
                if (c && !seen.has(c.name)) {
                  seen.add(c.name)
                  out.push(c)
                }
              }
              return out
            }
            // 持续循环的"待机/移动"类动作；其余视为一次性活泼动作（歪头 / 蹦跳 / 吃东西 等）
            const isLoopClip = (name: string) => /idle|walk|run|gallop/.test(shortName(name))

            const idleList = pickMany(stage.idleAnimations ?? [])
            let currentAction: THREE.AnimationAction | null = null

            const playClip = (clip: THREE.AnimationClip, loop: boolean) => {
              const action = mixer!.clipAction(clip)
              action.reset()
              action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, 1)
              action.clampWhenFinished = !loop
              if (currentAction) currentAction.crossFadeTo(action, 0.35, false)
              action.play()
              currentAction = action
              return action
            }

            const isBaby = stageIndex === 0

            const scheduleNext = () => {
              if (disposed) return
              const min = isBaby ? 3000 : 5000
              const max = isBaby ? 5500 : 8500
              rotateTimer = setTimeout(rotate, min + Math.random() * (max - min))
            }

            const playIdle = () => {
              const loopCands = idleList.filter((c) => isLoopClip(c.name))
              const pool = loopCands.length > 0 ? loopCands : idleList
              const curName = currentAction?.getClip().name
              const choices = pool.filter((c) => c.name !== curName)
              const next = (choices.length > 0 ? choices : pool)[
                Math.floor(Math.random() * (choices.length || pool.length))
              ]
              if (next) playClip(next, true)
            }

            const rotate = () => {
              if (disposed || !mixer || idleList.length === 0) return
              const onceCands = idleList.filter((c) => !isLoopClip(c.name))
              const useOnce = onceCands.length > 0 && Math.random() < (isBaby ? 0.45 : 0.3)
              if (useOnce) {
                const next = onceCands[Math.floor(Math.random() * onceCands.length)]
                const onceAction = playClip(next, false)
                const onFinish = (e: { action: THREE.AnimationAction }) => {
                  if (e.action !== onceAction) return
                  mixer!.removeEventListener('finished', onFinish)
                  if (disposed) return
                  playIdle()
                  scheduleNext()
                }
                mixer.addEventListener('finished', onFinish)
                return // 一次性动作播完再排下一次
              }
              playIdle()
              scheduleNext()
            }

            // 对外暴露：照顾动作触发的一次性反馈
            const playCare = (action: CareAction) => {
              if (disposed || !mixer) return
              const kw = stage.careAnimations?.[action]
              if (!kw) return
              const clip = pickOne(kw)
              if (!clip) return
              if (rotateTimer) {
                clearTimeout(rotateTimer)
                rotateTimer = null
              }
              const careAction = playClip(clip, false)
              const onFinish = (e: { action: THREE.AnimationAction }) => {
                if (e.action !== careAction) return
                mixer!.removeEventListener('finished', onFinish)
                if (disposed) return
                playIdle()
                scheduleNext()
              }
              mixer.addEventListener('finished', onFinish)
            }
            apiRef.current = { playCare }

            if (idleList.length > 0) {
              playIdle()
              scheduleNext()
            } else {
              // 兼容未配置 idleAnimations 的阶段：维持原单片段逻辑
              const want = (stage.animation ?? 'idle').toLowerCase()
              const find = (kw: string) =>
                clips[clips.map((a) => a.name.toLowerCase()).findIndex((n) => n.includes(kw))]
              let clip = pickOne(want) ?? find('idle') ?? clips[0]
              if (want === 'dance') clip = find('idle') ?? clip
              if (clip) playClip(clip, true)
            }

            // 模型加载前到达的照顾请求，加载完成后补播
            if (pendingCareRef.current) {
              const a = pendingCareRef.current
              pendingCareRef.current = null
              playCare(a)
            }
          }

          const animate = () => {
            if (disposed) return
            frameId = requestAnimationFrame(animate)
            const delta = clock.getDelta()
            if (mixer) mixer.update(delta)
            // 强制阶段骨骼比例（动画若写 scale 轨道会覆盖，此处每帧重设）
            for (const t of boneTargets) t.obj.scale.set(t.x, t.y, t.z)
            if (species.kind === 'plant') pivot.rotation.y += 0.004
            // 幼年宠物：轻微上下浮动，更灵动可爱（幅度很小，不与骨骼动画冲突）
            if (species.kind === 'pet' && stageIndex === 0 && model) {
              model.position.y = baseY + Math.sin(clock.getElapsedTime() * 2.4) * 0.012
            }
            renderer!.render(scene, camera)
          }
          animate()
        },
        undefined,
        (err) => {
          if (disposed) return
          const reason = err instanceof Error ? err.message : String(err)
          console.error('[PetViewer] 模型加载失败', speciesId, err)
          reportResourceFailure({
            kind: 'model',
            url,
            reason: `养成物模型加载失败：${reason}`
          })
          setFailed(true)
          cleanup()
        }
      )

      const onResize = () => {
        if (!renderer || !mount) return
        const w2 = mount.clientWidth || 280
        const h2 = mount.clientHeight || 280
        renderer.setSize(w2, h2)
        camera.aspect = w2 / h2
        camera.updateProjectionMatrix()
      }
      window.addEventListener('resize', onResize)
      return () => {
        window.removeEventListener('resize', onResize)
        cleanup()
      }
    } catch {
      setFailed(true)
      cleanup()
    }
  }, [speciesId, stageIndex, species, stage])

  // 照顾动作触发：nonce 变化时请求播放反馈动画；模型尚未加载完成则暂存，加载后补播
  useEffect(() => {
    if (!careTrigger) return
    if (apiRef.current) {
      apiRef.current.playCare(careTrigger.action)
    } else {
      pendingCareRef.current = careTrigger.action
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [careTrigger?.nonce])

  if (!species || !stage) {
    return <div className={`pet-viewer pet-viewer-fallback ${className ?? ''}`}>🐾</div>
  }
  if (failed) {
    return (
      <div className={`pet-viewer pet-viewer-fallback ${className ?? ''}`}>
        <span className="pet-fallback-emoji" aria-hidden="true">
          {stage.emoji}
        </span>
      </div>
    )
  }
  return <div ref={mountRef} className={`pet-viewer ${className ?? ''}`} />
}
