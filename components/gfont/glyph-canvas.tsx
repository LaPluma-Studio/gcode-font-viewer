'use client'

import { useRef, useEffect, useCallback, useMemo } from 'react'
import type { GlyphRecord, GlyphPoint } from '@/lib/gfont-parser'
import type { SegmentColors } from '@/lib/gfont-store'

export interface GlyphCanvasProps {
  glyph: GlyphRecord | null
  width?: number
  height?: number
  padding?: number
  lineWidth?: number
  // Animation
  animationPointIndex?: number // If set, only draw up to this point
  // Segment coloring
  segmentColors?: SegmentColors
  enableSegmentColoring?: boolean
  // Interaction
  onPointsModified?: (points: GlyphPoint[]) => void
  editable?: boolean
  className?: string
}

// Get color for a point based on its position in the segment (0 = down, 1 = up)
function getSegmentColor(
  segmentIndex: number,
  totalSegments: number,
  colors: SegmentColors
): string {
  if (totalSegments <= 1) return colors.colors[0] ?? colors.defaultColor
  
  const colorCount = colors.colors.length
  const ratio = segmentIndex / (totalSegments - 1)
  const colorIndex = Math.min(Math.floor(ratio * colorCount), colorCount - 1)
  return colors.colors[colorIndex] ?? colors.defaultColor
}

// Split points into segments (each segment starts with a move operation)
function splitIntoSegments(points: GlyphPoint[]): GlyphPoint[][] {
  const segments: GlyphPoint[][] = []
  let current: GlyphPoint[] = []
  
  for (const point of points) {
    if (point.kind === 'move' && current.length > 0) {
      segments.push(current)
      current = []
    }
    current.push(point)
  }
  
  if (current.length > 0) {
    segments.push(current)
  }
  
  return segments
}

