export interface Point {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  update: (dt: number) => void;
  draw: (ctx: CanvasRenderingContext2D) => void;
  isDead: boolean;
}

export enum GameState {
  START,
  PLAYING,
  WON,
  LOST,
}

export interface GameStats {
  score: number;
  level: number;
  ammo: {
    left: number;
    middle: number;
    right: number;
  };
}
