import tokens from './tokens';

export const colors = tokens.colors;
export const layout = tokens.layout;
export const meshBlobs = tokens.meshBlobs;
export const glass = tokens.glass;
export const loginGradient = tokens.loginGradient as [string, string, string];

export const gradients = {
  primary: [colors.primary.DEFAULT, colors.primary.end] as const,
  amber: [colors.amber.DEFAULT, colors.amber.end] as const,
};

export const gradientPoints = { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };

export const glassShadow = {
  shadowColor: colors.glass.shadow,
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
};

export const primaryShadow = {
  shadowColor: colors.primary.end,
  shadowOpacity: 0.38,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8,
};
export const shimmer = tokens.shimmer as [string, string, string];
