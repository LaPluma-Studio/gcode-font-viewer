'use client'

import { useCallback, useState } from 'react'
import { useGfontStore, type SegmentColors } from '@/lib/gfont-store'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Plus, X } from 'lucide-react'

const PRESET_COLORS = [
  { name: '彩虹', colors: ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6'] },
  { name: '蓝调', colors: ['#0ea5e9', '#0284c7', '#0369a1', '#075985', '#0c4a6e'] },
  { name: '暖色', colors: ['#fef08a', '#fde047', '#facc15', '#eab308', '#ca8a04', '#a16207'] },
  { name: '冷色', colors: ['#67e8f9', '#22d3ee', '#06b6d4', '#0891b2', '#0e7490'] },
  { name: '渐变红', colors: ['#fecaca', '#fca5a5', '#f87171', '#ef4444', '#dc2626', '#b91c1c'] },
  { name: '渐变绿', colors: ['#bbf7d0', '#86efac', '#4ade80', '#22c55e', '#16a34a', '#15803d'] },
]

export interface ColorConfigProps {
  enabled: boolean
  onEnabledChange: (enabled: boolean) => void
}

export function ColorConfig({ enabled, onEnabledChange }: ColorConfigProps) {
  const segmentColors = useGfontStore((s) => s.segmentColors)
  const setSegmentColors = useGfontStore((s) => s.setSegmentColors)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  
  const handleColorChange = useCallback((index: number, color: string) => {
    const newColors = [...segmentColors.colors]
    newColors[index] = color
    setSegmentColors({ ...segmentColors, colors: newColors })
  }, [segmentColors, setSegmentColors])
  
  const handleAddColor = useCallback(() => {
    const newColors = [...segmentColors.colors, '#888888']
    setSegmentColors({ ...segmentColors, colors: newColors })
  }, [segmentColors, setSegmentColors])
  
  const handleRemoveColor = useCallback((index: number) => {
    if (segmentColors.colors.length <= 2) return
    const newColors = segmentColors.colors.filter((_, i) => i !== index)
    setSegmentColors({ ...segmentColors, colors: newColors })
  }, [segmentColors, setSegmentColors])
  
  const handlePresetClick = useCallback((preset: typeof PRESET_COLORS[0]) => {
    setSegmentColors({ ...segmentColors, colors: [...preset.colors] })
  }, [segmentColors, setSegmentColors])
  
  const handleDefaultColorChange = useCallback((color: string) => {
    setSegmentColors({ ...segmentColors, defaultColor: color })
  }, [segmentColors, setSegmentColors])
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          笔画上色
          <div className="flex items-center gap-2">
            <Switch
              id="segment-coloring"
              checked={enabled}
              onCheckedChange={onEnabledChange}
            />
            <Label htmlFor="segment-coloring" className="text-xs font-normal">
              启用
            </Label>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className={enabled ? '' : 'opacity-50 pointer-events-none'}>
        <div className="mb-4">
          <p className="text-xs text-muted-foreground mb-2">预设配色</p>
          <div className="flex flex-wrap gap-1">
            {PRESET_COLORS.map((preset) => (
              <button
                key={preset.name}
                className="px-2 py-1 text-xs rounded-md bg-secondary hover:bg-secondary/80 transition-colors"
                onClick={() => handlePresetClick(preset)}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>
        
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted-foreground">渐变颜色（从下到上）</p>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2"
              onClick={handleAddColor}
              disabled={segmentColors.colors.length >= 10}
            >
              <Plus className="h-3 w-3" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {segmentColors.colors.map((color, index) => (
              <div key={index} className="relative group">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => handleColorChange(index, e.target.value)}
                  className="w-8 h-8 rounded-md border border-border cursor-pointer"
                  style={{ backgroundColor: color }}
                />
                {segmentColors.colors.length > 2 && (
                  <button
                    className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                    onClick={() => handleRemoveColor(index)}
                  >
                    <X className="h-2 w-2" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        
        <div>
          <p className="text-xs text-muted-foreground mb-2">默认颜色（未启用时）</p>
          <input
            type="color"
            value={segmentColors.defaultColor}
            onChange={(e) => handleDefaultColorChange(e.target.value)}
            className="w-8 h-8 rounded-md border border-border cursor-pointer"
            style={{ backgroundColor: segmentColors.defaultColor }}
          />
        </div>
        
        <div className="mt-4 pt-4 border-t">
          <p className="text-xs text-muted-foreground">
            颜色按笔画顺序渐变：起笔使用第一个颜色，收笔使用最后一个颜色
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
