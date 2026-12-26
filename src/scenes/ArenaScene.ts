import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/gameConfig';
import { StuntBike } from '../entities/StuntBike';
import type { BikeStats } from '../types/game';

const STARTER_BIKE_STATS: BikeStats = {
  id: 'starter_dirt_bike',
  name: 'Canyon Striker',
  maxWheelSpeed: 0.42,
  acceleration: 0.025,
  airTorque: 0.012,
  suspensionStiffness: 0.16,
  suspensionDamping: 0.22,
};

interface TouchControlState {
  throttle: boolean;
  brake: boolean;
  leanBack: boolean;
  leanForward: boolean;
}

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

  private readonly touchState: TouchControlState = {
    throttle: false,
    brake: false,
    leanBack: false,
    leanForward: false,
  };

  private speedText!: Phaser.GameObjects.Text;
  private stuntCountText!: Phaser.GameObjects.Text;
  private stuntPopupText!: Phaser.GameObjects.Text;
  private totalStunts = 0;

  constructor() {
    super({ key: 'ArenaScene' });
  }

  create(): void {
    this.matter.world.setBounds(0, -1200, 9000, 2600, 64, true, true, false, false);

    this.bg = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'desert_canyon_bg')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(0);

    this.buildTrack();

    this.bike = new StuntBike(this, 260, 420, STARTER_BIKE_STATS);
    this.bike.onStunt((event) => {
      this.totalStunts += event.count;
      this.stuntCountText.setText(`STUNTS: ${this.totalStunts}`);
      this.showStuntPopup(event.label);
    });

    this.cameras.main.setBounds(0, -600, 9000, 1800);
    this.cameras.main.startFollow(this.bike.chassisBody.position as Phaser.Math.Vector2, true, 0.12, 0.12);
    this.cameras.main.setFollowOffset(-220, 60);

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
    this.createTouchControls();
  }

  private buildTrack(): void {
    // Connected waypoints: each segment top surface runs smoothly from point i to point i+1
    const waypoints: Array<{ x: number; y: number }> = [
      { x: -100, y: 520 },
      { x: 920, y: 520 },
      { x: 1480, y: 390 },
      { x: 2080, y: 455 },
      { x: 2820, y: 455 },
      // Launch ramp
      { x: 3340, y: 295 },
      // Landing zone after big jump
      { x: 3560, y: 440 },
      { x: 4460, y: 550 },
      { x: 5300, y: 550 },
      // Second steeper stunt ramp
      { x: 5840, y: 335 },
      { x: 6160, y: 450 },
      { x: 7160, y: 540 },
      { x: 8400, y: 540 },
    ];

    const roadHeight = 112;
    const earthHeight = 620;
    const physicsThickness = 140;

    for (let i = 0; i < waypoints.length - 1; i++) {
      const p1 = waypoints[i];
      const p2 = waypoints[i + 1];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const segLen = Math.hypot(dx, dy) + 18;
      const rad = Math.atan2(dy, dx);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      // Normal pointing downward into the ground
      const nx = -Math.sin(rad);
      const ny = Math.cos(rad);

      // Physics static body aligned so its top edge matches the road surface
      this.matter.add.rectangle(
        midX + nx * (physicsThickness / 2 + 18),
        midY + ny * (physicsThickness / 2 + 18),
        segLen,
        physicsThickness,
        {
          isStatic: true,
          angle: rad,
          friction: 0.9,
          restitution: 0.05,
          label: 'ground',
        }
      );

      // Deep seamless rocky earth fill below the road (never repeats guardrail)
      this.add
        .tileSprite(
          midX + nx * (earthHeight / 2 + 44),
          midY + ny * (earthHeight / 2 + 44),
          segLen + 36,
          earthHeight,
          'earth_fill'
        )
        .setRotation(rad)
        .setDepth(4);

      // Joint patch at waypoint to fill any V-wedge between angled earth segments
      this.add
        .tileSprite(p2.x, p2.y + earthHeight / 2 + 44, 240, earthHeight, 'earth_fill')
        .setDepth(3);

      // Top road surface strip (guardrail + asphalt, exact 112px height, no vertical repeat)
      this.add
        .tileSprite(
          midX + nx * (roadHeight / 2 - 22),
          midY + ny * (roadHeight / 2 - 22),
          segLen,
          roadHeight,
          'road_surface'
        )
        .setRotation(rad)
        .setDepth(6);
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

  private createTouchControls(): void {
    const makeHoldButton = (
      x: number,
      y: number,
      label: string,
      size: number,
      onChange: (pressed: boolean) => void
    ) => {
      const btn = this.add
        .image(x, y, 'ui_button')
        .setDisplaySize(size, size)
        .setScrollFactor(0)
        .setDepth(100)
        .setAlpha(0.86)
        .setInteractive({ useHandCursor: true });

      const txt = this.add
        .text(x, y, label, {
          fontSize: size > 100 ? '24px' : '28px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#0f172a',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(101);

      const press = () => {
        btn.setAlpha(1).setDisplaySize(size * 0.93, size * 0.93);
        txt.setScale(0.93);
        onChange(true);
      };
      const release = () => {
        btn.setAlpha(0.86).setDisplaySize(size, size);
        txt.setScale(1);
        onChange(false);
      };

      btn.on('pointerdown', press);
      btn.on('pointerup', release);
      btn.on('pointerout', release);
      btn.on('pointercancel', release);
    };

    // Left side: Air stunt / lean controls
    makeHoldButton(105, 620, '↺', 104, (v) => {
      this.touchState.leanBack = v;
    });
    makeHoldButton(230, 620, '↻', 104, (v) => {
      this.touchState.leanForward = v;
    });

    // Right side: Brake & Gas
    makeHoldButton(1025, 620, 'BRAKE', 104, (v) => {
      this.touchState.brake = v;
    });
    makeHoldButton(1165, 620, 'GAS', 116, (v) => {
      this.touchState.throttle = v;
    });

    // Top-right Reset button for mobile
    const resetBtn = this.add
      .image(1220, 88, 'ui_button')
      .setDisplaySize(68, 68)
      .setScrollFactor(0)
      .setDepth(100)
      .setAlpha(0.85)
      .setInteractive({ useHandCursor: true });

    this.add
      .text(1220, 88, 'R', {
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(101);

    resetBtn.on('pointerdown', () => {
      this.bike.reset();
    });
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
      throttle: Boolean(this.cursors?.up.isDown || this.keys?.w.isDown || this.touchState.throttle),
      brake: Boolean(this.cursors?.down.isDown || this.keys?.s.isDown || this.touchState.brake),
      leanBack: Boolean(this.cursors?.left.isDown || this.keys?.a.isDown || this.touchState.leanBack),
      leanForward: Boolean(
        this.cursors?.right.isDown || this.keys?.d.isDown || this.touchState.leanForward
      ),
    };

    if (this.keys?.r && Phaser.Input.Keyboard.JustDown(this.keys.r)) {
      this.bike.reset();
    }

    this.bike.update(delta, controls);

    const pos = this.bike.getPosition();
    if (pos.y > 1200) {
      this.bike.reset();
    }

    this.bg.tilePositionX = this.cameras.main.scrollX * 0.25;
    this.speedText.setText(`SPEED: ${this.bike.getSpeedKmh()} KM/H`);
  }
}
