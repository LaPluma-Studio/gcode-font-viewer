'use client'

import { useCallback, useRef } from 'react'
import { useGfontStore } from '@/lib/gfont-store'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Upload, X, Check } from 'lucide-react'

export function FontManager() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const fonts = useGfontStore((s) => s.fonts)
  const activeFontId = useGfontStore((s) => s.activeFontId)
  const loadFont = useGfontStore((s) => s.loadFont)
  const removeFont = useGfontStore((s) => s.removeFont)
  const setActiveFont = useGfontStore((s) => s.setActiveFont)
  
  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return
    
    for (const file of files) {
      if (file.name.endsWith('.gfont')) {
        await loadFont(file)
      }
    }
    
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [loadFont])
  
  const handleUploadClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])
  
  const fontList = Array.from(fonts.values())
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          字体管理
          <Button variant="outline" size="sm" onClick={handleUploadClick}>
            <Upload className="h-4 w-4 mr-1" />
            添加字体
          </Button>
        </CardTitle>
        <input
          ref={fileInputRef}
          type="file"
          accept=".gfont"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
      </CardHeader>
      <CardContent>
        {fontList.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            <p className="text-sm">暂无字体</p>
            <p className="text-xs mt-1">点击上方按钮添加 .gfont 文件</p>
          </div>
        ) : (
          <ScrollArea className="h-[200px]">
            <div className="flex flex-col gap-2">
              {fontList.map((font) => (
                <div
                  key={font.id}
                  className={`flex items-center gap-2 p-2 rounded-md cursor-pointer transition-colors ${
                    font.id === activeFontId
                      ? 'bg-primary/10 border border-primary/20'
                      : 'hover:bg-muted'
                  }`}
                  onClick={() => setActiveFont(font.id)}
                >
                  {font.id === activeFontId && (
                    <Check className="h-4 w-4 text-primary shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {font.metadata.header.fontName}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {font.metadata.header.author} | {font.metadata.header.glyphCount} 字
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 h-7 w-7 p-0"
                    onClick={(e) => {
                      e.stopPropagation()
                      removeFont(font.id)
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  )
}
