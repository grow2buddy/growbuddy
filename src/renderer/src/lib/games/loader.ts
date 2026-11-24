import type Phaser from 'phaser'
import type { GameCallbacks } from './types'

/** 按游戏 id 动态加载 Phaser 场景，避免把 Phaser 打进首屏包 */
export async function createGameScene(
  gameId: string,
  callbacks: GameCallbacks
): Promise<Phaser.Scene | null> {
  switch (gameId) {
    case '2048':
      return (await import('./scenes/game2048')).createScene(callbacks)
    case 'snake':
      return (await import('./scenes/snake')).createScene(callbacks)
    case 'gomoku':
      return (await import('./scenes/gomoku')).createScene(callbacks)
    case 'tetris':
      return (await import('./scenes/tetris')).createScene(callbacks)
    case 'sliding':
      return (await import('./scenes/sliding')).createScene(callbacks)
    case 'minesweeper':
      return (await import('./scenes/minesweeper')).createScene(callbacks)
    case 'memory':
      return (await import('./scenes/memory')).createScene(callbacks)
    default:
      return null
  }
}
