import type { BabyAPI } from '@shared/types'

declare global {
  interface Window {
    babyAPI?: BabyAPI
  }
}

export {}
