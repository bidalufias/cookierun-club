// One primary pointer contact can change lanes once, even if the finger
// keeps travelling, reverses, or adds a jump or slide before release.
export class RunSwipe {
  private laneUsed = false;
  private vertical = 0;

  constructor(public x: number, public y: number) {}

  move(x: number, y: number) {
    const dx = x - this.x, dy = y - this.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.x = x;
      this.y = y;
      if (this.laneUsed) return;
      this.laneUsed = true;
      this.vertical = 0;
      return dx < 0 ? 'l' : 'r';
    }
    if (Math.sign(dy) === this.vertical && Math.abs(dy) < 70) return;
    this.x = x;
    this.y = y;
    this.vertical = Math.sign(dy);
    return dy < 0 ? 'u' : 'd';
  }
}
