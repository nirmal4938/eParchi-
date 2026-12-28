import { colors } from "./colors";
import { typography } from "./typography";
import { spacing, radii } from "./spacing";
import { shadows } from "./shadows";

export const theme = {
  colors,
  typography,
  spacing,
  radii,
  shadows,
};

export type Theme = typeof theme;
