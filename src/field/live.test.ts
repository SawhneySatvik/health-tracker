import { describe, expect, it, vi } from "vitest";
import { liveShot, type Live } from "./live";

const canvas = (width = 512) => ({ width, height: width }) as HTMLCanvasElement;
const source = (over: Partial<Live> = {}): Live => ({ canvas: canvas(), focus: () => [0.5, 0.5, 0.4, 0.6], fresh: () => true, ...over });

describe("a live place", () => {
  it("is missing until there is a source, and again once it is taken away", () => {
    const live = liveShot();
    expect(live.shot.source).toBeNull();
    const one = source();
    live.set(one);
    expect(live.shot.source).toBe(one.canvas);
    live.set(null);
    expect(live.shot.source).toBeNull();
    expect(live.look()).toBe(false);
  });
  it("is drawn once as soon as it is set, whatever the source says", () => {
    const live = liveShot();
    live.set(source({ fresh: () => false }));
    expect(live.shot.fresh).toBe(true);
  });
  it("asks the source once for each look, and keeps a new picture until it is copied", () => {
    const fresh = vi.fn().mockReturnValueOnce(true).mockReturnValue(false), live = liveShot();
    live.set(source({ fresh }));
    live.shot.fresh = false;
    expect(live.look()).toBe(true);
    expect(live.look()).toBe(true);
    expect(fresh).toHaveBeenCalledTimes(2);
    live.shot.fresh = false;
    expect(live.look()).toBe(false);
  });
  it("waits for a canvas that has no size yet", () => {
    const small = canvas(0), live = liveShot();
    live.set(source({ canvas: small }));
    expect([live.has(), live.shot.source, live.look()]).toEqual([true, null, false]);
    small.width = small.height = 512;
    expect(live.look()).toBe(true);
  });
  it("looks where the source says the person is", () => {
    const live = liveShot();
    expect(live.focus()).toHaveLength(4);
    live.set(source({ focus: () => [0.1, 0.2, 0.3, 0.4] }));
    expect(live.focus()).toEqual([0.1, 0.2, 0.3, 0.4]);
  });
  it("keeps the last picture and where the person stood, while the body becomes something else", () => {
    const drawImage = vi.fn(); vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage }) }) });
    const live = liveShot(), one = source({ focus: () => [0.1, 0.2, 0.3, 0.4] });
    live.keep(); expect(live.was.source).toBeNull(); // nothing to keep yet
    live.set(one); live.keep();
    expect(drawImage).toHaveBeenCalledWith(one.canvas, 0, 0); expect(live.was).toMatchObject({ fresh: true, source: { width: 512, height: 512 } });
    live.set(source({ focus: () => [0.9, 0.9, 0.9, 0.9] })); expect(live.stood()).toEqual([0.1, 0.2, 0.3, 0.4]);
    live.set(null); expect(live.was.source).toBeNull();
    vi.unstubAllGlobals();
  });
});
