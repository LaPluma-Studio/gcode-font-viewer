'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useGfontStore } from '@/lib/gfont-store'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { Play, Pause, RotateCcw, SkipBack, SkipForward } from 'lucide-react'

export interface AnimationControlsProps {
  totalPoints: number
}

export function AnimationControls({ totalPoints }: AnimationControlsProps) {
  const animation = useGfontStore((s) => s.animation)
  const setAnimationPlaying = useGfontStore((s) => s.setAnimationPlaying)
  const setAnimationSpeed = useGfontStore((s) => s.setAnimationSpeed)
  const setAnimationPointIndex = useGfontStore((s) => s.setAnimationPointIndex)
  const resetAnimation = useGfontStore((s) => s.resetAnimation)
  
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)
  
  // Animation loop
  useEffect(() => {
    if (!animation.isPlaying || totalPoints === 0) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      return
    }
    
    const animate = (time: number) => {
      if (!lastTimeRef.current) {
        lastTimeRef.current = time
      }
      
      const delta = time - lastTimeRef.current
      
      // Update every 16ms (60fps) adjusted by speed
      if (delta >= 16) {
        const pointsToAdd = Math.round(animation.speed * (delta / 16))
        const newIndex = animation.currentPointIndex + pointsToAdd
        
        if (newIndex >= totalPoints - 1) {
          setAnimationPointIndex(totalPoints - 1)
          setAnimationPlaying(false)
        } else {
          setAnimationPointIndex(newIndex)
        }
        
        lastTimeRef.current = time
      }
      
      rafRef.current = requestAnimationFrame(animate)
    }
    
    lastTimeRef.current = 0
    rafRef.current = requestAnimationFrame(animate)
    
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [animation.isPlaying, animation.speed, animation.currentPointIndex, totalPoints, setAnimationPointIndex, setAnimationPlaying])
  
  const handlePlayPause = useCallback(() => {
    if (animation.currentPointIndex >= totalPoints - 1) {
      setAnimationPointIndex(0)
    }
    setAnimationPlaying(!animation.isPlaying)
  }, [animation.isPlaying, animation.currentPointIndex, totalPoints, setAnimationPlaying, setAnimationPointIndex])
  
  const handleReset = useCallback(() => {
    resetAnimation()
  }, [resetAnimation])
  
  const handleSkipBack = useCallback(() => {
    setAnimationPointIndex(Math.max(0, animation.currentPointIndex - 10))
  }, [animation.currentPointIndex, setAnimationPointIndex])
  
  const handleSkipForward = useCallback(() => {
    setAnimationPointIndex(Math.min(totalPoints - 1, animation.currentPointIndex + 10))
  }, [animation.currentPointIndex, totalPoints, setAnimationPointIndex])
  
  const handleProgressChange = useCallback((value: number[]) => {
    setAnimationPointIndex(value[0] ?? 0)
  }, [setAnimationPointIndex])
  
  const handleSpeedChange = useCallback((value: number[]) => {
    setAnimationSpeed(value[0] ?? 2)
  }, [setAnimationSpeed])
  
  const progress = totalPoints > 0 ? (animation.currentPointIndex / (totalPoints - 1)) * 100 : 0
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium">动画控制</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2 mb-4">
          <Button variant="outline" size="icon" onClick={handleReset}>
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={handleSkipBack}>
            <SkipBack className="h-4 w-4" />
          </Button>
          <Button onClick={handlePlayPause} disabled={totalPoints === 0}>
            {animation.isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4" />
            )}
          </Button>
          <Button variant="outline" size="icon" onClick={handleSkipForward}>
            <SkipForward className="h-4 w-4" />
          </Button>
        </div>
        
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">进度</span>
              <span className="text-xs font-mono">
                {animation.currentPointIndex + 1} / {totalPoints}
              </span>
            </div>
            <Slider
              value={[animation.currentPointIndex]}
              min={0}
              max={Math.max(0, totalPoints - 1)}
              step={1}
              onValueChange={handleProgressChange}
              disabled={totalPoints === 0}
            />
          </div>
          
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">速度</span>
              <span className="text-xs font-mono">{animation.speed.toFixed(1)}x</span>
            </div>
            <Slider
              value={[animation.speed]}
              min={0.5}
              max={20}
              step={0.5}
              onValueChange={handleSpeedChange}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
