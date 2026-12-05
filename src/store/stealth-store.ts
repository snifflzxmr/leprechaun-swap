'use client'

import { create } from 'zustand'
import { readStealthChoice, writeStealthChoice } from '@/lib/stealth-choice'

type StealthState = {
  on: boolean
  ready: boolean
  hydrate: () => void
  setOn: (on: boolean) => void
}

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function torDefault(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-tor')
}

export const useStealthStore = create<StealthState>((set, get) => ({
  on: false,
  ready: false,
  hydrate: () => {
    if (get().ready) return
    const choice = readStealthChoice(browserStorage())
    set({ on: choice.explicit ? choice.on : torDefault(), ready: true })
  },
  setOn: on => {
    writeStealthChoice(browserStorage(), on)
    set({ on, ready: true })
  }
}))
