'use client'

import { useCallback, useEffect, useState } from 'react'
import { useGfontStore } from '@/lib/gfont-store'
import { GlyphCanvas } from './glyph-canvas'
import { AnimationControls } from './animation-controls'
import { ColorConfig } from './color-config'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RotateCcw, Pencil, Eye } from 'lucide-react'
import type { GlyphPoint, GlyphRecord } from '@/lib/gfont-parser'

export interface GlyphEditorProps {
  selectedChars: string[]
}

export function GlyphEditor({ selectedChars }: GlyphEditorProps) {
  const [activeCharIndex, setActiveCharIndex] = useState(0)
  const [editMode, setEditMode] = useState(false)
  const [segmentColoringEnabled, setSegmentColoringEnabled] = useState(true)
  
  const activeFontId = useGfontStore((s) => s.activeFontId)
  const loadGlyph = useGfontStore((s) => s.loadGlyph)
  const getGlyph = useGfontStore((s) => s.getGlyph)
  const updateGlyph = useGfontStore((s) => s.updateGlyph)
  const resetGlyph = useGfontStore((s) => s.resetGlyph)
  const fonts = useGfontStore((s) => s.fonts)
  const animation = useGfontStore((s) => s.animation)
  const segmentColors = useGfontStore((s) => s.segmentColors)
  const resetAnimation = useGfontStore((s) => s.resetAnimation)
  
  // Current glyph
  const activeChar = selectedChars[activeCharIndex] ?? null
  const activeCharCode = activeChar?.codePointAt(0) ?? null
  
  // Load glyph on-demand
  useEffect(() => {
    if (!activeFontId || activeCharCode === null) return
    
    // Try to load if not already cached
    if (!getGlyph(activeFontId, activeCharCode)) {
      loadGlyph(activeFontId, activeCharCode)
    }
  }, [activeFontId, activeCharCode, getGlyph, loadGlyph])
  
  const currentGlyph = activeFontId && activeCharCode !== null
    ? getGlyph(activeFontId, activeCharCode)
    : null
  
  // Check if glyph is modified
  const isModified = activeFontId && activeCharCode !== null
    ? fonts.get(activeFontId)?.modifiedGlyphs.has(activeCharCode) ?? false
    : false
  
  const handleTabChange = useCallback((index: number) => {
    setActiveCharIndex(index)
    resetAnimation()
  }, [resetAnimation])
  
  const handlePointsModified = useCallback((points: GlyphPoint[]) => {
    if (!activeFontId || activeCharCode === null) return
    
    const newGlyph: GlyphRecord = {
      charCode: activeCharCode,
      char: activeChar!,
      floats: points.flatMap((p) => [p.x, p.y]),
      ops: points.map((p) => p.op),
      points,
    }
    
    updateGlyph(activeFontId, activeCharCode, newGlyph)
  }, [activeFontId, activeCharCode, activeChar, updateGlyph])
  
  const handleResetGlyph = useCallback(() => {
    if (!activeFontId || activeCharCode === null) return
    resetGlyph(activeFontId, activeCharCode)
  }, [activeFontId, activeCharCode, resetGlyph])
  
  if (!activeFontId) {
    return (
      <Card className="flex-1">
        <CardContent className="flex items-center justify-center h-full min-h-[400px] text-muted-foreground">
          请先添加字体文件
        </CardContent>
      </Card>
    )
  }
  
  if (selectedChars.length === 0) {
    return (
      <Card className="flex-1">
        <CardContent className="flex items-center justify-center h-full min-h-[400px] text-muted-foreground">
          请输入要查看的字符
        </CardContent>
      </Card>
    )
  }
  
  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Character tabs */}
      {selectedChars.length > 1 && (
        <Card>
          <CardContent className="p-2">
            <div className="flex flex-wrap gap-1">
              {selectedChars.map((char, index) => (
                <button
                  key={char}
                  onClick={() => handleTabChange(index)}
                  className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                    index === activeCharIndex
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary hover:bg-secondary/80'
                  }`}
                >
                  {char}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      
      {/* Main editor area */}
      <div className="flex gap-4 flex-1">
        {/* Canvas */}
        <Card className="flex-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center justify-between">
              <span>
                {activeChar} 
                <span className="text-muted-foreground ml-2 font-mono text-xs">
                  U+{activeCharCode?.toString(16).toUpperCase().padStart(4, '0')}
                </span>
                {isModified && (
                  <span className="ml-2 text-xs text-orange-500">已修改</span>
                )}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant={editMode ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setEditMode(!editMode)}
                >
                  {editMode ? (
                    <>
                      <Eye className="h-4 w-4 mr-1" />
                      查看
                    </>
                  ) : (
                    <>
                      <Pencil className="h-4 w-4 mr-1" />
                      编辑
                    </>
                  )}
                </Button>
                {isModified && (
                  <Button variant="outline" size="sm" onClick={handleResetGlyph}>
                    <RotateCcw className="h-4 w-4 mr-1" />
                    重置
                  </Button>
                )}
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-center">
            {currentGlyph ? (
              <GlyphCanvas
                glyph={currentGlyph}
                width={400}
                height={400}
                lineWidth={3}
                animationPointIndex={animation.isPlaying ? animation.currentPointIndex : undefined}
                segmentColors={segmentColors}
                enableSegmentColoring={segmentColoringEnabled}
                editable={editMode}
                onPointsModified={handlePointsModified}
                className="border rounded-lg"
              />
            ) : (
              <div className="w-[400px] h-[400px] border rounded-lg flex items-center justify-center text-muted-foreground">
                字体中未包含此字符
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Controls panel */}
        <div className="w-[280px] flex flex-col gap-4">
          <AnimationControls totalPoints={currentGlyph?.points.length ?? 0} />
          <ColorConfig 
            enabled={segmentColoringEnabled}
            onEnabledChange={setSegmentColoringEnabled}
          />
        </div>
      </div>
    </div>
  )
}
