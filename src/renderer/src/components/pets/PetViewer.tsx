import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { getSpecies, stageIndexOf } from '../../lib/pets/catalog'
import { petModelUrl } from '../../lib/pets/modelUrl'
import { reportResourceFailure } from '../../lib/monitor/resourceFailure'

interface PetViewerProps {
  speciesId: string
  exp: number
  className?: string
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
export default function PetViewer({ speciesId, exp, className }: PetViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const [failed, setFailed] = useState(false)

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
    const clock = new THREE.Clock()

    const cleanup = () => {
      disposed = true
      cancelAnimationFrame(frameId)
      if (mixer) mixer.stopAllAction()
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
              m.needsUpdate = true
            })
          })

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
          // 按模型实际大小自动取景：小幼苗与大植株都能完整、好看地显示
          const maxDim = Math.max(size.x, size.y, size.z) || 1
          const targetY = size.y * 0.45
          const dist = maxDim * 1.7
          camera.position.set(0, targetY + dist * 0.3, dist)
          camera.lookAt(0, targetY, 0)
          camera.aspect = (mount.clientWidth || 280) / (mount.clientHeight || 280)
          camera.updateProjectionMatrix()

          // 宠物播放阶段解锁的动画。
          // 不同模型动画命名不一致（部分没有 dance），按语义兜底：
          // 先精确匹配目标，再退到 idle；walk/dance 阶段若没有对应片段，也回落到 idle，
          // 避免兜底取到 Attack/Death 等动作帧导致姿态怪异。
          if (species.kind === 'pet' && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model)
            const want = (stage.animation ?? 'idle').toLowerCase()
            const names = gltf.animations.map((a) => a.name.toLowerCase())
            const find = (kw: string) => gltf.animations[names.findIndex((n) => n.includes(kw))]
            let clip =
              gltf.animations.find((a) => a.name.toLowerCase().includes(want)) ??
              find('idle') ??
              gltf.animations[0]
            if (want === 'dance') clip = find('idle') ?? clip
            if (clip) mixer.clipAction(clip).play()
          }

          const animate = () => {
            if (disposed) return
            frameId = requestAnimationFrame(animate)
            const delta = clock.getDelta()
            if (mixer) mixer.update(delta)
            if (species.kind === 'plant') pivot.rotation.y += 0.004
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
