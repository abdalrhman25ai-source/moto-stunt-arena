import Phaser from 'phaser';
import type { BikeStats, StuntEvent } from '../types/game';

export interface BikeControls {
  throttle: boolean;
  brake: boolean;
  leanBack: boolean;
  leanForward: boolean;
}

export class StuntBike {
  private readonly matter: Phaser.Physics.Matter.MatterPhysics;
  private readonly stats: BikeStats;

  public readonly chassisBody: MatterJS.BodyType;
  public readonly rearWheelBody: MatterJS.BodyType;
  public readonly frontWheelBody: MatterJS.BodyType;

  private readonly chassisSprite: Phaser.GameObjects.Image;
  private readonly rearWheelSprite: Phaser.GameObjects.Image;
  private readonly frontWheelSprite: Phaser.GameObjects.Image;

  private readonly spawnX: number;
  private readonly spawnY: number;

  private rearGrounded = false;
  private frontGrounded = false;
  private accumulatedAirAngle = 0;
  private lastChassisAngle = 0;
  private stuntCooldownMs = 0;

  private onStuntCallback?: (event: StuntEvent) => void;

  constructor(scene: Phaser.Scene, x: number, y: number, stats: BikeStats) {
    this.matter = scene.matter;
    this.stats = stats;
    this.spawnX = x;
    this.spawnY = y;

    const matter = scene.matter;
    const collisionGroup = matter.world.nextGroup(true);

    // Chassis rigid body
    this.chassisBody = matter.add.rectangle(x, y, 128, 36, {
      collisionFilter: { group: collisionGroup },
      density: 0.0022,
      friction: 0.4,
      restitution: 0.1,
      label: 'bike_chassis',
    });

    const wheelRadius = 24;
    const rearOffsetX = -56;
    const frontOffsetX = 56;
    const wheelOffsetY = 34;

    this.rearWheelBody = matter.add.circle(x + rearOffsetX, y + wheelOffsetY, wheelRadius, {
      collisionFilter: { group: collisionGroup },
      density: 0.0025,
      friction: 0.95,
      frictionStatic: 1.2,
      restitution: 0.15,
      label: 'bike_wheel_rear',
    });

    this.frontWheelBody = matter.add.circle(x + frontOffsetX, y + wheelOffsetY, wheelRadius, {
      collisionFilter: { group: collisionGroup },
      density: 0.0025,
      friction: 0.95,
      frictionStatic: 1.2,
      restitution: 0.15,
      label: 'bike_wheel_front',
    });

    // Dual-link suspension constraints keep wheels aligned in their wheel wells
    matter.add.constraint(this.chassisBody, this.rearWheelBody, 0, stats.suspensionStiffness, {
      pointA: { x: rearOffsetX, y: wheelOffsetY },
      damping: stats.suspensionDamping,
    });
    matter.add.constraint(this.chassisBody, this.rearWheelBody, 44, stats.suspensionStiffness * 0.9, {
      pointA: { x: rearOffsetX + 26, y: 0 },
      damping: stats.suspensionDamping,
    });

    matter.add.constraint(this.chassisBody, this.frontWheelBody, 0, stats.suspensionStiffness, {
      pointA: { x: frontOffsetX, y: wheelOffsetY },
      damping: stats.suspensionDamping,
    });
    matter.add.constraint(this.chassisBody, this.frontWheelBody, 44, stats.suspensionStiffness * 0.9, {
      pointA: { x: frontOffsetX - 26, y: 0 },
      damping: stats.suspensionDamping,
    });

    // Real 2D sprites (wheels behind chassis)
    const wheelDiameter = wheelRadius * 2.15;
    this.rearWheelSprite = scene.add
      .image(x + rearOffsetX, y + wheelOffsetY, 'bike_wheel')
      .setDisplaySize(wheelDiameter, wheelDiameter)
      .setDepth(10);

    this.frontWheelSprite = scene.add
      .image(x + frontOffsetX, y + wheelOffsetY, 'bike_wheel')
      .setDisplaySize(wheelDiameter, wheelDiameter)
      .setDepth(10);

    this.chassisSprite = scene.add
      .image(x, y - 16, 'bike_chassis')
      .setDisplaySize(176, 128)
      .setDepth(11);

    this.lastChassisAngle = this.chassisBody.angle;

    // Track wheel ground contact via Matter collision events
    matter.world.on('collisionactive', (event: Phaser.Physics.Matter.Events.CollisionActiveEvent) => {
      this.rearGrounded = false;
      this.frontGrounded = false;

      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        if (a === this.rearWheelBody || b === this.rearWheelBody) {
          this.rearGrounded = true;
        }
        if (a === this.frontWheelBody || b === this.frontWheelBody) {
          this.frontGrounded = true;
        }
      }
    });
  }

  public onStunt(callback: (event: StuntEvent) => void): void {
    this.onStuntCallback = callback;
  }

  public update(deltaMs: number, controls: BikeControls): void {
    if (this.stuntCooldownMs > 0) {
      this.stuntCooldownMs = Math.max(0, this.stuntCooldownMs - deltaMs);
    }

    // Drive rear & front wheels
    if (controls.throttle) {
      const targetRear = Math.min(
        this.rearWheelBody.angularVelocity + this.stats.acceleration,
        this.stats.maxWheelSpeed
      );
      const targetFront = Math.min(
        this.frontWheelBody.angularVelocity + this.stats.acceleration * 0.65,
        this.stats.maxWheelSpeed
      );
      this.matter.body.setAngularVelocity(this.rearWheelBody, targetRear);
      this.matter.body.setAngularVelocity(this.frontWheelBody, targetFront);
    } else if (controls.brake) {
      const targetRear = Math.max(
        this.rearWheelBody.angularVelocity - this.stats.acceleration * 0.9,
        -this.stats.maxWheelSpeed * 0.55
      );
      this.matter.body.setAngularVelocity(this.rearWheelBody, targetRear);
      this.matter.body.setAngularVelocity(
        this.frontWheelBody,
        this.frontWheelBody.angularVelocity * 0.85
      );
    }

    // Lean / Air Stunt Rotation
    const airFactor = this.isAirborne() ? 1.0 : 0.45;
    if (controls.leanBack) {
      this.matter.body.setAngularVelocity(
        this.chassisBody,
        Phaser.Math.Clamp(
          this.chassisBody.angularVelocity - this.stats.airTorque * airFactor,
          -0.14,
          0.14
        )
      );
    } else if (controls.leanForward) {
      this.matter.body.setAngularVelocity(
        this.chassisBody,
        Phaser.Math.Clamp(
          this.chassisBody.angularVelocity + this.stats.airTorque * airFactor,
          -0.14,
          0.14
        )
      );
    }

    // Detect full 360-degree flips while airborne
    const angleDiff = Phaser.Math.Angle.Wrap(this.chassisBody.angle - this.lastChassisAngle);
    this.lastChassisAngle = this.chassisBody.angle;

    if (this.isAirborne()) {
      this.accumulatedAirAngle += angleDiff;

      const fullTurn = Math.PI * 1.85;
      if (this.accumulatedAirAngle <= -fullTurn && this.stuntCooldownMs === 0) {
        this.accumulatedAirAngle += Math.PI * 2;
        this.stuntCooldownMs = 350;
        this.onStuntCallback?.({ type: 'backflip', label: 'BACKFLIP!', count: 1 });
      } else if (this.accumulatedAirAngle >= fullTurn && this.stuntCooldownMs === 0) {
        this.accumulatedAirAngle -= Math.PI * 2;
        this.stuntCooldownMs = 350;
        this.onStuntCallback?.({ type: 'frontflip', label: 'FRONTFLIP!', count: 1 });
      }
    } else {
      this.accumulatedAirAngle = 0;
    }

    // Sync sprites to Matter bodies
    this.syncSprites();
  }

  private syncSprites(): void {
    const angle = this.chassisBody.angle;
    const offsetX = Math.sin(angle) * 18;
    const offsetY = -Math.cos(angle) * 18;

    this.chassisSprite.setPosition(
      this.chassisBody.position.x + offsetX,
      this.chassisBody.position.y + offsetY
    );
    this.chassisSprite.setRotation(angle);

    this.rearWheelSprite.setPosition(this.rearWheelBody.position.x, this.rearWheelBody.position.y);
    this.rearWheelSprite.setRotation(this.rearWheelBody.angle);

    this.frontWheelSprite.setPosition(
      this.frontWheelBody.position.x,
      this.frontWheelBody.position.y
    );
    this.frontWheelSprite.setRotation(this.frontWheelBody.angle);
  }

  public isAirborne(): boolean {
    return !this.rearGrounded && !this.frontGrounded;
  }

  public getPosition(): { x: number; y: number } {
    return { x: this.chassisBody.position.x, y: this.chassisBody.position.y };
  }

  public getSpeedKmh(): number {
    const vx = this.chassisBody.velocity.x;
    const vy = this.chassisBody.velocity.y;
    const kmh = Math.round(Math.hypot(vx, vy) * 9.5);
    return kmh < 2 ? 0 : kmh;
  }

  public reset(): void {
    this.matter.body.setPosition(this.chassisBody, { x: this.spawnX, y: this.spawnY });
    this.matter.body.setVelocity(this.chassisBody, { x: 0, y: 0 });
    this.matter.body.setAngularVelocity(this.chassisBody, 0);
    this.matter.body.setAngle(this.chassisBody, 0);

    this.matter.body.setPosition(this.rearWheelBody, { x: this.spawnX - 56, y: this.spawnY + 34 });
    this.matter.body.setVelocity(this.rearWheelBody, { x: 0, y: 0 });
    this.matter.body.setAngularVelocity(this.rearWheelBody, 0);

    this.matter.body.setPosition(this.frontWheelBody, { x: this.spawnX + 56, y: this.spawnY + 34 });
    this.matter.body.setVelocity(this.frontWheelBody, { x: 0, y: 0 });
    this.matter.body.setAngularVelocity(this.frontWheelBody, 0);

    this.accumulatedAirAngle = 0;
    this.lastChassisAngle = 0;
    this.syncSprites();
  }
}
