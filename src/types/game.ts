export interface BikeStats {
  id: string;
  name: string;
  maxWheelSpeed: number;
  acceleration: number;
  airTorque: number;
  suspensionStiffness: number;
  suspensionDamping: number;
}

export interface StuntEvent {
  type: 'backflip' | 'frontflip' | 'big_air';
  label: string;
  count: number;
}

export interface TrackSegmentDef {
  x: number;
  y: number;
  width: number;
  height: number;
  angleDeg: number;
}
