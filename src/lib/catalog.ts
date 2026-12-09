import type { MissionCategory, MissionStatus } from './types'

export const CATEGORIES: Record<
  MissionCategory,
  { label: string; glyph: string; color: string }
> = {
  date_night: { label: 'Date Night', glyph: '♥', color: '#ff2d78' },
  adventure: { label: 'Adventure', glyph: '▲', color: '#ff7a18' },
  food_run: { label: 'Food Run', glyph: '●', color: '#ffc857' },
  memory: { label: 'Memory', glyph: '✦', color: '#c44dff' },
  surprise: { label: 'Surprise', glyph: '?', color: '#2de2c5' },
  bucket_list: { label: 'Bucket List', glyph: '⌂', color: '#8eb6ff' },
}

export const CATEGORY_ORDER: MissionCategory[] = [
  'date_night',
  'adventure',
  'food_run',
  'memory',
  'surprise',
  'bucket_list',
]

export const STATUS_META: Record<MissionStatus, { label: string; color: string }> = {
  planned: { label: 'Planned', color: '#2de2c5' },
  in_progress: { label: 'In Progress', color: '#ff7a18' },
  completed: { label: 'Completed', color: '#ff2d78' },
  failed: { label: 'Failed/Skipped', color: '#8a7384' },
}

export const STATUS_ORDER: MissionStatus[] = ['planned', 'in_progress', 'completed', 'failed']
