'use client'

import { useState, useCallback } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { X } from 'lucide-react'

export interface CharInputProps {
  selectedChars: string[]
  onCharsChange: (chars: string[]) => void
}

export function CharInput({ selectedChars, onCharsChange }: CharInputProps) {
  const [inputValue, setInputValue] = useState('')
  
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value)
  }, [])
  
  const handleAddChars = useCallback(() => {
    if (!inputValue.trim()) return
    
    // Split input into individual characters
    const chars = [...inputValue].filter((c) => c.trim())
    const uniqueChars = chars.filter((c) => !selectedChars.includes(c))
    
    if (uniqueChars.length > 0) {
      onCharsChange([...selectedChars, ...uniqueChars])
    }
    
    setInputValue('')
  }, [inputValue, selectedChars, onCharsChange])
  
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAddChars()
    }
  }, [handleAddChars])
  
  const handleRemoveChar = useCallback((char: string) => {
    onCharsChange(selectedChars.filter((c) => c !== char))
  }, [selectedChars, onCharsChange])
  
  const handleClearAll = useCallback(() => {
    onCharsChange([])
  }, [onCharsChange])
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium">选择字符</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex gap-2 mb-3">
          <Input
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="输入要查看的字符..."
            className="flex-1"
          />
          <Button onClick={handleAddChars} disabled={!inputValue.trim()}>
            添加
          </Button>
        </div>
        
        {selectedChars.length > 0 && (
          <>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">
                已选择 {selectedChars.length} 个字符
              </span>
              <Button variant="ghost" size="sm" onClick={handleClearAll}>
                清空
              </Button>
            </div>
            <ScrollArea className="h-[100px]">
              <div className="flex flex-wrap gap-1">
                {selectedChars.map((char) => (
                  <div
                    key={char}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-sm"
                  >
                    <span className="font-medium">{char}</span>
                    <button
                      className="hover:text-destructive transition-colors"
                      onClick={() => handleRemoveChar(char)}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </>
        )}
      </CardContent>
    </Card>
  )
}
