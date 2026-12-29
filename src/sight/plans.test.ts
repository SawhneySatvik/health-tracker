import { describe, expect, it, vi } from "vitest";

vi.mock("@/switches", () => ({ SWITCHES: { camera: true, watch: true } }));
const { beginsAs, beginsPosed, PARTS, partOf, planFor, WATCHED } = await import("./plans");

describe("the list of what the camera can watch", () => {
  it("has twenty, the squat first, and each stands in one of three groups that all have some", () => {
    expect(WATCHED).toHaveLength(20); expect(WATCHED[0]).toBe("squat"); expect(new Set(WATCHED.map(partOf))).toEqual(new Set(Object.keys(PARTS)));
    expect(WATCHED.filter((id) => partOf(id) === "pulse")).toEqual(["high_knees", "jumping_jack"]); for (const id of ["bent_over_row", "push_up", "side_raise"]) expect(partOf(id), id).toBe("arms"); for (const id of ["squat", "hip_hinge", "side_lunge"]) expect(partOf(id), id).toBe("legs");
  });
  it("knows who sits down first, who goes down to the floor, and who faces it", () => {
    expect(beginsAs("sit_to_stand")).toBe("sit"); for (const id of ["push_up", "knee_push_up"]) expect(beginsAs(id), id).toBe("floor"); expect(beginsAs("jumping_jack")).toBe("front");
    for (const id of ["squat", "bent_over_row", "wall_push_up", "biceps_curl"]) expect(beginsAs(id), id).toBe("side");
  });
  it("points at the outline only where just standing there is not how it begins", () => {
    for (const id of ["split_squat", "bent_over_row", "shoulder_press", "wall_push_up", "side_lunge"]) expect(beginsPosed(id), id).toBe(true);
    for (const id of ["squat", "reverse_lunge", "biceps_curl", "hip_hinge", "high_knees", "goblet_squat", "sit_to_stand", "push_up"]) expect(beginsPosed(id), id).toBe(false);
  });
  it("has a counter of its own for the squat", () => { expect(planFor("squat")).toBeUndefined(); expect(planFor("push_up")?.view).toBe("side"); });
});
