import { create } from 'zustand'
import {
  type GfontMetadata,
  type GlyphRecord,
  type ZipEntry,
  parseGfontMetadata,
  parseGlyphFromZip,
  buildCharCodeToEntryMap,
} from './gfont-parser'

// Segment colors for different parts of strokes (down to up)
export interface SegmentColors {
  colors: string[]
  defaultColor: string
}

export interface LoadedFont {
  id: string
  metadata: GfontMetadata
  buffer: ArrayBuffer
  charCodeToEntry: Map<number, number>
  glyphCache: Map<number, GlyphRecord>
  modifiedGlyphs: Map<number, GlyphRecord>
}

export interface AnimationState {
  isPlaying: boolean
  currentPointIndex: number
  speed: number // points per frame
}

interface GfontStore {
  // Fonts
  fonts: Map<string, LoadedFont>
  activeFontId: string | null
  
  // Animation
  animation: AnimationState
  
  // Segment colors
  segmentColors: SegmentColors
  
  // LRU cache config
  maxCacheSize: number
  cacheOrder: string[] // font id + char code for LRU tracking
  
  // Actions
  loadFont: (file: File) => Promise<string>
  removeFont: (id: string) => void
  setActiveFont: (id: string | null) => void
  
  // Glyph loading (on-demand)
  getGlyph: (fontId: string, charCode: number) => GlyphRecord | null
  loadGlyph: (fontId: string, charCode: number) => GlyphRecord | null
  
  // Glyph editing
  updateGlyph: (fontId: string, charCode: number, glyph: GlyphRecord) => void
  resetGlyph: (fontId: string, charCode: number) => void
  
  // Animation controls
  setAnimationPlaying: (playing: boolean) => void
  setAnimationSpeed: (speed: number) => void
  setAnimationPointIndex: (index: number) => void
  resetAnimation: () => void
  
  // Colors
  setSegmentColors: (colors: SegmentColors) => void
  
  // Get active font helper
  getActiveFont: () => LoadedFont | null
}

// LRU cache helper
function updateLRU(cacheOrder: string[], key: string, maxSize: number): string[] {
  const index = cacheOrder.indexOf(key)
  if (index > -1) {
    cacheOrder.splice(index, 1)
  }
  cacheOrder.push(key)
  
  // Evict old entries if over limit
  while (cacheOrder.length > maxSize) {
    cacheOrder.shift()
  }
  
  return cacheOrder
}

