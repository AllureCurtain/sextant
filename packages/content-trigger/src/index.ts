import { DurableObject } from "cloudflare:workers";
import handler, { RebuildController, type Env } from "./runtime";
export class ContentRebuild extends DurableObject<Env> {
  private controller = new RebuildController(this.ctx, this.env);
  override fetch(request: Request) {
    return this.controller.fetch(request);
  }
  override alarm() {
    return this.controller.alarm();
  }
}
export default handler;
