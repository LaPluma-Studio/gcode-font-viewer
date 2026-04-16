'use client'

import { useState } from 'react'
import { FontManager } from '@/components/gfont/font-manager'
import { CharInput } from '@/components/gfont/char-input'
import { GlyphEditor } from '@/components/gfont/glyph-editor'
import { useGfontStore } from '@/lib/gfont-store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'

export default function GfontEditorPage() {
  const [selectedChars, setSelectedChars] = useState<string[]>([])
  const activeFontId = useGfontStore((s) => s.activeFontId)
  const fonts = useGfontStore((s) => s.fonts)
  
  const activeFont = activeFontId ? fonts.get(activeFontId) : null
  
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <h1 className="text-xl font-semibold">GFont 编辑器</h1>
          <p className="text-sm text-muted-foreground mt-1">
            支持动画播放、手写修改、笔画上色的字体编辑工具
          </p>
        </div>
      </header>
      
      <main className="container mx-auto px-4 py-6">
        <div className="flex gap-6">
          {/* Left sidebar */}
          <div className="w-[320px] shrink-0 flex flex-col gap-4">
            <FontManager />
            
            {activeFont && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">字体信息</CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                    <span className="text-muted-foreground">名称</span>
                    <span className="truncate">{activeFont.metadata.header.fontName}</span>
                    <span className="text-muted-foreground">作者</span>
                    <span className="truncate">{activeFont.metadata.header.author}</span>
                    <span className="text-muted-foreground">字符集</span>
                    <span>{activeFont.metadata.header.charset}</span>
                    <span className="text-muted-foreground">字体大小</span>
                    <span>{activeFont.metadata.header.fontSize}px</span>
                    <span className="text-muted-foreground">字符数</span>
                    <span>{activeFont.metadata.header.glyphCount}</span>
                    <span className="text-muted-foreground">版本</span>
                    <span>v{activeFont.metadata.header.version}</span>
                    {activeFont.metadata.header.description && (
                      <>
                        <span className="text-muted-foreground">描述</span>
                        <span className="truncate">{activeFont.metadata.header.description}</span>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
            
            <CharInput 
              selectedChars={selectedChars}
              onCharsChange={setSelectedChars}
            />
            
            {/* Preview glyphs */}
            {activeFont && activeFont.metadata.previewGlyphs.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">预览字符</CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[120px]">
                    <div className="flex flex-wrap gap-1">
                      {activeFont.metadata.previewGlyphs.map((glyph) => (
                        <button
                          key={glyph.charCode}
                          className={`w-8 h-8 rounded-md text-sm flex items-center justify-center transition-colors ${
                            selectedChars.includes(glyph.char)
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-secondary hover:bg-secondary/80'
                          }`}
                          onClick={() => {
                            if (selectedChars.includes(glyph.char)) {
                              setSelectedChars(selectedChars.filter(c => c !== glyph.char))
                            } else {
                              setSelectedChars([...selectedChars, glyph.char])
                            }
                          }}
                        >
                          {glyph.char}
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            )}
          </div>
          
          {/* Main content */}
          <GlyphEditor selectedChars={selectedChars} />
        </div>
      </main>
    </div>
  )
}
