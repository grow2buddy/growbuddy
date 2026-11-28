import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { getSpecies, stageIndexOf } from '../../lib/pets/catalog'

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
      mount.appendChild(renderer.domElement)

      scene.add(new THREE.AmbientLight(0xffffff, 0.9))
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.1)
      keyLight.position.set(3, 5, 4)
      scene.add(keyLight)
      const fillLight = new THREE.DirectionalLight(0xffffff, 0.5)
      fillLight.position.set(-4, 2, -3)
      scene.add(fillLight)

      const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
      const url = `${base}/${stage.model.replace(/^\//, '')}`
      const loader = new GLTFLoader()

      loader.load(
        url,
        (gltf) => {
          if (disposed) return
          model = gltf.scene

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

          const scale = stage.scale ?? 1
          model.scale.setScalar(scale)
          // 用 pivot 包一层：自转围绕视觉中心，避免偏心晃动
          const pivot = new THREE.Group()
          pivot.add(model)
          scene.add(pivot)
          pivot.updateMatrixWorld(true)

          // 只统计「可见网格」的包围盒，用于落地与自动取景
          const box = new THREE.Box3()
          model.traverse((obj) => {
            const mesh = obj as THREE.Mesh
            if (!mesh.isMesh || !obj.visible) return
            if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
            const bb = mesh.geometry.boundingBox
            if (bb) box.union(bb.clone().applyMatrix4(mesh.matrixWorld))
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

          // 宠物播放阶段解锁的动画
          if (species.kind === 'pet' && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model)
            const want = (stage.animation ?? 'idle').toLowerCase()
            const clip =
              gltf.animations.find((a) => a.name.toLowerCase().includes(want)) ??
              gltf.animations[0]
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
        () => {
          if (disposed) return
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