export const useGfontStore = create<GfontStore>((set, get) => ({
  fonts: new Map(),
  activeFontId: null,
  
  animation: {
    isPlaying: false,
    currentPointIndex: 0,
    speed: 2,
  },
  
  segmentColors: {
    colors: [
      '#ef4444', // red - start/down
      '#f97316', // orange
      '#eab308', // yellow
      '#22c55e', // green
      '#3b82f6', // blue
      '#8b5cf6', // violet - end/up
    ],
    defaultColor: '#000000',
  },
  
  maxCacheSize: 500,
  cacheOrder: [],
  
  loadFont: async (file: File) => {
    const buffer = await file.arrayBuffer()
    const metadata = parseGfontMetadata(buffer, file.name)
    const id = `${file.name}-${Date.now()}`
    
    const charCodeToEntry = buildCharCodeToEntryMap(metadata.zipEntries)
    
    // Pre-populate cache with preview glyphs
    const glyphCache = new Map<number, GlyphRecord>()
    for (const glyph of metadata.previewGlyphs) {
      glyphCache.set(glyph.charCode, glyph)
    }
    
    const font: LoadedFont = {
      id,
      metadata,
      buffer,
      charCodeToEntry,
      glyphCache,
      modifiedGlyphs: new Map(),
    }
    
    set((state) => {
      const fonts = new Map(state.fonts)
      fonts.set(id, font)
      return {
        fonts,
        activeFontId: state.activeFontId ?? id,
      }
    })
    
    return id
  },
  
  removeFont: (id: string) => {
    set((state) => {
      const fonts = new Map(state.fonts)
      fonts.delete(id)
      
      // Clear cache entries for this font
      const cacheOrder = state.cacheOrder.filter((key) => !key.startsWith(`${id}:`))
      
      return {
        fonts,
        activeFontId: state.activeFontId === id 
          ? (fonts.keys().next().value ?? null) 
          : state.activeFontId,
        cacheOrder,
      }
    })
  },
  
  setActiveFont: (id: string | null) => {
    set({ activeFontId: id, animation: { ...get().animation, currentPointIndex: 0 } })
  },
  
  getGlyph: (fontId: string, charCode: number) => {
    const font = get().fonts.get(fontId)
    if (!font) return null
    
    // Check modified glyphs first
    if (font.modifiedGlyphs.has(charCode)) {
      return font.modifiedGlyphs.get(charCode)!
    }
    
    // Check cache
    if (font.glyphCache.has(charCode)) {
      return font.glyphCache.get(charCode)!
    }
    
    return null
  },
  
  loadGlyph: (fontId: string, charCode: number) => {
    const state = get()
    const font = state.fonts.get(fontId)
    if (!font) return null
    
    // Check modified glyphs first
    if (font.modifiedGlyphs.has(charCode)) {
      return font.modifiedGlyphs.get(charCode)!
    }
    
    // Check cache
    if (font.glyphCache.has(charCode)) {
      // Update LRU
      const cacheKey = `${fontId}:${charCode}`
      set({ cacheOrder: updateLRU([...state.cacheOrder], cacheKey, state.maxCacheSize) })
      return font.glyphCache.get(charCode)!
    }
    
    // Load from ZIP
    const entryIndex = font.charCodeToEntry.get(charCode)
    if (entryIndex === undefined) return null
    
    const entry = font.metadata.zipEntries[entryIndex]
    if (!entry) return null
    
    try {
      const zipBytes = new Uint8Array(font.buffer).slice(font.metadata.zipStartOffset)
      const glyph = parseGlyphFromZip(zipBytes, entry)
      
      // Update cache
      const cacheKey = `${fontId}:${charCode}`
      const newCacheOrder = updateLRU([...state.cacheOrder], cacheKey, state.maxCacheSize)
      
      // Evict old glyphs from caches
      const keysToKeep = new Set(newCacheOrder)
      
      set((s) => {
        const fonts = new Map(s.fonts)
        const updatedFont = fonts.get(fontId)
        if (updatedFont) {
          updatedFont.glyphCache.set(charCode, glyph)
          
          // Evict old entries
          for (const [code] of updatedFont.glyphCache) {
            const key = `${fontId}:${code}`
            if (!keysToKeep.has(key) && !font.modifiedGlyphs.has(code)) {
              // Don't evict preview glyphs
              const isPreview = font.metadata.previewGlyphs.some(g => g.charCode === code)
              if (!isPreview) {
                updatedFont.glyphCache.delete(code)
              }
            }
          }
        }
        return { fonts, cacheOrder: newCacheOrder }
      })
      
      return glyph
    } catch (e) {
      console.error(`Failed to load glyph ${charCode}:`, e)
      return null
    }
  },
  
  updateGlyph: (fontId: string, charCode: number, glyph: GlyphRecord) => {
    set((state) => {
      const fonts = new Map(state.fonts)
      const font = fonts.get(fontId)
      if (font) {
        font.modifiedGlyphs.set(charCode, glyph)
      }
      return { fonts }
    })
  },
  
  resetGlyph: (fontId: string, charCode: number) => {
    set((state) => {
      const fonts = new Map(state.fonts)
      const font = fonts.get(fontId)
      if (font) {
        font.modifiedGlyphs.delete(charCode)
      }
      return { fonts }
    })
  },
  
  setAnimationPlaying: (playing: boolean) => {
    set((state) => ({
      animation: { ...state.animation, isPlaying: playing },
    }))
  },
  
  setAnimationSpeed: (speed: number) => {
    set((state) => ({
      animation: { ...state.animation, speed: Math.max(0.5, Math.min(20, speed)) },
    }))
  },
  
  setAnimationPointIndex: (index: number) => {
    set((state) => ({
      animation: { ...state.animation, currentPointIndex: Math.max(0, index) },
    }))
  },
  
  resetAnimation: () => {
    set((state) => ({
      animation: { ...state.animation, currentPointIndex: 0, isPlaying: false },
    }))
  },
  
  setSegmentColors: (colors: SegmentColors) => {
    set({ segmentColors: colors })
  },
  
  getActiveFont: () => {
    const state = get()
    if (!state.activeFontId) return null
    return state.fonts.get(state.activeFontId) ?? null
  },
}))
