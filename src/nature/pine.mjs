function part(id, parent, draw, pivotX, rest, length, width, stiffness) {
  // Parts of the same branch order flex more when the wind has a longer lever.
  return { id, parent, draw, pivot: [pivotX, 0], rest, length, width,
    stiffness: stiffness / (1 + length) };
}

export const pineRig = {
  id: "pine",
  parts: [
    part("trunk-1", null, "pine-trunk", 0, -1.021154, 0.130173, 0.069, 4),
    part("trunk-2", "trunk-1", "pine-trunk", 0.130173, -0.726867, 0.136132, 0.057, 3.5),
    part("trunk-3", "trunk-2", "pine-trunk", 0.136132, 0.635223, 0.158316, 0.046, 3),
    part("main-1", "trunk-3", "pine-branch", 0.158316, 1.76113, 0.124201, 0.033, 2.4),
    part("main-2", "main-1", "pine-branch", 0.124201, -0.450936, 0.152971, 0.028, 2.2),
    part("main-3", "main-2", "pine-branch", 0.152971, -0.631531, 0.121248, 0.023, 2),
    part("main-4", "main-3", "pine-branch", 0.121248, 0.460217, 0.115039, 0.018, 1.8),
    part("main-5", "main-4", "pine-branch", 0.115039, -0.661108, 0.118004, 0.013, 1.6),
    part("main-6", "main-5", "pine-branch", 0.118004, 0.241576, 0.114769, 0.009, 1.4),
    part("main-7", "main-6", "pine-branch", 0.114769, -0.495575, 0.088865, 0.006, 1.2),
    part("lateral-1", "trunk-2", "pine-branch", 0.102099, -0.961785, 0.056154, 0.018, 1.65),
    part("twig-1", "lateral-1", "pine-twig", 0.056154, 0.534412, 0.066851, 0.009, 1.35),
    part("needles-1", "twig-1", "pine-needles", 0.066851, -0.300228, 0.035609, 0.047, 1.2),
    part("lateral-2", "trunk-3", "pine-branch", 0.082324, -1.017082, 0.08748, 0.018, 1.65),
    part("twig-2", "lateral-2", "pine-twig", 0.08748, 0.777753, 0.073756, 0.009, 1.35),
    part("needles-2", "twig-2", "pine-needles", 0.073756, 0.64987, 0.034059, 0.052, 1.2),
    part("lateral-3", "trunk-3", "pine-branch", 0.144068, -0.191803, 0.061962, 0.012, 1.65),
    part("twig-3", "lateral-3", "pine-twig", 0.061962, 0.899709, 0.060926, 0.006, 1.35),
    part("needles-3", "twig-3", "pine-needles", 0.060926, -0.297365, 0.034059, 0.042, 1.2),
    part("lateral-4", "main-2", "pine-branch", 0.074956, 1.364359, 0.055302, 0.012, 1.65),
    part("twig-4", "lateral-4", "pine-twig", 0.055302, -0.225681, 0.047297, 0.006, 1.35),
    part("needles-4", "twig-4", "pine-needles", 0.047297, -3.811697, 0.035609, 0.052, 1.2),
    part("lateral-5", "main-3", "pine-branch", 0.080023, -1.718155, 0.037504, 0.012, 1.65),
    part("twig-5", "lateral-5", "pine-twig", 0.037504, -0.046135, 0.063008, 0.006, 1.35),
    part("needles-5", "twig-5", "pine-needles", 0.063008, 1.496169, 0.034059, 0.051, 1.2),
    part("lateral-6", "main-5", "pine-branch", 0.050742, 1.538806, 0.053585, 0.012, 1.65),
    part("twig-6", "lateral-6", "pine-twig", 0.053585, -0.341281, 0.054378, 0.006, 1.35),
    part("needles-6", "twig-6", "pine-needles", 0.054378, -1.264755, 0.034059, 0.042, 1.2),
    part("lateral-7", "main-6", "pine-branch", 0.065419, -1.350874, 0.031391, 0.012, 1.65),
    part("twig-7", "lateral-7", "pine-twig", 0.031391, -0.222913, 0.046615, 0.006, 1.35),
    part("needles-7", "twig-7", "pine-needles", 0.046615, -0.508386, 0.035609, 0.036, 1.2),
    part("needles-apex", "main-7", "pine-needles", 0.088865, 0.183457, 0.035468, 0.033, 1.2),
  ],
};
