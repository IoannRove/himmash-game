import type * as THREE from 'three'
import type { Kit, XYZ } from './kit'
import type { Room } from '../actions'

export type Plan = {
  key: string
  room: Omit<Room, 'entry'>
  origin: THREE.Vector3
  entry: XYZ
  low: XYZ
  high: XYZ
  cell: number
  voxel: number
  bright: number
  zones: { low: XYZ; high: XYZ; eye: XYZ }[]
  build: (kit: Kit) => void
}
