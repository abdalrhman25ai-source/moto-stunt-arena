import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const { width, height } = this.cameras.main;

    const loadingText = this.add
      .text(width / 2, height / 2 - 24, 'Loading Moto Stunt Arena...', {
        fontSize: '24px',
        color: '#f8fafc',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const progressBg = this.add.rectangle(width / 2, height / 2 + 20, 360, 14, 0x1e293b);
    const progressFill = this.add
      .rectangle(width / 2 - 180, height / 2 + 20, 0, 14, 0xf97316)
      .setOrigin(0, 0.5);

    this.load.on('progress', (value: number) => {
      progressFill.width = 360 * value;
    });

    this.load.on('complete', () => {
      loadingText.destroy();
      progressBg.destroy();
      progressFill.destroy();
    });

    // Real 2D visual assets (zero programmatic art)
    this.load.image('desert_canyon_bg', 'assets/desert_canyon_bg.jpg');
    this.load.image('road_surface', 'assets/road_surface.png');
    this.load.image('earth_fill', 'assets/earth_fill.png');
    this.load.image('bike_chassis', 'assets/bike_chassis.png');
    this.load.image('bike_wheel', 'assets/bike_wheel.png');
    this.load.image('ui_button', 'assets/ui_button.png');
  }

  create(): void {
    this.scene.start('ArenaScene');
  }
}
