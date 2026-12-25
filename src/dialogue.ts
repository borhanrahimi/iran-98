export class Dialogue {
  open = false;

  toggle() {
    this.open = !this.open;
  }

  close() {
    this.open = false;
  }
}