export function GlyphCanvas({
  glyph,
  width = 400,
  height = 400,
  padding = 20,
  lineWidth = 2,
  animationPointIndex,
  segmentColors,
  enableSegmentColoring = false,
  onPointsModified,
  editable = false,
  className,
}: GlyphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isDrawingRef = useRef(false)
  const currentPointsRef = useRef<GlyphPoint[]>([])
  const lastPosRef = useRef<{ x: number; y: number } | null>(null)
  
  // Calculate bounds and scale
  const { bounds, scale, offsetX, offsetY } = useMemo(() => {
    if (!glyph || glyph.points.length === 0) {
      return { 
        bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 }, 
        scale: 1, 
        offsetX: 0, 
        offsetY: 0 
      }
    }
    
    let minX = Infinity, maxX = -Infinity
    let minY = Infinity, maxY = -Infinity
    
    for (const point of glyph.points) {
      if (!isNaN(point.x) && !isNaN(point.y)) {
        minX = Math.min(minX, point.x)
        maxX = Math.max(maxX, point.x)
        minY = Math.min(minY, point.y)
        maxY = Math.max(maxY, point.y)
      }
    }
    
    if (minX === Infinity) {
      return { 
        bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 }, 
        scale: 1, 
        offsetX: 0, 
        offsetY: 0 
      }
    }
    
    const glyphWidth = maxX - minX || 1
    const glyphHeight = maxY - minY || 1
    const availableWidth = width - padding * 2
    const availableHeight = height - padding * 2
    
    const scaleVal = Math.min(availableWidth / glyphWidth, availableHeight / glyphHeight)
    const offsetXVal = padding + (availableWidth - glyphWidth * scaleVal) / 2 - minX * scaleVal
    const offsetYVal = padding + (availableHeight - glyphHeight * scaleVal) / 2 - minY * scaleVal
    
    return {
      bounds: { minX, maxX, minY, maxY },
      scale: scaleVal,
      offsetX: offsetXVal,
      offsetY: offsetYVal,
    }
  }, [glyph, width, height, padding])
  
  // Transform glyph coordinates to canvas coordinates
  const toCanvas = useCallback((x: number, y: number): [number, number] => {
    return [x * scale + offsetX, y * scale + offsetY]
  }, [scale, offsetX, offsetY])
  
  // Transform canvas coordinates to glyph coordinates
  const toGlyph = useCallback((canvasX: number, canvasY: number): [number, number] => {
    return [
      (canvasX - offsetX) / scale,
      (canvasY - offsetY) / scale,
    ]
  }, [scale, offsetX, offsetY])
  
  // Draw the glyph
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height)
    
    // Draw background grid
    ctx.strokeStyle = '#e5e7eb'
    ctx.lineWidth = 0.5
    const gridSize = 20
    for (let x = 0; x < width; x += gridSize) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let y = 0; y < height; y += gridSize) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
    
    if (!glyph || glyph.points.length === 0) return
    
    const pointsToDraw = animationPointIndex !== undefined
      ? glyph.points.slice(0, animationPointIndex + 1)
      : glyph.points
    
    ctx.lineWidth = lineWidth
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    
    if (enableSegmentColoring && segmentColors) {
      // Draw with segment coloring
      const segments = splitIntoSegments(pointsToDraw)
      
      segments.forEach((segment, segIndex) => {
        const color = getSegmentColor(segIndex, segments.length, segmentColors)
        ctx.strokeStyle = color
        ctx.beginPath()
        
        segment.forEach((point, i) => {
          const [cx, cy] = toCanvas(point.x, point.y)
          if (i === 0 || point.kind === 'move') {
            ctx.moveTo(cx, cy)
          } else {
            ctx.lineTo(cx, cy)
          }
        })
        
        ctx.stroke()
      })
    } else {
      // Draw without segment coloring
      ctx.strokeStyle = segmentColors?.defaultColor ?? '#000000'
      ctx.beginPath()
      
      pointsToDraw.forEach((point, i) => {
        const [cx, cy] = toCanvas(point.x, point.y)
        if (i === 0 || point.kind === 'move') {
          ctx.moveTo(cx, cy)
        } else {
          ctx.lineTo(cx, cy)
        }
      })
      
      ctx.stroke()
    }
    
    // Draw current drawing points (for editing)
    if (currentPointsRef.current.length > 0) {
      ctx.strokeStyle = '#3b82f6'
      ctx.beginPath()
      
      currentPointsRef.current.forEach((point, i) => {
        const [cx, cy] = toCanvas(point.x, point.y)
        if (i === 0) {
          ctx.moveTo(cx, cy)
        } else {
          ctx.lineTo(cx, cy)
        }
      })
      
      ctx.stroke()
    }
  }, [glyph, width, height, lineWidth, animationPointIndex, segmentColors, enableSegmentColoring, toCanvas])
  
  useEffect(() => {
    draw()
  }, [draw])
  
  // Handle mouse events for drawing
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!editable) return
    
    const canvas = canvasRef.current
    if (!canvas) return
    
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const [gx, gy] = toGlyph(x, y)
    
    isDrawingRef.current = true
    currentPointsRef.current = [{ x: gx, y: gy, op: 0, kind: 'move' }]
    lastPosRef.current = { x, y }
    
    draw()
  }, [editable, toGlyph, draw])
  
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!editable || !isDrawingRef.current) return
    
    const canvas = canvasRef.current
    if (!canvas) return
    
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    // Only add point if moved enough
    if (lastPosRef.current) {
      const dx = x - lastPosRef.current.x
      const dy = y - lastPosRef.current.y
      if (dx * dx + dy * dy < 9) return // minimum 3px distance
    }
    
    const [gx, gy] = toGlyph(x, y)
    currentPointsRef.current.push({ x: gx, y: gy, op: 1, kind: 'line' })
    lastPosRef.current = { x, y }
    
    draw()
  }, [editable, toGlyph, draw])
  
  const handleMouseUp = useCallback(() => {
    if (!editable || !isDrawingRef.current) return
    
    isDrawingRef.current = false
    
    if (currentPointsRef.current.length > 1 && onPointsModified) {
      // Merge with existing glyph points
      const existingPoints = glyph?.points ?? []
      const newPoints = [...existingPoints, ...currentPointsRef.current]
      onPointsModified(newPoints)
    }
    
    currentPointsRef.current = []
    lastPosRef.current = null
    draw()
  }, [editable, glyph, onPointsModified, draw])
  
  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={className}
      style={{ touchAction: 'none' }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    />
  )
}
