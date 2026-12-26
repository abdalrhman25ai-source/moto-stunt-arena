import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/gameConfig';
import { StuntBike } from '../entities/StuntBike';
import type { BikeStats, TrackSegmentDef } from '../types/game';

const STARTER_BIKE_STATS: BikeStats = {
  id: 'starter_dirt_bike',
  name: 'Canyon Striker',
  maxWheelSpeed: 0.42,
  acceleration: 0.025,
  airTorque: 0.012,
  suspensionStiffness: 0.16,
  suspensionDamping: 0.22,
};

export class ArenaScene extends Phaser.Scene {
  private bike!: StuntBike;
  private bg!: Phaser.GameObjects.TileSprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    r: Phaser.Input.Keyboard.Key;
  };

  private speedText!: Phaser.GameObjects.Text;
  private stuntCountText!: Phaser.GameObjects.Text;
  private stuntPopupText!: Phaser.GameObjects.Text;
  private totalStunts = 0;

  constructor() {
    super({ key: 'ArenaScene' });
  }

  create(): void {
    // World bounds (wide side-scrolling arena)
    this.matter.world.setBounds(0, -1200, 9000, 2600, 64, true, true, false, false);

    // Parallax desert canyon backdrop
    this.bg = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'desert_canyon_bg')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(0);

    this.buildTrack();

    // Spawn player bike
    this.bike = new StuntBike(this, 260, 420, STARTER_BIKE_STATS);
    this.bike.onStunt((event) => {
      this.totalStunts += event.count;
      this.stuntCountText.setText(`STUNTS: ${this.totalStunts}`);
      this.showStuntPopup(event.label);
    });

    // Camera follow
    this.cameras.main.setBounds(0, -600, 9000, 1800);
    this.cameras.main.startFollow(this.bike.chassisBody.position as Phaser.Math.Vector2, true, 0.12, 0.12);
    this.cameras.main.setFollowOffset(-220, 60);

    // Keyboard input
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.keys = {
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        r: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      };
    }

    this.createHud();
  }

  private buildTrack(): void {
    const segments: TrackSegmentDef[] = [
      { x: 450, y: 710, width: 1000, height: 420, angleDeg: 0 },
      { x: 1180, y: 645, width: 600, height: 420, angleDeg: -14 },
      { x: 1750, y: 615, width: 660, height: 420, angleDeg: 6 },
      { x: 2420, y: 685, width: 820, height: 420, angleDeg: 0 },
      // Launch ramp
      { x: 3050, y: 605, width: 580, height: 420, angleDeg: -18 },
      // Landing zone after big jump
      { x: 3920, y: 690, width: 960, height: 420, angleDeg: 8 },
      { x: 4820, y: 740, width: 1000, height: 420, angleDeg: 0 },
      // Second steeper stunt ramp
      { x: 5550, y: 640, width: 620, height: 420, angleDeg: -22 },
      { x: 6520, y: 700, width: 1080, height: 420, angleDeg: 6 },
      { x: 7600, y: 740, width: 1240, height: 420, angleDeg: 0 },
    ];

    for (const seg of segments) {
      const rad = Phaser.Math.DegToRad(seg.angleDeg);

      this.matter.add.rectangle(seg.x, seg.y, seg.width, seg.height, {
        isStatic: true,
        angle: rad,
        friction: 0.9,
        restitution: 0.05,
        label: 'ground',
      });

      this.add
        .tileSprite(seg.x, seg.y, seg.width, seg.height, 'track_tile')
        .setRotation(rad)
        .setDepth(5);
    }
  }

  private createHud(): void {
    this.speedText = this.add
      .text(24, 20, 'SPEED: 0 KM/H', {
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setScrollFactor(0)
      .setDepth(50);

    this.stuntCountText = this.add
      .text(24, 50, 'STUNTS: 0', {
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setScrollFactor(0)
      .setDepth(50);

    this.add
      .text(GAME_WIDTH - 24, 20, 'W/↑: Gas  |  S/↓: Brake  |  A/D or ←/→: Flip  |  R: Reset', {
        fontSize: '15px',
        color: '#e2e8f0',
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(50);

    this.stuntPopupText = this.add
      .text(GAME_WIDTH / 2, 140, '', {
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#f97316',
        stroke: '#0f172a',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(60)
      .setAlpha(0);
  }

  private showStuntPopup(label: string): void {
    this.stuntPopupText.setText(label).setAlpha(1).setScale(0.8);
    this.tweens.killTweensOf(this.stuntPopupText);
    this.tweens.add({
      targets: this.stuntPopupText,
      scale: 1.15,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
    });
  }

  update(_time: number, delta: number): void {
    const controls = {
      throttle: Boolean(this.cursors?.up.isDown || this.keys?.w.isDown),
      brake: Boolean(this.cursors?.down.isDown || this.keys?.s.isDown),
      leanBack: Boolean(this.cursors?.left.isDown || this.keys?.a.isDown),
      leanForward: Boolean(this.cursors?.right.isDown || this.keys?.d.isDown),
    };

    if (this.keys?.r && Phaser.Input.Keyboard.JustDown(this.keys.r)) {
      this.bike.reset();
    }

    this.bike.update(delta, controls);

    // Respawn if fallen off the canyon
    const pos = this.bike.getPosition();
    if (pos.y > 1200) {
      this.bike.reset();
    }

    // Parallax scroll
    this.bg.tilePositionX = this.cameras.main.scrollX * 0.25;

    // Update HUD
    this.speedText.setText(`SPEED: ${this.bike.getSpeedKmh()} KM/H`);
  }
}
