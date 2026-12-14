import { radians } from "../core/math.mjs";

function part(id, parent, x, y, rest, length, draw) {
  return { id, parent, pivot: [x, y], rest: radians(rest), length, draw };
}

export const pineRig = {
  id: "pine",
  parts: [
    part("trunk", null, 0, 0, -65, 0.39, "pine-trunk"),
    part("left", "trunk", 0.16, 0, -71, 0.18, "pine-branch"),
    part("left-twig", "left", 0.16, 0, 33, 0.085, "pine-twig"),
    part("left-tip", "left-twig", 0.085, 0, -3, 0.07, "pine-needles"),
    part("middle", "trunk", 0.24, 0, 52, 0.26, "pine-branch"),
    part("middle-twig", "middle", 0.23, 0, -29, 0.11, "pine-twig"),
    part("middle-tip", "middle-twig", 0.11, 0, -12, 0.075, "pine-needles"),
    part("upper", "trunk", 0.34, 0, 26, 0.21, "pine-branch"),
    part("upper-twig", "upper", 0.19, 0, -58, 0.09, "pine-twig"),
    part("upper-tip", "upper-twig", 0.09, 0, 18, 0.06, "pine-needles"),
    part("crown", "trunk", 0.39, 0, -16, 0.14, "pine-branch"),
    part("crown-twig", "crown", 0.13, 0, 30, 0.09, "pine-twig"),
    part("crown-tip", "crown-twig", 0.09, 0, 18, 0.065, "pine-needles"),
  ],
};
